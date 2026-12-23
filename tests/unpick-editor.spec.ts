import { expect, test, type Page } from "@playwright/test";
import { setupTest, waitForDecompiledContent } from "./test-utils";

async function openUnpickProject(page: Page) {
    await setupTest(page);
    await page.goto("/");

    await page.evaluate(async () => {
        const root = await navigator.storage.getDirectory();
        await root.getDirectoryHandle("mappings", { create: true });
        const definitions = await root.getDirectoryHandle("unpick", { create: true });
        const libraries = await root.getDirectoryHandle("libs", { create: true });

        const writeFile = async (directory: FileSystemDirectoryHandle, name: string, content: string | Blob) => {
            const file = await directory.getFileHandle(name, { create: true });
            const writer = await file.createWritable();
            await writer.write(content);
            await writer.close();
        };

        await writeFile(root, "config.json", JSON.stringify({
            version: "26.1-mock-1",
            mappings: "mappings",
            runtimeLibraries: "libs",
            unpickDefinitions: "unpick",
        }));
        const rendering = await definitions.getDirectoryHandle("rendering", { create: true });
        await writeFile(rendering, "distance.unpick", "invalid\n");
        await writeFile(definitions, "root.unpick", "unpick v4\n");
        const runtimeJar = await fetch("/test-data/dummy2.jar");
        await writeFile(libraries, "runtime.jar", await runtimeJar.blob());

        Object.defineProperty(window, "showDirectoryPicker", { value: async () => root });
    });

    await page.getByRole("button", { name: "Settings" }).click();
    await page.getByRole("menuitem", { name: "Tools" }).click();
    await page.getByTestId("annotater-directory").click();
    await page.getByRole("searchbox", { name: "Search classes" }).fill("LevelRenderer");
    await page.getByText("net/minecraft/client/renderer/LevelRenderer", { exact: true }).click();
    await waitForDecompiledContent(page, "return 12;");

    await page.getByRole("button", { name: "Unpick editor" }).click();
    return page.getByRole("region", { name: "Unpick definitions" });
}

test("updates the open Java source after editing a nested Unpick file", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "The Annotater directory picker is a Chromium feature");
    const pane = await openUnpickProject(page);
    await pane.locator(".view-lines").click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText([
        "unpick v4",
        "group int distance",
        "    6 + 6",
        "target_method LevelR",
    ].join("\n"));
    const suggestions = page.locator(".suggest-widget.visible");
    await suggestions.getByText("LevelRenderer", { exact: true }).click();
    await page.keyboard.type(" getRenderD");
    await suggestions.getByText("getRenderDistance", { exact: true }).click();
    await page.keyboard.insertText("\n    return distance");

    await waitForDecompiledContent(page, "return 6 + 6;");
});

test("completes package, class, and method scope targets", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "The Annotater directory picker is a Chromium feature");
    const pane = await openUnpickProject(page);
    const editor = pane.locator(".view-lines");
    const suggestions = pane.locator(".suggest-widget.visible");
    await editor.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText("unpick v4\ngroup int packageScope\n    @scope package net.minecraft.client.r");
    await suggestions.getByText("net.minecraft.client.renderer", { exact: true }).click();
    await expect(editor).toContainText("@scope package net.minecraft.client.renderer");

    await page.keyboard.insertText("\n    12\ngroup int classScope\n    @scope class LevelR");
    await suggestions.getByText("LevelRenderer", { exact: true }).click();
    await expect(editor).toContainText("@scope class net.minecraft.client.renderer.LevelRenderer");

    await page.keyboard.insertText("\n    12\ngroup int methodScope\n    @scope method LevelR");
    await suggestions.getByText("LevelRenderer", { exact: true }).click();
    await page.keyboard.type(" getRenderD");
    await suggestions.getByText("getRenderDistance", { exact: true }).click();
    await expect(editor).toContainText("@scope method net.minecraft.client.renderer.LevelRenderer getRenderDistance ()I");
});

test("creates nested Unpick folders and manages files from the tree", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "The Annotater directory picker is a Chromium feature");
    const pane = await openUnpickProject(page);
    const tree = pane.getByRole("tree", { name: "Unpick files" });
    await pane.getByRole("button", { name: "Select top level" }).click();

    await pane.getByRole("button", { name: "New folder" }).click();
    const folderName = pane.getByRole("textbox", { name: "New Unpick folder name" });
    await folderName.fill("constants");
    await folderName.press("Enter");

    await tree.getByText("root.unpick", { exact: true }).click();
    await tree.getByText("constants", { exact: true }).click({ button: "right" });
    await page.getByRole("menu", { name: "constants", exact: true }).getByRole("menuitem", { name: "New folder" }).click();
    await folderName.fill("blocks");
    await folderName.press("Enter");

    await tree.getByText("blocks", { exact: true }).click({ button: "right" });
    await page.getByRole("menu", { name: "constants/blocks", exact: true }).getByRole("menuitem", { name: "New file" }).click();
    const fileName = pane.getByRole("textbox", { name: "New Unpick file name" });
    await fileName.fill("flags");
    await fileName.press("Enter");

    await tree.getByText("flags.unpick", { exact: true }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Rename file" }).click();
    const rename = pane.getByRole("textbox", { name: "Rename Unpick file name" });
    await rename.fill("values");
    await rename.press("Enter");

    await pane.getByRole("button", { name: "Refresh files" }).click();
    await tree.getByText("distance.unpick", { exact: true }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Delete file" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(tree.getByRole("treeitem")).toHaveText(["constants", "blocks", "values.unpick", "rendering", "root.unpick"]);
});

test("filters Unpick paths and restores collapsed folders", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "The Annotater directory picker is a Chromium feature");
    const pane = await openUnpickProject(page);
    const tree = pane.getByRole("tree", { name: "Unpick files" });
    const search = pane.getByRole("searchbox", { name: "Search Unpick files" });
    const items = tree.getByRole("treeitem");

    await tree.getByText("rendering").dblclick();
    await search.fill("ING/DIST");
    await expect(items).toHaveText(["rendering", "distance.unpick"]);

    await search.clear();
    await expect(items).toHaveText(["rendering", "root.unpick"]);
});

test("moves an Unpick file into a folder and back to the top level", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "The Annotater directory picker is a Chromium feature");
    const pane = await openUnpickProject(page);
    const file = pane.getByRole("tree").getByText("root.unpick");
    const dialog = page.getByRole("dialog", { name: "Move root.unpick" });

    async function moveTo(destination: string) {
        await file.click({ button: "right" });
        await page.getByRole("menuitem", { name: "Move file" }).click();
        await dialog.getByText(destination, { exact: true }).click();
        await dialog.getByRole("button", { name: "Move" }).click();
        await pane.getByRole("button", { name: "Refresh files" }).click();
    }

    await moveTo("rendering");
    await expect(file).toHaveAttribute("title", "rendering/root.unpick");

    await moveTo("Top level");
    await expect(file).toHaveAttribute("title", "root.unpick");
});
