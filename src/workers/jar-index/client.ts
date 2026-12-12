import * as Comlink from "comlink";
import { BehaviorSubject, distinctUntilChanged, Observable, shareReplay, switchMap } from "rxjs";
import { minecraftJar, type MinecraftJar } from "../../logic/MinecraftApi";
import type {ClassDataString, JarIndexer, MemberData, ReferenceKey, ReferenceString} from "./types";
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
    private classDataPromise: Promise<ClassData[]> | null = null;

    constructor(minecraftJar: MinecraftJar) {
        this.minecraftJar = minecraftJar;
    }

    destroy(): void {
        this.destroyed = true;
        this.stopWorkers();
        this.progress.complete();
        this.memberDataPromise = null;
        this.classDataPromise = null;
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
            const startTime = performance.now();
            const workers = this.workers;

            this.progress.next(0);
            console.log(`Indexing minecraft jar using ${workers.length} workers`);

            // Initialize all workers in parallel
            await Promise.all(workers.map(worker => worker.c.setJar(this.minecraftJar.version, this.minecraftJar.blob)));

            const jar = this.minecraftJar.jar;
            const classNames = Object.keys(jar.entries)
                .filter(isClassFilePath);

            let nextClass = 0;
            let completed = 0;

            const promises = this.workers.map(async worker => {
                while (nextClass < classNames.length) {
                    const batch = classNames.slice(nextClass, nextClass + batchSize);
                    nextClass += batch.length;
                    await worker.c.indexBatch(batch);
                    if (this._workers !== workers) {
                        throw new DOMException("JAR indexing cancelled", "AbortError");
                    }
                    completed += batch.length;
                    this.progress.next(Math.round((completed / classNames.length) * 100));
                }
                return worker.c.getReferenceSize();
            });

            const indexedCounts = await Promise.all(promises);
            await Promise.all(this.workers.map(worker => worker.c.setJar("", null)));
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

    async getReference(key: ReferenceKey): Promise<ReferenceString[]> {
        await this.indexJar();

        let results: Promise<ReferenceString[]>[] = [];

        for (const worker of this.workers) {
            results.push(worker.c.getReference(key));
        }

        return Promise.all(results).then(arrays => arrays.flat());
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
        await this.getClassData();
        const members = (await Promise.all(this.workers.map(worker => worker.c.getMemberData()))).flat();
        await Promise.all(this.workers.map(worker => worker.c.clearDeclarations()));
        return members;
    }

    getClassData(): Promise<ClassData[]> {
        if (!this.classDataPromise) {
            this.classDataPromise = this.loadClassData().catch(error => {
                this.classDataPromise = null;
                throw error;
            });
        }
        return this.classDataPromise;
    }

    private async loadClassData(): Promise<ClassData[]> {
        const dbResult = await db.classData.get(this.minecraftJar.jar.name);
        if (dbResult) return dbResult.classes;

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
