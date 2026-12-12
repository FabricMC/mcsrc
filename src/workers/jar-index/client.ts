import * as Comlink from "comlink";
import {
    BehaviorSubject, debounceTime, defer, distinctUntilChanged, filter, firstValueFrom,
    from, Observable, of, shareReplay, startWith, switchMap
} from "rxjs";
import { isDecompiling } from "../../logic/Decompiler";
import { minecraftJar, type MinecraftJar } from "../../logic/MinecraftApi";
import type { ClassDataString, JarIndexer, MemberData, ReferenceKey } from "./types";
import Dexie, { type EntityTable } from "dexie";
import { isClassFilePath, toClassName, type ClassFilePath, type ClassName } from "../../utils/Names";


export interface ClassData {
    className: ClassName;
    superName: ClassName | "";
    accessFlags: number;
    interfaces: ClassName[];
}

export function parseClassData(data: ClassDataString): ClassData {
    const [className, superName, accessFlagsStr, interfacesStr] = data.split("|");
    return {
        className: toClassName(className),
        superName: superName ? toClassName(superName) : "",
        accessFlags: parseInt(accessFlagsStr, 10),
        interfaces: interfacesStr ? interfacesStr.split(",").filter(i => i.length > 0).map(toClassName) : []
    };
}

export const jarIndex = minecraftJar.pipe(
    distinctUntilChanged(),
    switchMap(jar => new Observable<JarIndex>(subscriber => {
        const index = new JarIndex(jar);
        subscriber.next(index);
        return () => index.destroy();
    })),
    shareReplay({ bufferSize: 1, refCount: false })
);

export const indexProgress = jarIndex.pipe(switchMap(index => index.progress));

interface JarClassData {
    name: string,
    classes: ClassData[],
}

const db = new Dexie("indexer") as Dexie & {
    classData: EntityTable<JarClassData, "name">;
};
db.version(1).stores({
    classData: "name"
});

// Number of classes to send to each worker in a single batch
const batchSize = 25;
const decompilerIdle = isDecompiling.pipe(filter(active => !active));

async function shareJar(blob: Blob): Promise<Blob | SharedArrayBuffer> {
    if (!globalThis.crossOriginIsolated || typeof SharedArrayBuffer === "undefined") return blob;

    try {
        const buffer = new SharedArrayBuffer(blob.size);
        const bytes = new Uint8Array(buffer);
        let offset = 0;
        await blob.stream().pipeTo(new WritableStream({
            write(chunk) {
                bytes.set(chunk, offset);
                offset += chunk.length;
            }
        }));
        return buffer;
    } catch (error) {
        console.warn("Unable to share JAR memory, using Blob reads", error);
        return blob;
    }
}

export class JarIndex {
    readonly minecraftJar: MinecraftJar;
    readonly progress = new BehaviorSubject(-1);
    private destroyed = false;

    private _workers: ReturnType<typeof createWorker>[] | undefined;
    private get workers() {
        if (this.destroyed) throw new DOMException("JAR index was destroyed", "AbortError");
        if (this._workers) return this._workers;
        const threads = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
        this._workers = Array.from({ length: threads }, () => createWorker());
        console.log(`Created JarIndex with ${threads} workers`);
        return this._workers;
    }

    private indexPromise: Promise<void> | null = null;
    private memberDataPromise: Promise<MemberData[]> | null = null;

    constructor(minecraftJar: MinecraftJar) {
        this.minecraftJar = minecraftJar;
    }

    destroy(): void {
        this.destroyed = true;
        this.stopWorkers();
        this.progress.complete();
        this.memberDataPromise = null;
        this.indexPromise = null;
    }

    private stopWorkers() {
        for (const worker of this._workers ?? []) {
            worker.w.terminate();
        }
        this._workers = undefined;
        this.progress.next(-1);
    }

    private async indexJar(): Promise<void> {
        if (!this.indexPromise) {
            this.indexPromise = this.performIndexing();
        }
        return this.indexPromise;
    }

    private async performIndexing(): Promise<void> {
        try {
            // Let all JAR subscribers start their work before checking the decompiler.
            await firstValueFrom(isDecompiling.pipe(debounceTime(0), filter(active => !active)));

            const startTime = performance.now();
            const workers = this.workers;

            this.progress.next(0);
            console.log(`Indexing minecraft jar using ${workers.length} workers`);

            const source = await shareJar(this.minecraftJar.blob);
            if (this.destroyed) throw new DOMException("JAR indexing cancelled", "AbortError");

            const jar = this.minecraftJar.jar;
            const classNames = Object.keys(jar.entries)
                .filter(isClassFilePath);

            let nextClass = 0;
            let completed = 0;

            const promises = workers.map(async worker => {
                await worker.c.setJar(source);
                while (true) {
                    await firstValueFrom(decompilerIdle);
                    if (this._workers !== workers) {
                        throw new DOMException("JAR indexing cancelled", "AbortError");
                    }
                    if (nextClass >= classNames.length) break;

                    const batch = classNames.slice(nextClass, nextClass + batchSize);
                    nextClass += batch.length;
                    await worker.c.indexBatch(batch);
                    completed += batch.length;
                    const percent = Math.max(1, Math.floor(completed * 100 / classNames.length));
                    if (percent !== this.progress.value) {
                        this.progress.next(percent);
                    }
                }
                return worker.c.getReferenceSize();
            });

            const indexedCounts = await Promise.all(promises);
            await Promise.all(this.workers.map(worker => worker.c.setJar(null)));
            const totalIndexed = indexedCounts.reduce((sum, count) => sum + count, 0);

            const endTime = performance.now();
            const duration = ((endTime - startTime) / 1000).toFixed(2);
            console.log(`Indexing completed in ${duration} seconds. Total indexed: ${totalIndexed}`);
            this.progress.next(-1);
        } catch (error) {
            this.stopWorkers();
            this.indexPromise = null;
            throw error;
        }
    }

    async getReferences(keys: ReferenceKey[]) {
        await this.indexJar();
        const batches = await Promise.all(this.workers.map(worker => worker.c.getReferences(keys)));
        return keys.map((key, position) => ({
            key,
            references: batches.flatMap(batch => batch[position])
        }));
    }

    getMemberData(): Promise<MemberData[]> {
        if (!this.memberDataPromise) {
            this.memberDataPromise = this.loadMemberData().catch(error => {
                this.memberDataPromise = null;
                throw error;
            });
        }
        return this.memberDataPromise;
    }

    private async loadMemberData(): Promise<MemberData[]> {
        await this.indexJar();
        // Cache both exports on the page before releasing the worker declarations.
        const [members] = await Promise.all([
            Promise.all(this.workers.map(worker => worker.c.getMemberData())),
            this.getClassData(),
        ]);
        await Promise.all(this.workers.map(worker => worker.c.clearDeclarations()));
        return members.flat();
    }

    // Emit null only on a cache miss so the file tree can render while indexing.
    readonly classData = defer(() => db.classData.get(this.minecraftJar.jar.name)).pipe(
        switchMap(cached => cached
            ? of(cached.classes)
            : from(this.loadClassData()).pipe(startWith(null))),
        shareReplay({ bufferSize: 1, refCount: false })
    );

    getClassData(): Promise<ClassData[]> {
        return firstValueFrom(this.classData.pipe(filter(data => data !== null)));
    }

    private async loadClassData(): Promise<ClassData[]> {
        await this.indexJar();
        const raw = (await Promise.all(this.workers.map(worker => worker.c.getClassData()))).flat();
        const classes = raw.map(parseClassData);
        await db.classData.put({ name: this.minecraftJar.jar.name, classes });
        return classes;
    }

}

let bytecodeWorker: ReturnType<typeof createWorker> | null = null;

export async function getBytecode(classData: ArrayBufferLike[]): Promise<string> {
    if (!bytecodeWorker) {
        bytecodeWorker = createWorker();
    }

    return bytecodeWorker.c.getBytecode(classData);
}

function createWorker() {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "jar-indexer" });
    return {
        c: Comlink.wrap<JarIndexer>(worker),
        w: worker,
    };
}
