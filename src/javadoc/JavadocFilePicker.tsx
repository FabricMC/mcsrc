import { DownOutlined, FileAddOutlined, FolderOpenOutlined } from "@ant-design/icons";
import { Button, Dropdown, message, Tooltip, type MenuProps } from "antd";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useObservable } from "../utils/UseObservable";
import { diffView, selectedMinecraftVersion } from "../logic/State";
import { showAnnotaterShortcut } from "../logic/Settings";
import AnnotaterIcon from "../ui/annotater.svg?react";
import AnnotaterSadIcon from "../ui/annotater-sad.svg?react";
import { activateJavadocFile, activeJavadocFile, activeJavadocToken, deactivateJavadocFile } from "./Javadoc";
import { readAnnotaterDirectory } from "./AnnotaterProject";
import { flushJavadocDrafts } from "./JavadocAutosave";
import {
    createJavadocFile,
    readJavadocDirectory,
    readJavadocFile,
    type JavadocFormat,
    type JavadocSource,
} from "./JavadocStorage";
import { t as translate, useT } from "../i18n/I18n";

const filePickerSupported = "showOpenFilePicker" in window && "showSaveFilePicker" in window;
const directoryPickerSupported = "showDirectoryPicker" in window;
const pickerSupported = filePickerSupported || directoryPickerSupported;

const JavadocFilePicker = ({ annotaterShortcut = false, onOpen }: {
    annotaterShortcut?: boolean;
    onOpen?: () => void;
}) => {
    const selectedFile = useObservable(activeJavadocFile);
    const [loading, setLoading] = useState(false);
    const [hovered, setHovered] = useState(false);
    const [unsupportedAttempt, setUnsupportedAttempt] = useState(0);
    const [messageApi, contextHolder] = message.useMessage();
    const t = useT();

    const handleUnsupported = () => {
        setUnsupportedAttempt(attempt => attempt + 1);
        messageApi.error(t("This browser does not support direct filesystem access."));
    };

    const items: MenuProps["items"] = [
        {
            key: "open",
            label: t("Open mapping file…"),
            icon: <FolderOpenOutlined />,
        },
        {
            key: "open-directory",
            label: t("Open Enigma directory…"),
            icon: <FolderOpenOutlined />,
        },
        { type: "divider" },
        {
            key: "tiny2",
            label: t("Create Tiny v2…"),
            icon: <FileAddOutlined />,
        },
        {
            key: "enigma",
            label: t("Create Enigma…"),
            icon: <FileAddOutlined />,
        },
    ];

    const openMappings = async (key: string) => {
        const supported = key === "annotater" || key === "open-directory"
            ? directoryPickerSupported
            : filePickerSupported;
        if (!supported) {
            handleUnsupported();
            return;
        }

        setLoading(true);

        try {
            activeJavadocToken.next(null);
            await flushJavadocDrafts();
            let source: JavadocSource;
            if (key === "open") {
                const [handle] = await window.showOpenFilePicker({
                    multiple: false,
                    types: [mappingFilePickerType],
                });
                source = await readJavadocFile(handle);
            } else if (key === "annotater") {
                const handle = await window.showDirectoryPicker({ id: "annotater", mode: "readwrite" });
                const project = await readAnnotaterDirectory(handle);
                source = project.source;
                diffView.next(false);
                selectedMinecraftVersion.next(project.version);
            } else if (key === "open-directory") {
                const handle = await window.showDirectoryPicker({ mode: "readwrite" });
                source = await readJavadocDirectory(handle);
            } else if (key === "tiny2" || key === "enigma") {
                const handle = await window.showSaveFilePicker(createPickerOptions(key));
                source = await createJavadocFile(handle, key);
            } else {
                throw new Error(t('Unknown Javadoc action: {0}', key));
            }

            activateJavadocFile(source);
            if (key === "annotater") {
                showAnnotaterShortcut.value = true;
            }
            messageApi.success(t("Javadoc mappings opened."));
            if (key === "annotater" && source.kind === "directory" && !source.runtimeLibraries) {
                messageApi.warning(t("Unpick is disabled because runtime JARs are unavailable. Run ./gradlew prepareMcSrc and reopen the project."));
            }
            onOpen?.();
        } catch (error) {
            if (!(error instanceof DOMException && error.name === "AbortError")) {
                console.error("Unable to open Javadoc mappings:", error);
                const detail = error instanceof Error ? ` ${error.message}` : "";
                messageApi.error(t('Unable to open Javadoc mappings.{0}', detail));
            }
        } finally {
            setLoading(false);
        }
    };

    const stopAnnotating = async () => {
        setLoading(true);

        try {
            await flushJavadocDrafts();
            deactivateJavadocFile();
        } catch (error) {
            console.error("Unable to exit Javadoc mode:", error);
            messageApi.error(t("Unable to save Javadoc changes. Resolve the save error before exiting Javadoc mode."));
        } finally {
            setLoading(false);
        }
    };

    if (annotaterShortcut) {
        const Icon = selectedFile && hovered ? AnnotaterSadIcon : AnnotaterIcon;

        return (
            <>
                {contextHolder}
                <Tooltip title={selectedFile
                    ? t("When adding Javadocs to classes, version comparison and selection cannot be used. Click here to exit Javadoc editor mode.")
                    : t("Open Annotater directory…")}>
                    <Button
                        aria-label={selectedFile ? t("Annotatering: exit Javadoc editing mode") : t("Open Annotater directory")}
                        aria-pressed={selectedFile !== null}
                        type={selectedFile ? "primary" : "default"}
                        disabled={loading}
                        loading={loading}
                        icon={<Icon width="18" height="18" aria-hidden="true" />}
                        onMouseEnter={() => setHovered(true)}
                        onMouseLeave={() => setHovered(false)}
                        onClick={() => selectedFile ? stopAnnotating() : openMappings("annotater")}
                    >
                        {selectedFile ? t("Annotatering") : null}
                    </Button>
                </Tooltip>
            </>
        );
    }

    const button = (
        <Dropdown
            disabled={!pickerSupported || loading}
            menu={{ items, onClick: ({ key }) => openMappings(key) }}
            trigger={["click"]}
        >
            <Button
                data-testid="javadoc-mappings"
                disabled={loading}
                loading={loading}
                icon={<FolderOpenOutlined />}
                onClick={() => {
                    if (!pickerSupported) handleUnsupported();
                }}
            >
                {selectedFile?.handle.name ?? t("Javadoc mappings")}
                <DownOutlined />
            </Button>
        </Dropdown>
    );

    return (
        <>
            {contextHolder}
            {pickerSupported ? button : (
                <Tooltip title={t("This browser does not support direct filesystem access.")}>
                    <span>{button}</span>
                </Tooltip>
            )}
            <Tooltip title={directoryPickerSupported
                ? t('Open a directory containing config.json with "mappings" and "version" keys.')
                : t("This browser does not support direct filesystem access.")}>
                <span>
                    <Button
                        data-testid="annotater-directory"
                        disabled={loading}
                        loading={loading}
                        icon={<AnnotaterIcon width="18" height="18" aria-hidden="true" />}
                        onClick={() => openMappings("annotater")}
                    >
                        {t("Open Annotater directory…")}
                    </Button>
                </span>
            </Tooltip>
            {unsupportedAttempt >= 3 && createPortal(
                <div
                    key={unsupportedAttempt}
                    style={{
                        position: "fixed",
                        bottom: 8,
                        left: -48,
                        width: 44,
                        height: 47,
                        pointerEvents: "none",
                        zIndex: 2000,
                        animation: "javadoc-not-supported-slide 3s linear forwards",
                    }}
                    aria-hidden="true"
                    onAnimationEnd={() => setUnsupportedAttempt(0)}
                >
                    <style>{`
                        @keyframes javadoc-not-supported-slide {
                            to { transform: translateX(calc(100vw + 96px)); }
                        }
                        @keyframes javadoc-not-supported-offset {
                            50% { transform: translateY(-36px); }
                        }
                    `}</style>
                    <svg
                        viewBox="-1 -1 46 49"
                        width="44"
                        height="47"
                        style={{ animation: "javadoc-not-supported-offset 0.5s ease-in-out infinite" }}
                    >
                        <path
                            fill="white"
                            stroke="#535353"
                            strokeWidth="0.6"
                            strokeLinejoin="round"
                            fillRule="evenodd"
                            d="M2 17H4V21H6V23H8V25H12V23H14V21H17V19H20V17H22V4H24V2H40V4H42V13H32V15H38V17H30V21H34V25H32V23H30V30H28V33H26V35H24V43H26V45H22V39H20V37H18V39H16V41H14V43H16V45H12V37H10V35H8V33H6V31H4V29H2ZM26 5V7H28V5Z"
                        />
                    </svg>
                </div>,
                document.body,
            )}
        </>
    );
};

const mappingFilePickerType: FilePickerAcceptType = {
    description: translate("Javadoc mappings"),
    accept: {
        "text/plain": [".tiny", ".mapping"],
    },
};

function createPickerOptions(format: JavadocFormat): SaveFilePickerOptions {
    const tiny = format === "tiny2";
    const extension = tiny ? ".tiny" : ".mapping";

    return {
        excludeAcceptAllOption: true,
        suggestedName: tiny ? "javadocs.tiny" : "javadocs.mapping",
        types: [{
            description: tiny ? translate("Tiny v2 mappings") : translate("Enigma mappings"),
            accept: { "text/plain": [extension] },
        }],
    };
}

export default JavadocFilePicker;
