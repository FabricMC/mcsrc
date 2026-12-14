import { describe, expect, it, vi } from "vitest";

// Hoisted vi.mock factories cannot reference top-level static imports.
vi.mock("../../logic/Settings", async () => {
    const { BehaviorSubject } = await import("rxjs");
    return { autoJarIndex: { observable: new BehaviorSubject(false) } };
});

vi.mock("../../workers/jar-index/client", async () => {
    const { Subject } = await import("rxjs");
    return { jarIndex: new Subject() };
});

vi.mock("../../logic/tabs", () => ({
    InheritanceViewTab: class {},
    openCodeTab: vi.fn(),
}));

import { ClassNode } from "../../logic/Inheritance";
import { toClassName } from "../../utils/Names";
import { buildGraphData } from "./InheritanceGraph";

describe("InheritanceGraph layout", () => {
    it("expands node width and prevents sibling overlap for long class names", () => {
        const root = new ClassNode(toClassName("net/minecraft/util/RandomSource"));
        const longChild = new ClassNode(toClassName("net/minecraft/world/RandomSequences$DirtyMarkingRandomSource"));
        const mediumChild = new ClassNode(toClassName("net/minecraft/world/level/levelgen/ThreadSafeLegacyRandomSource"));
        const shortChild = new ClassNode(toClassName("net/minecraft/world/level/levelgen/XoroshiroRandomSource"));

        root.children.push(longChild, mediumChild, shortChild);
        longChild.parents.push(root);
        mediumChild.parents.push(root);
        shortChild.parents.push(root);

        const { nodes } = buildGraphData(root);
        const byId = new Map(nodes.map((node) => [node.id, node]));

        const rootNode = byId.get(root.name)!;
        const longNode = byId.get(longChild.name)!;
        const mediumNode = byId.get(mediumChild.name)!;
        const shortNode = byId.get(shortChild.name)!;

        expect(rootNode.initialWidth).toBe(150);
        expect(longNode.initialWidth!).toBeGreaterThan(250);
        expect(mediumNode.initialWidth!).toBeGreaterThan(150);

        for (const node of nodes) {
            expect(node.style?.width).toBe("max-content");
            expect(node.style?.whiteSpace).toBe("nowrap");
            expect(node.style?.minWidth).toBe(`${node.initialWidth}px`);
        }

        // Verify sibling nodes do not horizontally overlap
        const siblings = [longNode, mediumNode, shortNode].sort((a, b) => a.position.x - b.position.x);
        for (let i = 1; i < siblings.length; i++) {
            const prev = siblings[i - 1];
            const curr = siblings[i];
            expect(prev.position.x + prev.initialWidth!).toBeLessThan(curr.position.x);
        }
    });
});
