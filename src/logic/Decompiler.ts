import type { RuntimeLibrariesConfig } from "../javadoc/RuntimeLibraries";
import type { UnpickConfig } from "../unpick/UnpickDefinitions";
import { activeJavadocFile } from "../javadoc/Javadoc";
import {
    BehaviorSubject,
    combineLatest, distinctUntilChanged, EMPTY, from, map, Observable, shareReplay, switchMap, throttleTime
} from "rxjs";
import { minecraftJar, type MinecraftJar } from "./MinecraftApi";
import { selectedFile, vineflowerVersion } from "./State";
import { bytecode, displayLambdas } from "./Settings";
import type { Options } from "./vineflower/vineflower";
import type { DecompileResult } from "../workers/decompile/types";
import * as worker from "../workers/decompile/client";
import type { Jar } from "../utils/Jar";
import { classNameFromClassFilePath, type ClassName } from "../utils/Names";

const decompilerCounter = new BehaviorSubject<number>(0);

export const isDecompiling = decompilerCounter.pipe(
    map(count => count > 0),
    distinctUntilChanged()
);

export function getDecompilerOptions(displayLambdas: boolean): Options {
    const options: Options = {};

    if (displayLambdas) {
        options["mark-corresponding-synthetics"] = "1";
    }

    return options;
}

export const currentResult = decompileResultPipeline(minecraftJar);
export function decompileResultPipeline(jar: Observable<MinecraftJar>): Observable<DecompileResult> {
    return combineLatest([
        selectedFile.pipe(distinctUntilChanged()),
        jar,
        bytecode.observable.pipe(distinctUntilChanged()),
        displayLambdas.observable.pipe(distinctUntilChanged()),
        activeJavadocFile,
    ]).pipe(
        throttleTime(250, undefined, { leading: true, trailing: true }),
        switchMap(([file, jar, bytecode, displayLambdas, javadoc]) => {
            if (!file) {
                return EMPTY;
            }

            const className = classNameFromClassFilePath(file);
            if (bytecode) {
                return from(getClassBytecode(className, jar.jar));
            }

            const options = getDecompilerOptions(displayLambdas);
            const project = javadoc?.kind === "directory" ? javadoc : undefined;
            return from(worker.setOptions(options)).pipe(
                switchMap(() => from(decompileClass(className, jar.jar, project?.unpick, project?.runtimeLibraries)))
            );
        }),
        shareReplay({ bufferSize: 1, refCount: true })
    );
}

export async function getClassBytecode(className: ClassName, jar: Jar) {
    try {
        decompilerCounter.next(decompilerCounter.value + 1);
        return await worker.getClassBytecode(className, jar);
    } finally {
        decompilerCounter.next(decompilerCounter.value - 1);
    }
}

export async function decompileClass(className: ClassName, jar: Jar, unpick?: UnpickConfig, runtimeLibraries?: RuntimeLibrariesConfig) {
    try {
        decompilerCounter.next(decompilerCounter.value + 1);
        return await worker.decompileClass(className, jar, vineflowerVersion.value, unpick, runtimeLibraries);
    } finally {
        decompilerCounter.next(decompilerCounter.value - 1);
    }
}
