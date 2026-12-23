import { CaretDownFilled, CheckOutlined, CloseOutlined, DeleteOutlined, EditOutlined, FolderAddOutlined, FolderOpenOutlined, MenuFoldOutlined, MenuUnfoldOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { Badge, Button, Dropdown, Flex, Input, Modal, Space, Tooltip, Tree, theme } from "antd";
import { useEffect, useState, type Key } from "react";
import { MoveUnpickFileModal } from "./MoveUnpickFileModal";
import { folderTree } from "./UnpickFolderTree";
import { entryName, parentPath } from "./UnpickFiles";
import type { useUnpickEditor } from "./useUnpickEditor";

type UnpickFileListProps = Pick<ReturnType<typeof useUnpickEditor>,
    "busy" | "files" | "folders" | "selectedPath" | "nameEdit" | "setNameEdit" |
    "selectEntry" | "refresh" | "submitName" | "moveFile" | "deleteFile"
>;

function parentFolders(path: string) {
    const parents: string[] = [];
    for (let parent = parentPath(path); parent; parent = parentPath(parent)) {
        parents.push(parent);
    }
    return parents;
}

export function UnpickFileList({
    busy,
    files,
    folders,
    selectedPath,
    nameEdit,
    setNameEdit,
    selectEntry,
    refresh,
    submitName,
    moveFile,
    deleteFile,
}: UnpickFileListProps) {
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [search, setSearch] = useState("");
    const [searchExpandedKeys, setSearchExpandedKeys] = useState<Key[]>();
    const [expandedKeys, setExpandedKeys] = useState<Key[]>([]);
    const [movePath, setMovePath] = useState<string>();
    const [modal, modalContext] = Modal.useModal();
    const { token } = theme.useToken();

    useEffect(() => {
        const parents = parentFolders(selectedPath ?? "");
        setExpandedKeys(keys => parents.every(path => keys.includes(path)) ? keys : [...new Set([...keys, ...parents])]);
    }, [selectedPath]);

    const query = search.trim().toLowerCase();
    const visibleFiles = query ? files.filter(file => file.path.toLowerCase().includes(query)) : files;
    let visibleFolders = folders;
    if (query) {
        const ancestors = new Set(visibleFiles.flatMap(file => parentFolders(file.path)));
        visibleFolders = folders.filter(path => ancestors.has(path));
    }

    const children = folderTree(visibleFolders, path => (
        <Dropdown
            disabled={busy}
            trigger={["contextMenu"]}
            menu={{
                "aria-label": path,
                items: [
                    { key: "directory", label: "New folder", icon: <FolderAddOutlined /> },
                    { key: "file", label: "New file", icon: <PlusOutlined /> },
                ],
                onClick: ({ key, domEvent }) => {
                    domEvent.stopPropagation();
                    selectEntry(path);
                    setNameEdit({ kind: key === "directory" ? "directory" : "file", name: "" });
                },
            }}
        >
            <span title={path} style={{ display: "block" }}>{entryName(path)}</span>
        </Dropdown>
    ));
    for (const file of visibleFiles) {
        children.get(parentPath(file.path))?.push({
            key: file.path,
            isLeaf: true,
            title: (
                <Dropdown
                    disabled={busy}
                    trigger={["contextMenu"]}
                    menu={{ items: [
                        {
                            key: "rename",
                            label: "Rename file",
                            icon: <EditOutlined />,
                            onClick: ({ domEvent }) => {
                                domEvent.stopPropagation();
                                selectEntry(file.path);
                                setNameEdit({ kind: "file", name: entryName(file.path), originalPath: file.path });
                            },
                        },
                        {
                            key: "move",
                            label: "Move file…",
                            icon: <FolderOpenOutlined />,
                            disabled: folders.length === 0,
                            onClick: ({ domEvent }) => {
                                domEvent.stopPropagation();
                                setMovePath(file.path);
                            },
                        },
                        {
                            key: "delete",
                            label: "Delete file",
                            icon: <DeleteOutlined />,
                            danger: true,
                            onClick: ({ domEvent }) => {
                                domEvent.stopPropagation();
                                modal.confirm({
                                    title: "Delete " + file.path + "?",
                                    okText: "Delete",
                                    okButtonProps: { danger: true },
                                    onOk: () => deleteFile(file.path),
                                });
                            },
                        },
                    ] }}
                >
                    <span title={file.path} style={{ display: "block", color: file.invalid ? token.colorError : undefined }}>
                        {entryName(file.path)}
                        {file.unsaved && (
                            <Tooltip title="Unsaved changes" placement="right">
                                <Badge status="warning" role="status" aria-label="Unsaved changes" style={{ marginInlineStart: 4 }} />
                            </Tooltip>
                        )}
                    </span>
                </Dropdown>
            ),
        });
    }
    const nameLabel = nameEdit?.kind === "directory" ? "folder" : "file";

    return (
        <>
            {modalContext}
            {movePath && (
                <MoveUnpickFileModal
                    path={movePath}
                    folders={folders}
                    onCancel={() => setMovePath(undefined)}
                    onMove={destination => {
                        setMovePath(undefined);
                        moveFile(movePath, destination);
                    }}
                />
            )}
            <Flex vertical gap={4} style={{ width: sidebarOpen ? "min(220px, 45%)" : 24, flexShrink: 0, overflow: "auto" }}>
                <Flex align="center" vertical={!sidebarOpen} wrap={sidebarOpen ? "wrap" : undefined} gap={sidebarOpen ? 0 : 4}>
                    <Tooltip title={sidebarOpen ? "Hide files" : "Show files"}>
                        <Button
                            type="text"
                            size="small"
                            icon={sidebarOpen ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
                            aria-label="Toggle Unpick file sidebar"
                            aria-expanded={sidebarOpen}
                            onClick={() => setSidebarOpen(open => !open)}
                        />
                    </Tooltip>
                    {sidebarOpen && <>
                        <Tooltip title="Select top level">
                            <Button type="text" size="small" aria-label="Select top level" disabled={busy}
                                style={{ flex: 1, justifyContent: "start", fontWeight: token.fontWeightStrong }}
                                onClick={() => selectEntry("")}>
                                Files
                            </Button>
                        </Tooltip>
                        <Tooltip title="New file">
                            <Button
                                type="text"
                                size="small"
                                icon={<PlusOutlined />}
                                aria-label="New file"
                                disabled={busy}
                                onClick={() => setNameEdit({ kind: "file", name: "" })}
                            />
                        </Tooltip>
                        <Tooltip title="New folder">
                            <Button
                                type="text"
                                size="small"
                                icon={<FolderAddOutlined />}
                                aria-label="New folder"
                                disabled={busy}
                                onClick={() => setNameEdit({ kind: "directory", name: "" })}
                            />
                        </Tooltip>
                    </>}
                    <Tooltip title="Refresh files" placement={sidebarOpen ? "top" : "right"}>
                        <Button type="text" size="small" icon={<ReloadOutlined />} aria-label="Refresh files" disabled={busy} onClick={refresh} />
                    </Tooltip>
                </Flex>
                {sidebarOpen && (
                    <Input.Search
                        type="search"
                        size="small"
                        allowClear
                        aria-label="Search Unpick files"
                        placeholder="Search files"
                        value={search}
                        onChange={event => {
                            setSearch(event.target.value);
                            setSearchExpandedKeys(undefined);
                        }}
                    />
                )}
                {sidebarOpen && nameEdit && (
                    <Space.Compact block size="small">
                        <Input
                            autoFocus
                            key={nameEdit.kind + (nameEdit.originalPath ?? "")}
                            aria-label={`${nameEdit.originalPath ? "Rename" : "New"} Unpick ${nameLabel} name`}
                            placeholder={nameEdit.kind === "directory" ? "Folder name" : "File name (.unpick)"}
                            value={nameEdit.name}
                            disabled={busy}
                            onChange={event => setNameEdit({ ...nameEdit, name: event.target.value })}
                            onPressEnter={submitName}
                        />
                        <Button icon={<CheckOutlined />} aria-label={`${nameEdit.originalPath ? "Save" : "Create"} ${nameLabel}`} disabled={busy} onClick={submitName} />
                        <Button icon={<CloseOutlined />} aria-label="Cancel" disabled={busy} onClick={() => setNameEdit(undefined)} />
                    </Space.Compact>
                )}
                {sidebarOpen && (
                    <div style={{ overflow: "auto" }}>
                        {query && visibleFiles.length === 0 && <span role="status">No matching files</span>}
                        <Tree.DirectoryTree
                            aria-label="Unpick files"
                            style={{ minWidth: "max-content" }}
                            showLine
                            motion={0}
                            switcherIcon={({ expanded }) => (
                                <CaretDownFilled className={expanded ? "file-tree-switcher-icon" : "file-tree-switcher-icon file-tree-switcher-icon-collapsed"} />
                            )}
                            expandAction="doubleClick"
                            disabled={busy}
                            treeData={children.get("")}
                            expandedKeys={query ? searchExpandedKeys ?? visibleFolders : expandedKeys}
                            onExpand={query ? setSearchExpandedKeys : setExpandedKeys}
                            selectedKeys={selectedPath ? [selectedPath] : []}
                            onSelect={([key]) => {
                                if (typeof key === "string") selectEntry(key);
                            }}
                            styles={{ itemIcon: { position: "relative", flexShrink: 0 }, itemTitle: { flex: 1 } }}
                        />
                    </div>
                )}
            </Flex>
        </>
    );
}
