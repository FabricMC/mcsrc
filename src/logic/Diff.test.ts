import { expect, it, vi } from "vitest";
import { diffChanges, diffSummary, leftDiffResult } from "./Diff";
import { selectedFile } from "./State";
import { getClassBytecode } from "../workers/decompile/client";
import { toClassFilePath } from "../utils/Names";

const closeJar = vi.hoisted(() => vi.fn());

vi.mock("./MinecraftApi", async () => {
    const { BehaviorSubject, finalize, of } = await import("rxjs");
    return {
        minecraftVersionIds: of(["new", "old"]),
        minecraftJar: of({ jar: { entries: {} } }),
        minecraftJarPipeline: () => new BehaviorSubject({ jar: { entries: {} } }).pipe(finalize(closeJar))
    };
});
vi.mock("./State", async () => {
    const { BehaviorSubject } = await import("rxjs");
    return {
        diffLeftSelectedMinecraftVersion: new BehaviorSubject(null),
        selectedMinecraftVersion: new BehaviorSubject("new"),
        selectedFile: new BehaviorSubject("First.class")
    };
});
vi.mock("./Settings", async () => {
    const { of } = await import("rxjs");
    return { bytecode: { observable: of(true) }, displayLambdas: { observable: of(false) } };
});
vi.mock("../javadoc/Javadoc", async () => {
    const { of } = await import("rxjs");
    return { activeJavadocFile: of(null) };
});
vi.mock("../workers/decompile/client", () => ({ getClassBytecode: vi.fn() }));

it("stops decompiling files and releases the comparison JAR after leaving the diff", async () => {
    vi.useFakeTimers();
    try {
        const editor = leftDiffResult.subscribe();
        const summary = diffSummary.subscribe();
        const changes = diffChanges.subscribe();
        editor.unsubscribe();
        changes.unsubscribe();
        summary.unsubscribe();

        selectedFile.next(toClassFilePath("Second"));
        await vi.runAllTimersAsync();
        expect(getClassBytecode).toHaveBeenCalledOnce();
        expect(closeJar).toHaveBeenCalledOnce();
    } finally {
        vi.useRealTimers();
    }
});
