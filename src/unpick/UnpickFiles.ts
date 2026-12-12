import type { UnpickDefinition } from "./UnpickDefinitions";
import { collectFiles, getDirectory, isNotFoundError, writeFile } from "../javadoc/DirectoryFiles";
import { t } from "../i18n/I18n";

export async function readUnpickFiles(directory: FileSystemDirectoryHandle, folders?: string[]): Promise<UnpickDefinition[]> {
    const files = await collectFiles(directory, ".unpick", folders);
    return Promise.all(files.map(async file => ({
        path: file.path.join("/"),
        content: await (await file.handle.getFile()).text(),
    })));
}

export function parentPath(path: string): string {
    const separator = path.lastIndexOf("/");
    return separator === -1 ? "" : path.slice(0, separator);
}

export function entryName(path: string): string {
    return path.slice(path.lastIndexOf("/") + 1);
}

export async function renameUnpickFile(
    root: FileSystemDirectoryHandle,
    path: string,
    target: string,
    previous: string | undefined,
): Promise<void> {
    const parent = await getDirectory(root, parentPath(path));
    const contents = await (await parent.getFileHandle(entryName(path))).getFile();
    if (await contents.text() !== previous) throw new Error(path + " changed on disk.");

    // Copy first because native move support is limited for local files.
    await changeUnpickFile(root, target, undefined, contents);
    try {
        await changeUnpickFile(root, path, previous, undefined);
    } catch (error) {
        await parent.removeEntry(entryName(target)).catch(() => {});
        throw error;
    }
}

export async function changeUnpickFile(
    directory: FileSystemDirectoryHandle,
    path: string,
    previous: string | undefined,
    content: string | Blob | undefined,
): Promise<void> {
    const parent = await getDirectory(directory, parentPath(path));
    const name = entryName(path);
    const existing = await parent.getFileHandle(name).catch((error: unknown) => {
        if (!isNotFoundError(error)) throw error;
    });
    const diskContent = existing ? await (await existing.getFile()).text() : undefined;
    if (diskContent !== previous) {
        if (previous === undefined) throw new Error(t('{0} already exists.', path));
        throw new Error(t('{0} changed on disk.', path));
    }

    if (content === undefined) {
        await parent.removeEntry(name);
        return;
    }

    const handle = existing ?? await parent.getFileHandle(name, { create: true });
    try {
        await writeFile(handle, content);
    } catch (error) {
        if (!existing) await parent.removeEntry(name).catch(() => {});
        throw error;
    }
}
