import type { TreeDataNode } from "antd";
import type { ReactNode } from "react";
import { parentPath } from "./UnpickFiles";

export function folderTree(folders: string[], renderTitle: (path: string) => ReactNode) {
    const children = new Map<string, TreeDataNode[]>([["", []]]);
    for (const path of folders) {
        children.set(path, []);
    }
    for (const path of folders) {
        children.get(parentPath(path))?.push({
            key: path,
            title: renderTitle(path),
            children: children.get(path),
        });
    }
    return children;
}
