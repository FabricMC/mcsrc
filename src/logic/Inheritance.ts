import { catchError, defer, filter, firstValueFrom, forkJoin, from, map, of, shareReplay, startWith, switchMap } from "rxjs";
import { jarIndex, type ClassData } from "../workers/jar-index/client";
import { HierarchyNavigation } from './HierarchyNavigation';
import { autoJarIndex } from "./Settings";
import type { ClassName } from "../utils/Names";
import type { Token } from "./Tokens";

export class ClassNode {
    readonly name: ClassName;
    parents: ClassNode[] = [];
    children: ClassNode[] = [];
    classData: ClassData | null = null;

    constructor(name: ClassName) {
        this.name = name;
    }

    getRoot(): ClassNode {
        // oxlint-disable-next-line typescript/no-this-alias
        let n: ClassNode = this;

        while (n.parents.length > 0) {
            n = n.parents[0];
        }

        return n;
    }
}

function buildInheritanceIndex(classes: ClassData[]) {
    const nodes = new Map<ClassName, ClassNode>();
    for (const data of classes) {
        const node = new ClassNode(data.className);
        node.classData = data;
        nodes.set(data.className, node);
    }

    for (const data of classes) {
        const node = nodes.get(data.className)!;
        for (const name of [data.superName, ...data.interfaces]) {
            if (!name) continue;
            const parent = nodes.get(name);
            if (parent && !node.parents.includes(parent)) {
                node.parents.push(parent);
                parent.children.push(node);
            }
        }
    }
    return nodes;
}

export const hierarchyNavigation = jarIndex.pipe(
    switchMap(index => defer(() => forkJoin({
        classes: index.getClassData(),
        members: index.getMemberData(),
    })).pipe(
        map(({ classes, members }) => ({
            jarName: index.minecraftJar.jar.name,
            index: new HierarchyNavigation(classes, members),
        })),
        catchError(error => {
            console.error('Failed to load hierarchy navigation', error);
            return of(null);
        }),
        // Distinguish a pending index from a failed load for one-shot lookups.
        startWith(undefined),
    )),
    shareReplay({ bufferSize: 1, refCount: true }),
);

export async function findDeclaration(token: Token): Promise<ClassName> {
    if (!("descriptor" in token)) return token.className;
    const navigation = await firstValueFrom(hierarchyNavigation.pipe(filter(value => value !== undefined)));
    return navigation?.index.findDeclaration(token) ?? token.className;
}

export const automaticHierarchyNavigation = autoJarIndex.observable.pipe(
    switchMap(enabled => enabled ? hierarchyNavigation : of(null)),
);

export const inheritanceIndex = jarIndex.pipe(
    switchMap(index => from(index.getClassData()).pipe(
        map(classes => ({
            jarName: index.minecraftJar.jar.name,
            nodes: buildInheritanceIndex(classes)
        })),
        catchError(error => {
            console.error("Failed to load inheritance tree", error);
            return of(null);
        })
    )),
    shareReplay({ bufferSize: 1, refCount: true })
);
