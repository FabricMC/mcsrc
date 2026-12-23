import { Modal, Tree } from "antd";
import { useState } from "react";
import { entryName, parentPath } from "./UnpickFiles";
import { folderTree } from "./UnpickFolderTree";

interface MoveUnpickFileModalProps {
    path: string;
    folders: string[];
    onMove: (destination: string) => void;
    onCancel: () => void;
}

export function MoveUnpickFileModal({ path, folders, onMove, onCancel }: MoveUnpickFileModalProps) {
    const currentFolder = parentPath(path);
    const [destination, setDestination] = useState(currentFolder);
    const children = folderTree(folders, entryName);

    return (
        <Modal
            open
            title={`Move ${entryName(path)}`}
            okText="Move"
            okButtonProps={{ disabled: destination === currentFolder }}
            onOk={() => onMove(destination)}
            onCancel={onCancel}
            styles={{ body: { maxHeight: "60vh", overflow: "auto" } }}
        >
            <Tree.DirectoryTree
                aria-label="Destination folder"
                defaultExpandAll
                expandAction="doubleClick"
                treeData={[{ key: "", title: "Top level", children: children.get("") }]}
                selectedKeys={[destination]}
                onSelect={([key]) => {
                    if (typeof key === "string") setDestination(key);
                }}
            />
        </Modal>
    );
}
