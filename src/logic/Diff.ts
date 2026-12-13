import { combineLatest, distinctUntilChanged, first, map, shareReplay, switchMap, tap } from "rxjs";
import { minecraftJar, minecraftJarPipeline, minecraftVersionIds, type MinecraftJar } from "./MinecraftApi";
import { decompileResultPipeline } from "./Decompiler";
import { calculatedLineChanges } from "./LineChanges";
import { diffLeftSelectedMinecraftVersion, selectedMinecraftVersion } from "./State";
import { classNameFromClassFilePath, isClassFilePath, toClassFilePath, withoutClassExtension, type ClassFilePath, type ClassName } from "../utils/Names";

export interface EntryInfo {
    classCrcs: Map<ClassName, number>;
}

const leftJar = minecraftVersionIds.pipe(
    first(versions => versions.length > 0),
    tap(versions => {
        if (!diffLeftSelectedMinecraftVersion.value) {
            diffLeftSelectedMinecraftVersion.next(versions[1] ?? versions[0]);
        }
    }),
    switchMap(() => minecraftJarPipeline(diffLeftSelectedMinecraftVersion)),
    shareReplay({ bufferSize: 1, refCount: true })
);

export const leftDiffResult = decompileResultPipeline(leftJar);

export interface DiffSummary {
    added: number;
    deleted: number;
    modified: number;
}

export interface ChangeInfo {
    state: ChangeState;
    additions?: number;
    deletions?: number;
}

const changedClasses = combineLatest([
    leftJar.pipe(map(getEntriesWithCRC)),
    minecraftJar.pipe(map(getEntriesWithCRC))
]).pipe(
    map(([left, right]) => getChangedEntries(left, right)),
    shareReplay({ bufferSize: 1, refCount: true })
);

// Keep cached line counts across view changes until either version changes.
combineLatest([
    diffLeftSelectedMinecraftVersion.pipe(distinctUntilChanged()),
    selectedMinecraftVersion.pipe(distinctUntilChanged())
]).subscribe(() => calculatedLineChanges.next(new Map()));

export const diffChanges = combineLatest([changedClasses, calculatedLineChanges]).pipe(
    map(([classes, lineChanges]) => {
        const changes = new Map(classes);
        for (const [file, counts] of lineChanges) {
            if (!isClassFilePath(file)) continue;
            const info = classes.get(file);
            if (info) changes.set(file, { ...info, ...counts });
        }
        return changes;
    }),
    shareReplay({ bufferSize: 1, refCount: true })
);

export const diffSummary = changedClasses.pipe(
    map(changes => {
        const summary: DiffSummary = { added: 0, deleted: 0, modified: 0 };
        for (const info of changes.values()) {
            summary[info.state]++;
        }
        return summary;
    })
);

export type ChangeState = "added" | "deleted" | "modified";

function getEntriesWithCRC(jar: MinecraftJar): Map<ClassFilePath, EntryInfo> {
    const entries = new Map<ClassFilePath, EntryInfo>();

    for (const [path, file] of Object.entries(jar.jar.entries)) {
        if (!isClassFilePath(path) || !file) {
            continue;
        }

        const className = classNameFromClassFilePath(path);
        const lastSlash = path.lastIndexOf('/');
        const folder = lastSlash !== -1 ? path.substring(0, lastSlash + 1) : '';
        const fileName = path.substring(folder.length);
        const baseFileName = fileName.includes('$') ? fileName.split('$')[0] : withoutClassExtension(fileName);
        const baseClassName = toClassFilePath(folder + baseFileName);

        const existing = entries.get(baseClassName);
        if (existing) {
            existing.classCrcs.set(className, file.crc32);
        } else {
            entries.set(baseClassName, {
                classCrcs: new Map([[className, file.crc32]]),
            });
        }
    }

    return entries;
}

function getChangedEntries(
    leftEntries: Map<ClassFilePath, EntryInfo>,
    rightEntries: Map<ClassFilePath, EntryInfo>
): Map<ClassFilePath, ChangeInfo> {
    const changes = new Map<ClassFilePath, ChangeInfo>();

    const allKeys = new Set<ClassFilePath>([
        ...leftEntries.keys(),
        ...rightEntries.keys()
    ]);

    for (const key of allKeys) {
        const leftInfo = leftEntries.get(key);
        const rightInfo = rightEntries.get(key);

        if (leftInfo === undefined) {
            changes.set(key, { state: "added" });
        } else if (rightInfo === undefined) {
            changes.set(key, { state: "deleted" });
        } else {
            const leftClasses = leftInfo.classCrcs;
            const rightClasses = rightInfo.classCrcs;

            // Check if any of the classes (including inner classes) have changed by comparing their CRCs.
            // A Map is used to track the CRC of each individual class file that belongs to this base class.
            const hasChanges = leftClasses.size !== rightClasses.size ||
                Array.from(leftClasses.entries()).some(([className, leftCrc]) => rightClasses.get(className) !== leftCrc);

            if (!hasChanges) {
                continue;
            }

            changes.set(key, { state: "modified" });
        }
    }

    return changes;
}
