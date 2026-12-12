import type { RuntimeLibrariesConfig } from "../../javadoc/RuntimeLibraries";
import type { UnpickConfig } from "../../unpick/UnpickDefinitions";
import type { Options } from "../../logic/vineflower/vineflower";
import type { Token } from "../../logic/Tokens";
import type { Jar } from "../../utils/Jar";
import type { Version } from "../../logic/vineflower/versions";
import { classNameFromClassFilePath, isClassFilePath, type ClassName } from "../../utils/Names";

export type DecompileResult = {
    className: ClassName;
    checksum: number;
    jarName: string;
    source: string;
    tokens: Token[];
    language: 'java' | 'bytecode';
    version: Version;
};

export interface DecompileConfig {
    options: Options;
    unpick?: UnpickConfig;
    runtimeLibraries?: RuntimeLibrariesConfig;
}

export interface JarSource {
    id: number;
    name: string;
    blob: Blob;
}

export function jarClasses(jar: Jar): ClassName[] {
    return Object.keys(jar.entries)
        .filter(isClassFilePath)
        .map(classNameFromClassFilePath)
        .sort();
}
