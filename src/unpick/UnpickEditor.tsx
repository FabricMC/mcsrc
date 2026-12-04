import { Editor } from "@monaco-editor/react";
import { Alert, Button, Divider, Empty, Flex, Popconfirm } from "antd";
import * as monacoEditor from "monaco-editor";
import { isDarkMode } from "../logic/Browser";
import { useObservable } from "../utils/UseObservable";
import type { JavadocDirectorySource } from "../javadoc/JavadocStorage";
import { UnpickFileList } from "./UnpickFileList";
import { registerUnpickLanguage, UNPICK_LANGUAGE } from "./UnpickLanguage";
import { useUnpickEditor } from "./useUnpickEditor";

registerUnpickLanguage(monacoEditor);

const UnpickEditor = ({ source, directory }: {
    source: JavadocDirectorySource;
    directory: FileSystemDirectoryHandle;
}) => {
    const darkMode = useObservable(isDarkMode);
    const {
        busy,
        error,
        saveError,
        validationMessage,
        selected,
        setModel,
        discardDrafts,
        saveEdit,
        ...fileList
    } = useUnpickEditor(source, directory);

    return (
        <Flex
            role="region"
            aria-label="Unpick definitions"
            gap="small"
            style={{ height: "100%", boxSizing: "border-box", padding: 8 }}
        >
            <UnpickFileList busy={busy} {...fileList} />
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
                                ariaLabel: "Unpick definition",
                                readOnly: busy,
                                autoIndent: "none",
                                minimap: { enabled: false },
                                scrollBeyondLastLine: false,
                                fixedOverflowWidgets: true,
                                wordBasedSuggestions: "off",
                            }}
                        />
                    </div>
                ) : (
                    <Empty
                        image={Empty.PRESENTED_IMAGE_SIMPLE}
                        description={busy ? "Reading definitions…" : fileList.files.length ? "Select an Unpick file" : "No Unpick files"}
                    />
                )}
                {error && <Alert type="error" title={error} />}
                {saveError && (
                    <Alert type="error" title={saveError} action={
                        <Popconfirm title="Discard unsaved Unpick edits?" onConfirm={discardDrafts}>
                            <Button size="small" disabled={busy}>Discard draft</Button>
                        </Popconfirm>
                    } />
                )}
                {validationMessage && <Alert type="error" title={validationMessage} />}
            </Flex>
        </Flex>
    );
};

export default UnpickEditor;
