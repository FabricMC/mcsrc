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

it("waits for initial decompilation and yields between batches when another class opens", async () => {
    vi.useFakeTimers();
    const busy = isDecompiling as BehaviorSubject<boolean>;
    const indexBatch = vi.fn().mockImplementationOnce(() => busy.next(true));
    vi.stubGlobal("navigator", { hardwareConcurrency: 2 });
    vi.stubGlobal("Worker", class {
        setJar = vi.fn();
        indexBatch = indexBatch;
        getReferenceSize = () => 0;
        getReferences = () => [];
        terminate = vi.fn();
    });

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
