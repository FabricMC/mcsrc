import { Flex, Button, Tooltip } from "antd";
import { SwapOutlined } from "@ant-design/icons";
import { minecraftVersions } from "../../logic/MinecraftApi";
import VersionSelector from "../VersionSelector";
import { diffLeftSelectedMinecraftVersion, selectedMinecraftVersion, swapDiffSelectionSideIfPresent } from "../../logic/State";
import { useObservable } from "../../utils/UseObservable";
import VersionComparisonMenu from "../VersionComparisonMenu";
import { useT } from '../../i18n/I18n';

const DiffVersionSelection = () => {
    const t = useT();
    const versions = useObservable(minecraftVersions) ?? [];

    return (
        <Flex align="center" gap={8}>
            <VersionSelector selectedVersion={diffLeftSelectedMinecraftVersion} minWidth={96} />
            <Tooltip title={t('Swap versions (right-click for common comparisons)')}>
                <VersionComparisonMenu
                    versions={versions}
                    onSelect={({ left, right }) => {
                        diffLeftSelectedMinecraftVersion.next(left);
                        selectedMinecraftVersion.next(right);
                    }}
                >
                    <Button
                        aria-label={t('Swap versions')}
                        icon={<SwapOutlined />}
                        size="small"
                        onClick={() => {
                            const left = diffLeftSelectedMinecraftVersion.getValue();
                            const right = selectedMinecraftVersion.getValue();
                            diffLeftSelectedMinecraftVersion.next(right);
                            selectedMinecraftVersion.next(left);

                            swapDiffSelectionSideIfPresent();
                        }}
                    />
                </VersionComparisonMenu>
            </Tooltip>
            <VersionSelector selectedVersion={selectedMinecraftVersion} minWidth={96} />
        </Flex>
    );
};

export default DiffVersionSelection;
