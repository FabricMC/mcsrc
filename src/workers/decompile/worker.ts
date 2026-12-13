import { javadocAltersDecompileOutput } from "../../javadoc/JavadocState";
import { RuntimeLibraries } from "../../javadoc/RuntimeLibraries";
import { UnpickProcessor } from "./Unpick";
import * as vf from "../../logic/vineflower/vineflower";
import * as Comlink from "comlink";
import Dexie, { type Table } from "dexie";
import type { Token } from "../../logic/Tokens";
import { jarClasses, type DecompileConfig, type DecompileResult, type JarSource } from "./types";
import { toArrayBuffer } from "../../utils/ArrayBuffer";
import { openJar, type Jar } from "../../utils/Jar";
import { JarIndexer } from "../jar-index/types";
import { DEFAULT_VERSION, type Version } from "../../logic/vineflower/versions";
import { classNameFromDottedClassName, toClassFilePath, toClassName, type ClassName } from "../../utils/Names";

interface OpenJar extends Jar {
    id: number;
    classes: ClassName[];
}

type CachedResult = DecompileResult & { optionsKey: string };

function optionsKey(options: vf.Options): string {
    return JSON.stringify(options, Object.keys(options).sort());
}

interface DecompileContext {
    options: vf.Options;
    useCache: boolean;
    runtimeLibraries?: RuntimeLibraries;
    unpick?: UnpickProcessor;
}

export class DecompileWorker {
    #jar?: OpenJar;
    #unpick: UnpickProcessor | undefined;
    #runtimeLibraries = new RuntimeLibraries();
    #lastPromise: Promise<unknown> | undefined = undefined;
    #promiseCount = 0;
    #preferWasmRuntime = true;
    #version: Version;
    promiseCount = () => this.#promiseCount;

    async schedule<T>(fn: () => Promise<T>): Promise<T> {
        try {
            this.#promiseCount++;
            if (this.#lastPromise) await this.#lastPromise;
            this.#lastPromise = fn();
            return await this.#lastPromise as Promise<T>;
        } finally {
            this.#promiseCount--;
            this.#lastPromise = undefined;
        }
    }

    scheduleClose = () => this.schedule(async () => close());

    db = new Dexie("decompiler") as Dexie & {
        results8: Table<CachedResult, [string, number, string, string, Version, string]>;
    };

    constructor(version: Version = DEFAULT_VERSION) {
        this.#version = version;
        this.db.version(9).stores({
            results8: "[className+checksum+language+jarName+version+optionsKey]",
            options: null,
            results7: null,
            results6: null,
            results5: null,
            results4: null,
            results3: null,
            results2: null,
            results: null,
        });
    }

    configure = (preferWasm: boolean, version: Version) => {
        this.#preferWasmRuntime = preferWasm;
        this.#version = version;
    };

    async #openJar(source: JarSource): Promise<OpenJar> {
        if (this.#jar?.id === source.id) return this.#jar;

        const jar = await openJar(source.name, source.blob);
        this.#jar = { ...jar, id: source.id, classes: jarClasses(jar) };
        return this.#jar;
    }

    clear = (): Promise<number> => this.schedule(async () => {
        const count = await this.db.results8.count();
        await this.db.results8.clear();
        return count;
    });

    decompileMany = (
        source: JarSource,
        classNames: ClassName[],
        sab: SharedArrayBuffer,
        splits: number,
        options: vf.Options,
        logger?: (index: number) => Promise<void> | void,
    ): Promise<number> => this.schedule(async () => {
        const state = new Uint32Array(sab);
        const jar = await this.#openJar(source);
        const key = optionsKey(options);

        let logPromises: Promise<void>[] = [];
        let nameLogger;
        if (logger) {
            const class2index = new Map(classNames.map((v, i) => [v, i] as [ClassName, number]));
            nameLogger = (className: ClassName) => {
                const i = class2index.get(className);
                if (i !== undefined) logPromises.push(Promise.resolve(logger!(i)));
            };
        }

        let count = 0;
        while (true) {
            const i = Atomics.add(state, 0, splits);
            if (i >= classNames.length) break;

            const targetClassNames: ClassName[] = [];
            for (let j = 0; j < splits; j++) {
                if ((i + j) >= classNames.length) break;

                const className = classNames[i + j];
                const checksum = jar.entries[toClassFilePath(className)]?.crc32;
                if (checksum === undefined) continue;

                const dbCount = await this.db.results8
                    .where(":id")
                    .equals([className, checksum, "java", jar.name, this.#version, key])
                    .count();

                if (dbCount >= 1) {
                    nameLogger?.(className);
                } else {
                    targetClassNames.push(className);
                }
            }

            try {
                if (targetClassNames.length > 0) {
                    await vf.loadRuntime(this.#preferWasmRuntime, this.#version);
                    const result = await this.#decompile(jar, targetClassNames, { useCache: true, options }, nameLogger);
                    count += result.length;
                }
            } catch (e) {
                console.error("Error during decompilation:", e);
            }

            await Promise.all(logPromises);
            logPromises = [];
        }

        return count;
    });

    decompile = (
        className: ClassName,
        checksum: number,
        source: JarSource,
        { options, unpick, runtimeLibraries }: DecompileConfig,
    ): Promise<DecompileResult> => this.schedule(async () => {
        try {
            const useCache = !javadocAltersDecompileOutput({ kind: "directory", unpick, runtimeLibraries });
            if (useCache) {
                const cached = await this.db.results8.get([className, checksum, "java", source.name, this.#version, optionsKey(options)]);
                if (cached) return cached;
            }

            const [jar] = await Promise.all([
                this.#openJar(source),
                vf.loadRuntime(this.#preferWasmRuntime, this.#version),
            ]);
            this.#runtimeLibraries.load(runtimeLibraries);
            const context: DecompileContext = { useCache, options };
            if (unpick && unpick.definitions.length > 0 && runtimeLibraries?.files.length) {
                this.#unpick ??= new UnpickProcessor();
                try {
                    await this.#unpick.load(unpick, jar, this.#runtimeLibraries);
                    context.unpick = this.#unpick;
                } catch (error) {
                    console.warn("Unable to load Unpick definitions:", error);
                }
            } else if (this.#unpick) {
                await this.#unpick.reset();
                this.#unpick = undefined;
            }

            if (!useCache) context.runtimeLibraries = this.#runtimeLibraries;
            const result = await this.#decompile(jar, [className], context);
            return result[0];
        } catch (e) {
            console.error(`Error during decompilation of class '${className}':`, e);
            return {
                className,
                checksum: 0,
                jarName: source.name,
                source: `// Error during decompilation: ${(e as Error).message}`,
                tokens: [],
                language: "java",
                version: this.#version
            };
        }
    });

    async #decompile(
        jar: OpenJar,
        classNames: ClassName[],
        context: DecompileContext,
        logger?: (className: ClassName) => void,
    ): Promise<DecompileResult[]> {
        const allTokens: Record<string, Token[]> = {};
        let currentContent: string | undefined;
        let currentTokens: Token[] | undefined;
        let currentClassName: ClassName | undefined;
        let unpickFailure: unknown;

        const sources = await vf.decompile(this.#version, classNames, {
            source: async (name) => {
                if (unpickFailure) return null;
                const className = toClassName(name);
                const data = await jar.entries[toClassFilePath(className)]?.bytes();

                if (!data) {
                    const libraryBytes = await context.runtimeLibraries?.getClassBytes(name);
                    if (libraryBytes) return new Uint8Array(libraryBytes);

                    if (name.startsWith("net/minecraft/")) {
                        console.warn(`Class data not found for '${name}'`);
                    }

                    return null;
                }

                const unpick = context.unpick;
                if (!unpick || !classNames.some(target => className === target || className.startsWith(`${target}$`))) {
                    return data;
                }
                try {
                    return await unpick.apply(data);
                } catch (error) {
                    // Rejecting the source callback can leave Vineflower waiting indefinitely.
                    unpickFailure ??= error;
                    return null;
                }
            },
            resources: jar.classes,
            options: context.options,
            logger: {
                writeMessage(level, message, error) {
                    switch (level) {
                        case "warn": console.warn(message); break;
                        case "error": console.error(message, error); break;
                    }
                },
                startClass(className) {
                    currentClassName = toClassName(className);
                },
                endClass() {
                    if (logger && currentClassName) logger(currentClassName);
                    currentClassName = undefined;
                },
            },
            tokenCollector: {
                start(content) {
                    currentContent = content;
                    currentTokens = [];
                },
                visitClass(start, length, declaration, name) {
                    currentTokens!.push({ type: "class", start, length, className: toClassName(name), declaration });
                },
                visitField(start, length, declaration, className, name, descriptor) {
                    currentTokens!.push({ type: "field", start, length, className: toClassName(className), declaration, name, descriptor });
                },
                visitMethod(start, length, declaration, className, name, descriptor) {
                    currentTokens!.push({ type: "method", start, length, className: toClassName(className), declaration, name, descriptor });
                },
                visitParameter(start, length, declaration, className, methodName, methodDescriptor, index, name) {
                    currentTokens!.push({
                        type: "parameter", start, length, className: toClassName(className), declaration,
                        methodName, methodDescriptor, index, name,
                    });
                },
                visitLocal(start, length, declaration, className, _methodName, _methodDescriptor, _index, _name) {
                    currentTokens!.push({ type: "local", start, length, className: toClassName(className), declaration });
                },
                end() {
                    allTokens[currentContent!] = currentTokens!;
                    currentContent = undefined;
                    currentTokens = undefined;
                }
            },
        }).catch(error => { throw unpickFailure ?? error; });
        if (unpickFailure) throw unpickFailure;

        const res: CachedResult[] = [];
        const key = optionsKey(context.options);
        for (const [rawClassName, source] of Object.entries(sources)) {
            const className = toClassName(rawClassName);
            const checksum = jar.entries[toClassFilePath(className)]?.crc32 ?? 0;
            const sourceStr = source as string;
            const tokens = allTokens[sourceStr] ?? [];

            const importRegex = /^\s*import\s+(?!static\b)([^\s;]+)\s*;/gm;
            let match: RegExpExecArray | null = null;
            while ((match = importRegex.exec(sourceStr)) !== null) {
                const importPath = classNameFromDottedClassName(match[1]);
                if (importPath.endsWith('*')) {
                    continue;
                }

                const simpleClassName = importPath.substring(importPath.lastIndexOf('/') + 1);

                tokens.push({
                    type: "class",
                    start: match.index + match[0].lastIndexOf(simpleClassName),
                    length: importPath.length - importPath.lastIndexOf(simpleClassName),
                    className: importPath,
                    declaration: false
                });
            }

            tokens.sort((a, b) => a.start - b.start);
            res.push({ className, checksum, jarName: jar.name, source: sourceStr, tokens, language: "java", version: this.#version, optionsKey: key });
        }

        if (context.useCache) await this.db.results8.bulkPut(res);
        return res;
    }

    #indexer = new JarIndexer();
    getClassBytecode = (className: ClassName, checksum: number, source: JarSource): Promise<DecompileResult> => this.schedule(async () => {
        const cached = await this.db.results8.get([className, checksum, "bytecode", source.name, this.#version, ""]);
        if (cached) return cached;

        const result: CachedResult = {
            className, checksum, jarName: source.name, source: "", tokens: [],
            language: "bytecode", version: this.#version, optionsKey: ""
        };
        try {
            const jar = await this.#openJar(source);
            const nested = jar.classes.filter(name => name.startsWith(`${className}$`));
            const classData = await Promise.all([className, ...nested].map(async name => {
                const bytes = await jar.entries[toClassFilePath(name)]!.bytes();
                return toArrayBuffer(bytes);
            }));
            result.source = await this.#indexer.getBytecode(classData);
        } catch (e) {
            console.error(`Error during bytecode retrieval of class '${className}':`, e);
            result.source = `// Error during bytecode retrieval: ${(e as Error).message}`;
            return result;
        }

        await this.db.results8.put(result);
        return result;
    });
}
Comlink.expose(new DecompileWorker());
