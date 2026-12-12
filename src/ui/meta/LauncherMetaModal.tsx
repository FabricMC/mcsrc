import { Flex, Modal, Segmented, Tabs } from "antd";
import { useObservable } from "../../utils/UseObservable";
import { launcherMetaOpen, launcherSelection, updateLauncherSelection } from "../../logic/LauncherMeta";
import VersionMetadata from "./VersionMetadata";
import RuntimeMetadata from "./RuntimeMetadata";
import { useT } from '../../i18n/I18n';

export default function LauncherMetaModal() {
    const t = useT();
    const open = useObservable(launcherMetaOpen);
    const selection = useObservable(launcherSelection);
    return (
        <Modal
            title={t('Minecraft launcher metadata')}
            open={open}
            footer={null}
            width="94vw"
            style={{ top: "3vh", paddingBottom: 0 }}
            destroyOnHidden
            onCancel={() => launcherMetaOpen.next(false)}
        >
            {open && (
                <Flex vertical gap="small" style={{ height: "80vh", minHeight: 0 }}>
                    <Flex justify="space-between" align="center" gap="small" flex="none" wrap>
                        <Tabs
                            activeKey={selection.tab}
                            onChange={tab => updateLauncherSelection({ tab: tab as "versions" | "java" })}
                            items={[{ key: "versions", label: t('Minecraft versions') }, { key: "java", label: t('Java runtimes') }]}
                        />
                        <Flex gap={8}>
                            <Segmented
                                options={[{ value: "summary", label: t('Summary') }, { value: "json", label: t('Raw JSON') }]}
                                value={selection.view}
                                onChange={view => updateLauncherSelection({ view: view as "summary" | "json" })}
                            />
                        </Flex>
                    </Flex>
                    {selection.tab === "versions" ? <VersionMetadata /> : <RuntimeMetadata />}
                </Flex>
            )}
        </Modal>
    );
}
