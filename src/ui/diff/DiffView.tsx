import { MenuFoldOutlined } from "@ant-design/icons";
import { Button, Drawer, Empty, Flex, Splitter, Tooltip, Typography } from "antd";
import { useEffect } from "react";
import { skip } from "rxjs";
import { isThin } from "../../logic/Browser";
import {
    getDiffSummary,
    type DiffSummary,
} from "../../logic/Diff";
import { diffView, mobileDrawerOpen, selectedFile } from "../../logic/State";
import { useObservable } from "../../utils/UseObservable";
import { FilepathHeader } from "../FilepathHeader";
import DiffCode from "./DiffCode";
import { DiffNavigationButtons, DiffViewModeButtons } from "./DiffViewActions";
import DiffViewFileList from "./DiffViewFileList";
import DiffVersionSelection from "./DiffVersionSelection";
import { useT } from '../../i18n/I18n';

const { Text, Title } = Typography;

const closeMobileDrawer = () => mobileDrawerOpen.next(false);
const openMobileDrawer = () => mobileDrawerOpen.next(true);
const exitDiffView = () => diffView.next(false);

const DiffView = () => {
    const isSmall = useObservable(isThin);

    if (isSmall) {
        return <MobileDiffView />;
    }

    return <DesktopDiffView />;
};

const DesktopDiffView = () => {
    return (
        <Splitter className="diff-shell">
            <Splitter.Panel
                defaultSize={340}
                min={260}
                max={420}
                className="diff-sidebar-panel"
            >
                <DiffSidebar />
            </Splitter.Panel>
            <Splitter.Panel className="diff-editor-panel">
                <DiffMainPane />
            </Splitter.Panel>
        </Splitter>
    );
};

const MobileDiffView = () => {
    const drawerOpen = useObservable(mobileDrawerOpen);

    useEffect(() => {
        openMobileDrawer();

        const subscription = selectedFile.pipe(skip(1)).subscribe(() => {
            closeMobileDrawer();
        });

        return () => subscription.unsubscribe();
    }, []);

    return (
        <Flex vertical style={{ height: "100%", minHeight: 0 }}>
            <Drawer
                onClose={closeMobileDrawer}
                open={drawerOpen}
                placement="left"
                styles={{ body: { padding: 0 } }}
                closeIcon={false}
            >
                <DiffSidebar closeAction="close" />
            </Drawer>
            <MobileDiffHeader />
            <DiffMainPane showHeader={false} />
        </Flex>
    );
};

const MobileDiffHeader = () => {
    const t = useT();
    return (
        <Flex align="center" gap={8} style={{ padding: 8 }} wrap={false}>
            <Flex flex={1} justify="flex-start">
                <Tooltip title={t('Open changed files')}>
                    <Button
                        type="primary"
                        icon={<MenuFoldOutlined />}
                        onClick={openMobileDrawer}
                        aria-label={t('Open changed files')}
                    />
                </Tooltip>
            </Flex>
            <Flex gap={6} justify="center" wrap={false}>
                <DiffNavigationButtons />
                <DiffViewModeButtons />
            </Flex>
            <Flex flex={1} justify="flex-end">
                <Button
                    danger
                    onClick={exitDiffView}
                    aria-label={t('Exit diff view')}
                >
                    {t('Exit')}
                </Button>
            </Flex>
        </Flex>
    );
};

type SidebarCloseAction = "close" | "exit";

const DiffSidebar = ({ closeAction = "exit" }: { closeAction?: SidebarCloseAction; }) => {
    const t = useT();
    const summary = useObservable<DiffSummary>(getDiffSummary());

    return (
        <aside style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
            <Flex vertical gap={10} style={{ padding: 12 }}>
                <Flex justify="space-between" align="center" gap={8}>
                    <div>
                        <Title level={5} style={{ margin: 0 }}>{t('Compare')}</Title>
                        <DiffSummaryLine summary={summary} />
                    </div>
                    <DiffSidebarCloseButton action={closeAction} />
                </Flex>
                <div style={{ display: "flex", justifyContent: "center", overflowX: "hidden" }}>
                    <DiffVersionSelection />
                </div>
            </Flex>
            <DiffViewFileList />
        </aside>
    );
};

const DiffSidebarCloseButton = ({ action }: { action: SidebarCloseAction; }) => {
    const t = useT();
    const isExitAction = action === "exit";

    return (
        <Button
            danger={isExitAction}
            onClick={isExitAction ? exitDiffView : closeMobileDrawer}
        >
            {isExitAction ? t('Exit') : t('Close')}
        </Button>
    );
};

const DiffSummaryLine = ({ summary }: { summary?: DiffSummary; }) => {
    const t = useT();
    if (!summary) {
        return <Text type="secondary">{t('Loading changes...')}</Text>;
    }

    if (summary.added === 0 && summary.deleted === 0 && summary.modified === 0) {
        return <Text type="secondary">{t('No changed files')}</Text>;
    }

    return (
        <Flex gap={8} wrap>
            <Text type="success" strong>+{summary.added}</Text>
            <Text type="danger" strong>-{summary.deleted}</Text>
            <Text type="secondary">{t('{0} modified', summary.modified)}</Text>
        </Flex>
    );
};
const DiffMainPane = ({ showHeader = true }: { showHeader?: boolean; }) => {
    const currentFile = useObservable(selectedFile);

    return (
        <Flex vertical style={{ flex: 1, height: "100%", minHeight: 0 }}>
            {showHeader && (
                <Flex align="center" justify="space-between" style={{ minHeight: 0 }}>
                    <FilepathHeader />
                    <Flex gap={6} wrap={false} style={{ padding: "5px 9px 5px 0px", flexShrink: 0 }}>
                        <DiffNavigationButtons />
                        <DiffViewModeButtons />
                    </Flex>
                </Flex>
            )}
            <div className="diff-code-frame">
                {currentFile ? <DiffCode key={currentFile} /> : <DiffPlaceholder />}
            </div>
        </Flex>
    );
};

const DiffPlaceholder = () => {
    const t = useT();
    return (
        <Flex align="center" justify="center" style={{ height: "100%" }}>
            <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t('Select a file')}
            />
        </Flex>
    );
};

export default DiffView;
