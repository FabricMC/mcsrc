import { load } from "../../../java/build/generated/teavm/wasm-gc/mcsrc.wasm-runtime.js";
import indexerWasm from '../../../java/build/generated/teavm/wasm-gc/mcsrc.wasm?url';
import { openJarEntries, type Jar } from "../../utils/Jar.js";
import type { ClassFilePath, ClassName } from "../../utils/Names.js";
import { toArrayBuffer } from "../../utils/ArrayBuffer";

export type Class = ClassName;
export type Method = `${ClassName}:${string}:${string}`;
export type Field = `${ClassName}:${string}:${string}`;

// oxlint-disable-next-line typescript/no-redundant-type-constituents
export type ReferenceKey = Class | Method;

export type ReferenceString =
    | `c:${Class}`
    | `m:${Method}`
    | `f:${Field}`;

export type ClassDataString = `${string}|${string}|${number}|${string}`;

export type MemberData = {
    className: ClassName;
    methods: Method[];
    fields: Field[];
    methodAccess: Record<string, number>;
    methodBridges: Record<string, string>;
};

export class JarIndexer {
    #indexerFunc: Indexer | null = null;
    #entries: Jar["entries"] | null = null;

    getIndexer = async (): Promise<Indexer> => {
        if (!this.#indexerFunc) {
            try {
                const teavm = await load(indexerWasm);
                this.#indexerFunc = teavm.exports as Indexer;
            } catch (e) {
                console.warn("Failed to load WASM module (non-compliant browser?), falling back to JS implementation", e);
                this.#indexerFunc = await import("../../../java/build/generated/teavm/js/mcsrc.js") as unknown as Indexer;
            }
        }
        return this.#indexerFunc;
    };

    setJar = async (source: Blob | SharedArrayBuffer | null) => {
        if (!source) {
            this.#entries = null;
            return;
        }

        const [entries] = await Promise.all([openJarEntries(source), this.getIndexer()]);
        this.#entries = entries;
    };

    indexBatch = async (classNames: ClassFilePath[]): Promise<void> => {
        const entries = this.#entries;
        if (!entries) {
            throw new Error("Jar not set in worker");
        }

        const indexer = await this.getIndexer();
        const classBytes = await Promise.all(classNames.map(className => {
            const entry = entries[className];
            if (!entry) {
                throw new Error(`Class entry not found: ${className}`);
            }
            return entry.bytes();
        }));
        for (const bytes of classBytes) {
            indexer.index(toArrayBuffer(bytes));
        }
    };

    getReferences = async (keys: ReferenceKey[]): Promise<ReferenceString[][]> => {
        const indexer = await this.getIndexer();
        return keys.map(key => indexer.getReference(key));
    };

    getReferenceSize = async (): Promise<number> => {
        const indexer = await this.getIndexer();
        return indexer.getReferenceSize();
    };

    getBytecode = async (classData: ArrayBufferLike[]): Promise<string> => {
        const indexer = await this.getIndexer();
        return indexer.getBytecode(classData);
    };

    getClassData = async (): Promise<ClassDataString[]> => {
        const indexer = await this.getIndexer();
        return indexer.getClassData();
    };

    clearDeclarations = async (): Promise<void> => {
        const indexer = await this.getIndexer();
        indexer.clearDeclarations();
    };

    getMemberData = async (): Promise<MemberData[]> => {
        const indexer = await this.getIndexer();
        return indexer.getMemberData().map(item => {
            const [owner, methodList, fieldList, bridges] = item.split("|");
            const methods: Method[] = [];
            const methodAccess: Record<string, number> = {};
            if (methodList) {
                for (const value of methodList.split(",")) {
                    const separator = value.lastIndexOf(":");
                    const key = `${owner}:${value.slice(0, separator)}` as Method;
                    methods.push(key);
                    methodAccess[key] = Number(value.slice(separator + 1));
                }
            }
            const fields = fieldList ? fieldList.split(",").map(field => `${owner}:${field}` as Field) : [];
            const methodBridges = bridges ? Object.fromEntries(bridges.split(",").map(pair => pair.split("="))) : {};
            return { className: owner as ClassName, methods, fields, methodAccess, methodBridges };
        });
    };
}

interface Indexer {
    resetUnpick(): void;
    loadUnpickDefinitions(definitions: string[], source: (name: string) => Promise<ArrayBuffer | null>): Promise<void>;
    applyUnpick(data: ArrayBuffer): Promise<Int8Array>;
    index(data: ArrayBufferLike): void;
    getReference(key: ReferenceKey): ReferenceString[];
    getReferenceSize(): number;
    getBytecode(classData: ArrayBufferLike[]): string;
    getClassData(): ClassDataString[];
    getMemberData(): string[];
    clearDeclarations(): void;
}
