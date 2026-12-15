import { ReactFlow, type Node, type Edge, Background, useReactFlow, ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { theme } from "antd";
import { ClassNode } from "../../logic/Inheritance";
import { isInterface, isAbstract } from "../../utils/Classfile";
import { useLayoutEffect, useMemo } from "react";
import dagre from "dagre";
import { InheritanceViewTab, openCodeTab } from "../../logic/tabs";
import { toClassFilePath, toClassName } from "../../utils/Names";

const MIN_NODE_WIDTH = 150;
const NODE_HEIGHT = 50;
const NODE_HORIZONTAL_PADDING = 28;
const NODE_FONT_SIZE = 12;
const FALLBACK_CHAR_WIDTH = 7.5;

let measureContext: CanvasRenderingContext2D | null | undefined;

function getMeasureContext(): CanvasRenderingContext2D | null {
    if (measureContext !== undefined) return measureContext;
    if (typeof document === "undefined") {
        measureContext = null;
        return null;
    }
    measureContext = document.createElement("canvas").getContext("2d");
    return measureContext;
}

function measureNodeWidth(label: string, italic: boolean, fontFamily: string): number {
    const ctx = getMeasureContext();
    let textWidth: number;

    if (ctx) {
        ctx.font = `${italic ? "italic " : ""}${NODE_FONT_SIZE}px ${fontFamily}`;
        textWidth = ctx.measureText(label).width;
    } else {
        textWidth = label.length * FALLBACK_CHAR_WIDTH;
    }

    return Math.max(MIN_NODE_WIDTH, Math.ceil(textWidth) + NODE_HORIZONTAL_PADDING);
}

export function buildGraphData(classNode: ClassNode, fontFamily = "sans-serif"): { nodes: Node[]; edges: Edge[]; } {
    const nodes: Node[] = [];
    const nodeWidths = new Map<string, number>();
    const edges: Edge[] = [];
    const visited = new Set<string>();

    const getSimpleClassName = (fullName: string) => {
        const i = fullName.lastIndexOf('/');
        return i === -1 ? fullName : fullName.substring(i + 1);
    };

    function createFlowNode(node: ClassNode): Node {
        const isSelected = node.name === classNode.name;
        const nodeIsInterface = node.classData ? isInterface(node.classData.accessFlags) : false;
        const nodeIsAbstract = node.classData ? isAbstract(node.classData.accessFlags) : false;
        const isItalic = nodeIsInterface || nodeIsAbstract;
        let background = "#fff";
        let color = "#000";
        let borderStyle = "1px solid #1890ff";

        if (isSelected) {
            background = "#1890ff";
            color = "#fff";
        } else if (nodeIsInterface) {
            background = "#e6f7ff";
            borderStyle = "2px dashed #1890ff";
        } else if (nodeIsAbstract) {
            background = "#fff7e6";
            borderStyle = "1px dashed #fa8c16";
        }

        const label = getSimpleClassName(node.name);
        const width = measureNodeWidth(label, isItalic, fontFamily);
        nodeWidths.set(node.name, width);

        return {
            id: node.name,
            data: { label },
            position: { x: 0, y: 0 }, // Will be calculated by dagre
            initialWidth: width,
            initialHeight: NODE_HEIGHT,
            style: {
                background,
                color,
                border: borderStyle,
                borderRadius: "5px",
                padding: "10px",
                cursor: "pointer",
                fontStyle: isItalic ? "italic" : "normal",
                width: "max-content",
                minWidth: `${width}px`,
                whiteSpace: "nowrap",
            },
        };
    }

    function addNodeWithParents(node: ClassNode): void {
        if (visited.has(node.name)) return;
        visited.add(node.name);

        nodes.push(createFlowNode(node));

        // Add all parents
        node.parents.forEach((parent) => {
            edges.push({
                id: `${parent.name}-${node.name}`,
                source: parent.name,
                target: node.name,
                animated: false,
            });
            addNodeWithParents(parent);
        });
    }

    function addNodeWithChildren(node: ClassNode): void {
        if (visited.has(node.name)) return;
        visited.add(node.name);

        nodes.push(createFlowNode(node));

        // Add all children
        node.children.forEach((child) => {
            edges.push({
                id: `${node.name}-${child.name}`,
                source: node.name,
                target: child.name,
                animated: false,
            });
            addNodeWithChildren(child);
        });
    }

    // First add the selected node and its parents
    addNodeWithParents(classNode);

    // Then add the children of the selected node
    classNode.children.forEach((child) => {
        edges.push({
            id: `${classNode.name}-${child.name}`,
            source: classNode.name,
            target: child.name,
            animated: false,
        });
        addNodeWithChildren(child);
    });

    // Use dagre to calculate positions
    const dagreGraph = new dagre.graphlib.Graph();
    dagreGraph.setDefaultEdgeLabel(() => ({}));
    dagreGraph.setGraph({
        rankdir: 'TB', // Top to Bottom
        nodesep: 100,
        ranksep: 100,
        edgesep: 50
    });

    // Add nodes to dagre graph
    nodes.forEach((node) => {
        dagreGraph.setNode(node.id, {
            width: nodeWidths.get(node.id) ?? MIN_NODE_WIDTH,
            height: NODE_HEIGHT,
        });
    });

    // Add edges to dagre graph
    edges.forEach((edge) => {
        dagreGraph.setEdge(edge.source, edge.target);
    });

    // Calculate layout
    dagre.layout(dagreGraph);

    // Apply calculated positions to nodes
    const layoutedNodes = nodes.map((node) => {
        const nodeWithPosition = dagreGraph.node(node.id);
        return {
            ...node,
            position: {
                x: nodeWithPosition.x - nodeWithPosition.width / 2,
                y: nodeWithPosition.y - nodeWithPosition.height / 2,
            },
        };
    });

    console.log(`Graph built: ${layoutedNodes.length} nodes, ${edges.length} edges`);
    return { nodes: layoutedNodes, edges };
}

const InheritanceGraphInner = ({ tab, data }: { tab: InheritanceViewTab; data: ClassNode; }) => {
    const { getViewport, setViewport, fitView } = useReactFlow();
    const { token } = theme.useToken();

    const { nodes, edges } = useMemo(() => buildGraphData(data, token.fontFamily), [data, token.fontFamily]);
    const onMoveEnd = (e: MouseEvent | TouchEvent | null) => {
        // If the move is not user-initiated, e is null
        if (e == null) return;
        tab.viewport = getViewport();
    };

    useLayoutEffect(() => {
        const viewport = tab.viewport;

        if (viewport) {
            setViewport(viewport, { duration: 0 });
        } else {
            fitView({ duration: 0 });
        }
    }, [tab, setViewport, fitView]);

    return (
        <ReactFlow
            nodes={nodes}
            edges={edges}
            nodesConnectable={false}
            onNodeClick={(_, { id }) => openCodeTab(toClassFilePath(toClassName(id)))}
            onMoveEnd={onMoveEnd}
            defaultViewport={tab.viewport}
            proOptions={{ hideAttribution: true }}
        >
            <Background />
        </ReactFlow>
    );
};

const InheritanceGraph = ({ tab, data }: { tab: InheritanceViewTab, data: ClassNode; }) => {
    return (
        <div
            style={{
                height: "calc(100svh - 6rem)"
            }}
        >
            <ReactFlowProvider>
                <InheritanceGraphInner tab={tab} data={data} />
            </ReactFlowProvider>
        </div>
    );
};

export default InheritanceGraph;
