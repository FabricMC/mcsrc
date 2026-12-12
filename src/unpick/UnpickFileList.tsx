import { CaretDownFilled, CheckOutlined, CloseOutlined, DeleteOutlined, EditOutlined, FolderAddOutlined, MenuFoldOutlined, MenuUnfoldOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { Badge, Button, Dropdown, Flex, Input, Modal, Space, Tooltip, Tree, theme, type TreeDataNode } from "antd";
import { useEffect, useState, type Key } from "react";
import { useT } from "../i18n/I18n";
import { entryName, parentPath } from "./UnpickFiles";
import type { useUnpickEditor } from "./useUnpickEditor";

type UnpickFileListProps = Pick<ReturnType<typeof useUnpickEditor>,
    "busy" | "files" | "folders" | "selectedPath" | "nameEdit" | "setNameEdit" |
    "selectEntry" | "refresh" | "submitName" | "deleteFile"
>;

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
    deleteFile,
}: UnpickFileListProps) {
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [expandedKeys, setExpandedKeys] = useState<Key[]>([]);
    const [modal, modalContext] = Modal.useModal();
    const { token } = theme.useToken();
    const t = useT();

    useEffect(() => {
        const parents: string[] = [];
        for (let parent = parentPath(selectedPath ?? ""); parent; parent = parentPath(parent)) {
            parents.push(parent);
        }
        setExpandedKeys(keys => parents.every(path => keys.includes(path)) ? keys : [...new Set([...keys, ...parents])]);
    }, [selectedPath]);

    const children = new Map<string, TreeDataNode[]>([["", []]]);
    for (const path of folders) {
        children.set(path, []);
    }
    for (const path of folders) {
        children.get(parentPath(path))?.push({
            key: path,
            title: (
                <Dropdown
                    disabled={busy}
                    trigger={["contextMenu"]}
                    menu={{
                        "aria-label": path,
                        items: [
                            { key: "directory", label: t("New folder"), icon: <FolderAddOutlined /> },
                            { key: "file", label: t("New file"), icon: <PlusOutlined /> },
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
            ),
            children: children.get(path),
        });
    }
    for (const file of files) {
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
                            label: t("Rename file"),
                            icon: <EditOutlined />,
                            onClick: ({ domEvent }) => {
                                domEvent.stopPropagation();
                                selectEntry(file.path);
                                setNameEdit({ kind: "file", name: entryName(file.path), originalPath: file.path });
                            },
                        },
                        {
                            key: "delete",
                            label: t("Delete file"),
                            icon: <DeleteOutlined />,
                            danger: true,
                            onClick: ({ domEvent }) => {
                                domEvent.stopPropagation();
                                modal.confirm({
                                    title: t("Delete {0}?", file.path),
                                    okText: t("Delete"),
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
                            <Tooltip title={t("Unsaved changes")} placement="right">
                                <Badge status="warning" role="status" aria-label={t("Unsaved changes")} style={{ marginInlineStart: 4 }} />
                            </Tooltip>
                        )}
                    </span>
                </Dropdown>
            ),
        });
    }
    const nameEditAriaLabel = nameEdit
        ? nameEdit.originalPath
            ? (nameEdit.kind === "directory" ? t("Rename Unpick folder name") : t("Rename Unpick file name"))
            : (nameEdit.kind === "directory" ? t("New Unpick folder name") : t("New Unpick file name"))
        : "";
    const submitNameAriaLabel = nameEdit
        ? nameEdit.originalPath
            ? (nameEdit.kind === "directory" ? t("Save folder") : t("Save file"))
            : (nameEdit.kind === "directory" ? t("Create folder") : t("Create file"))
        : "";

    return (
        <>
            {modalContext}
            <Flex vertical gap={4} style={{ width: sidebarOpen ? "min(220px, 45%)" : 24, flexShrink: 0, overflow: "auto" }}>
                <Flex align="center" vertical={!sidebarOpen} wrap={sidebarOpen ? "wrap" : undefined} gap={sidebarOpen ? 0 : 4}>
                    <Tooltip title={sidebarOpen ? t("Hide files") : t("Show files")}>
                        <Button
                            type="text"
                            size="small"
                            icon={sidebarOpen ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
                            aria-label={t("Toggle Unpick file sidebar")}
                            aria-expanded={sidebarOpen}
                            onClick={() => setSidebarOpen(open => !open)}
                        />
                    </Tooltip>
                    {sidebarOpen && <>
                        <Tooltip title={t("Select top level")}>
                            <Button type="text" size="small" aria-label={t("Select top level")} disabled={busy}
                                style={{ flex: 1, justifyContent: "start", fontWeight: token.fontWeightStrong }}
                                onClick={() => selectEntry("")}>
                                {t("Files")}
                            </Button>
                        </Tooltip>
                        <Tooltip title={t("New file")}>
                            <Button
                                type="text"
                                size="small"
                                icon={<PlusOutlined />}
                                aria-label={t("New file")}
                                disabled={busy}
                                onClick={() => setNameEdit({ kind: "file", name: "" })}
                            />
                        </Tooltip>
                        <Tooltip title={t("New folder")}>
                            <Button
                                type="text"
                                size="small"
                                icon={<FolderAddOutlined />}
                                aria-label={t("New folder")}
                                disabled={busy}
                                onClick={() => setNameEdit({ kind: "directory", name: "" })}
                            />
                        </Tooltip>
                    </>}
                    <Tooltip title={t("Refresh files")} placement={sidebarOpen ? "top" : "right"}>
                        <Button type="text" size="small" icon={<ReloadOutlined />} aria-label={t("Refresh files")} disabled={busy} onClick={refresh} />
                    </Tooltip>
                </Flex>
                {sidebarOpen && nameEdit && (
                    <Space.Compact block size="small">
                        <Input
                            autoFocus
                            key={nameEdit.kind + (nameEdit.originalPath ?? "")}
                            aria-label={nameEditAriaLabel}
                            placeholder={nameEdit.kind === "directory" ? t("Folder name") : t("File name (.unpick)")}
                            value={nameEdit.name}
                            disabled={busy}
                            onChange={event => setNameEdit({ ...nameEdit, name: event.target.value })}
                            onPressEnter={submitName}
                        />
                        <Button icon={<CheckOutlined />} aria-label={submitNameAriaLabel} disabled={busy} onClick={submitName} />
                        <Button icon={<CloseOutlined />} aria-label={t("Cancel")} disabled={busy} onClick={() => setNameEdit(undefined)} />
                    </Space.Compact>
                )}
                {sidebarOpen && (
                    <Tree.DirectoryTree
                        aria-label={t("Unpick files")}
                        showLine
                        motion={0}
                        switcherIcon={({ expanded }) => (
                            <CaretDownFilled className={expanded ? "file-tree-switcher-icon" : "file-tree-switcher-icon file-tree-switcher-icon-collapsed"} />
                        )}
                        expandAction="doubleClick"
                        disabled={busy}
                        treeData={children.get("")}
                        expandedKeys={expandedKeys}
                        onExpand={setExpandedKeys}
                        selectedKeys={selectedPath ? [selectedPath] : []}
                        onSelect={([key]) => {
                            if (typeof key === "string") selectEntry(key);
                        }}
                        styles={{ itemIcon: { position: "relative", flexShrink: 0 }, itemTitle: { flex: 1 } }}
                    />
                )}
            </Flex>
        </>
    );
}
