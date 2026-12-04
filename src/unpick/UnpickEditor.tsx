import { Editor } from "@monaco-editor/react";
import { CheckOutlined, CloseOutlined, DeleteOutlined, FileTextOutlined, MenuFoldOutlined, MenuUnfoldOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { Alert, Badge, Button, ConfigProvider, Divider, Empty, Flex, Input, Menu, Popconfirm, Space, Tooltip, Typography, theme } from "antd";
import * as monacoEditor from "monaco-editor";
import { useState } from "react";
import { isDarkMode } from "../logic/Browser";
import { useObservable } from "../utils/UseObservable";
import type { JavadocDirectorySource } from "../javadoc/JavadocStorage";
import { registerUnpickLanguage, UNPICK_LANGUAGE } from "./UnpickLanguage";
import { useUnpickEditor } from "./useUnpickEditor";
import { useT } from "../i18n/I18n";

registerUnpickLanguage(monacoEditor);

const UnpickEditor = ({ source, directory }: {
    source: JavadocDirectorySource;
    directory: FileSystemDirectoryHandle;
}) => {
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const darkMode = useObservable(isDarkMode);
    const { token } = theme.useToken();
    const t = useT();
    const {
        busy,
        error,
        saveError,
        validationMessage,
        files,
        selected,
        newName,
        setNewName,
        setModel,
        selectFile,
        refresh,
        discardDrafts,
        saveEdit,
        createFile,
        deleteFile,
    } = useUnpickEditor(source, directory);

    return (
        <Flex
            role="region"
            aria-label={t("Unpick definitions")}
            gap="small"
            style={{ height: "100%", boxSizing: "border-box", padding: 8 }}
        >
            <Flex vertical gap={4} style={{ width: sidebarOpen ? "min(220px, 45%)" : 24, flexShrink: 0, overflow: "auto" }}>
                <Flex align="center" vertical={!sidebarOpen} gap={sidebarOpen ? 0 : 4}>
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
                        <Typography.Text strong style={{ flex: 1 }}>{t("Files")}</Typography.Text>
                        <Tooltip title={newName === undefined ? t("New file") : t("Cancel new file")}>
                            <Button
                                type="text"
                                size="small"
                                icon={newName === undefined ? <PlusOutlined /> : <CloseOutlined />}
                                aria-label={newName === undefined ? t("New file") : t("Cancel new file")}
                                disabled={busy}
                                onClick={() => setNewName(name => name === undefined ? "" : undefined)}
                            />
                        </Tooltip>
                    </>}
                    <Tooltip title={t("Refresh files")} placement={sidebarOpen ? "top" : "right"}>
                        <Button type="text" size="small" icon={<ReloadOutlined />} aria-label={t("Refresh files")} disabled={busy} onClick={refresh} />
                    </Tooltip>
                    {sidebarOpen && (
                        <Popconfirm title={t('Delete {0}?', String(selected?.path))} okText={t("Delete")} onConfirm={() => selected && deleteFile(selected.path)}>
                            <Button type="text" size="small" icon={<DeleteOutlined />} aria-label={t("Delete file")} disabled={!selected || busy} />
                        </Popconfirm>
                    )}
                </Flex>
                {sidebarOpen && newName !== undefined && (
                    <Space.Compact block size="small">
                        <Input
                            autoFocus
                            aria-label={t("New Unpick file name")}
                            placeholder={t("File name (.unpick)")}
                            value={newName}
                            disabled={busy}
                            onChange={event => setNewName(event.target.value)}
                            onPressEnter={createFile}
                        />
                        <Button icon={<CheckOutlined />} aria-label={t("Create file")} disabled={busy} onClick={createFile} />
                    </Space.Compact>
                )}
                {sidebarOpen && (
                    <ConfigProvider theme={{
                        components: { Menu: { itemSelectedColor: token.colorTextLightSolid, itemSelectedBg: token.colorPrimary } },
                    }}>
                        <Menu
                            aria-label={t("Unpick files")}
                            mode="inline"
                            inlineIndent={6}
                            style={{ border: 0, overflowY: "auto" }}
                            styles={{ item: { height: 28, lineHeight: "28px", margin: 0, width: "100%" } }}
                            selectedKeys={selected ? [selected.path] : []}
                            onSelect={({ key }) => selectFile(key)}
                            items={files.map(file => ({
                                key: file.path,
                                title: file.path,
                                icon: <FileTextOutlined aria-hidden="true" />,
                                danger: file.invalid,
                                label: file.path,
                                "aria-label": file.path,
                                extra: file.unsaved && (
                                    <Tooltip title={t("Unsaved changes")} placement="right">
                                        <Badge status="warning" role="status" aria-label={t("Unsaved changes")} />
                                    </Tooltip>
                                ),
                            }))}
                        />
                    </ConfigProvider>
                )}
            </Flex>
            <Divider type="vertical" style={{ height: "auto", alignSelf: "stretch", margin: 0 }} />
            <Flex vertical gap={4} style={{ flex: 1, minWidth: 0 }}>
                {selected ? (
                    <div style={{ flex: 1, minHeight: 80 }}>
                        <Editor
                            key={selected.path}
                            language={UNPICK_LANGUAGE}
                            value={selected.content}
                            theme={darkMode ? "vs-dark" : "vs"}
                            onMount={editor => setModel(editor.getModel())}
                            onChange={value => saveEdit(selected.path, value ?? "")}
                            options={{
                                ariaLabel: t("Unpick definition"),
                                readOnly: busy,
                                autoIndent: "none",
                                minimap: { enabled: false },
                                scrollBeyondLastLine: false,
                                fixedOverflowWidgets: true,
                                wordBasedSuggestions: "off",
                            }}
                        />
                    </div>
                ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={busy ? t("Reading definitions…") : t("No Unpick files")} />}
                {error && <Alert type="error" title={error} />}
                {saveError && (
                    <Alert type="error" title={saveError} action={
                        <Popconfirm title={t("Discard unsaved Unpick edits?")} onConfirm={discardDrafts}>
                            <Button size="small" disabled={busy}>{t("Discard draft")}</Button>
                        </Popconfirm>
                    } />
                )}
                {validationMessage && <Alert type="error" title={validationMessage} />}
            </Flex>
        </Flex>
    );
};

export default UnpickEditor;
