import { afterEach, expect, it, vi } from "vitest";
import type { BehaviorSubject } from "rxjs";
import { isDecompiling } from "../../logic/Decompiler";
import type { MinecraftJar } from "../../logic/MinecraftApi";
import { JarIndex } from "./client";

vi.mock("../../logic/MinecraftApi", async () => {
    const { EMPTY } = await import("rxjs");
    return { minecraftJar: EMPTY };
});

vi.mock("../../logic/Decompiler", async () => {
    const { BehaviorSubject } = await import("rxjs");
    return { isDecompiling: new BehaviorSubject(false) };
});

vi.mock("comlink", () => ({ wrap: (worker: Worker) => worker }));

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

function mockWorkers(threads: number) {
    const setJar = vi.fn();
    const indexBatch = vi.fn();
    vi.stubGlobal("navigator", { hardwareConcurrency: threads + 1 });
    vi.stubGlobal("Worker", class {
        setJar = setJar;
        indexBatch = indexBatch;
        getReferenceSize = () => 0;
        getReferences = () => [];
        terminate = vi.fn();
    });
    return { setJar, indexBatch };
}

it("waits for initial decompilation and yields between batches when another class opens", async () => {
    vi.useFakeTimers();
    const busy = isDecompiling as BehaviorSubject<boolean>;
    const { indexBatch } = mockWorkers(1);
    indexBatch.mockImplementationOnce(() => busy.next(true));

    const entries = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`Example${i}.class`, {}]));
    const index = new JarIndex({ jar: { entries } } as MinecraftJar);

    const lookup = index.getReferences([]);
    busy.next(true);
    await vi.runAllTimersAsync();
    expect(index.progress.value).toBe(-1);

    busy.next(false);
    await vi.runAllTimersAsync();
    expect(indexBatch).toHaveBeenCalledOnce();

    busy.next(false);
    await lookup;
    const indexedClasses = indexBatch.mock.calls.flatMap(([batch]) => batch);
    expect(indexedClasses).toEqual(Object.keys(entries));
    index.destroy();
});

it("shares one JAR across workers and releases it after indexing", async () => {
    vi.stubGlobal("crossOriginIsolated", true);
    const { setJar } = mockWorkers(2);
    const blob = new Blob(["jar contents"]);
    const index = new JarIndex({ blob, jar: { entries: {} } } as MinecraftJar);
    await index.getReferences([]);

    const [buffer, secondBuffer, ...released] = setJar.mock.calls.map(([source]) => source);
    expect(buffer).toBeInstanceOf(SharedArrayBuffer);
    expect(new Uint8Array(buffer)).toEqual(new Uint8Array(await blob.arrayBuffer()));
    expect(secondBuffer).toBe(buffer);
    expect(released).toEqual([null, null]);
    index.destroy();
});
