import { Alert, Button, Checkbox, Flex, Spin } from "antd";
import { CloseOutlined, SwapOutlined } from "@ant-design/icons";
import { useObservable } from "../../utils/UseObservable";
import {
    launcherLeft, launcherLeftVersion, launcherRight, launcherRightVersion, launcherSelection,
    launcherVersionList, launcherVersions, updateLauncherSelection,
} from "../../logic/LauncherMeta";
import VersionSelector from "../VersionSelector";
import VersionComparisonMenu from "../VersionComparisonMenu";
import JsonView from "./JsonView";
import VersionSummary from "./VersionSummary";
import { useT } from '../../i18n/I18n';

export default function VersionMetadata() {
    const t = useT();
    const selection = useObservable(launcherSelection);
    const versions = useObservable(launcherVersions);
    const leftVersion = useObservable(launcherLeftVersion);
    const rightVersion = useObservable(launcherRightVersion);
    const left = useObservable(launcherLeft);
    const right = useObservable(launcherRight);
    const error = [versions, left, right].find(state => state?.status === "error");
    const comparing = Boolean(rightVersion);

    let content;
    if (error?.status === "error") {
        content = <Alert type="error" title={error.error} />;
    } else if (left?.status !== "ready" || !left.data || right?.status !== "ready") {
        content = <Spin />;
    } else if (selection.view === "json") {
        content = <JsonView left={left.data} right={right.data ?? undefined} />;
    } else {
        content = (
            <VersionSummary
                left={left.data}
                right={right.data ?? undefined}
                rightVersion={rightVersion}
                comparing={comparing}
                changesOnly={selection.changesOnly}
            />
        );
    }

    function swapVersions() {
        let currentLeft = leftVersion;
        if (currentLeft == null && versions?.status === "ready") {
            currentLeft = versions.data[0]?.id ?? null;
        }
        launcherLeftVersion.next(rightVersion);
        launcherRightVersion.next(currentLeft ?? null);
    }

    return (
        <>
            <Flex gap="small" align="center" wrap flex="none">
                <VersionSelector
                    selectedVersion={launcherLeftVersion}
                    versions={launcherVersionList}
                    ariaLabel={t('Launcher version')}
                    minWidth={200}
                />
                <VersionComparisonMenu
                    versions={versions?.status === "ready" ? versions.data : []}
                    onSelect={({ left, right }) => {
                        launcherLeftVersion.next(left);
                        launcherRightVersion.next(right);
                    }}
                >
                    <span style={{ display: "inline-flex" }} title={t('Right-click for common comparisons')}>
                        <Button
                            aria-label={t('Swap launcher versions')}
                            icon={<SwapOutlined />}
                            disabled={!comparing}
                            style={!comparing ? { pointerEvents: "none" } : undefined}
                            onClick={swapVersions}
                        />
                    </span>
                </VersionComparisonMenu>
                <VersionSelector
                    selectedVersion={launcherRightVersion}
                    versions={launcherVersionList}
                    ariaLabel={t('Compare launcher version')}
                    placeholder={t('Compare with…')}
                    minWidth={200}
                />
                {comparing && (
                    <Button
                        aria-label={t('Clear launcher comparison')}
                        icon={<CloseOutlined />}
                        onClick={() => launcherRightVersion.next(null)}
                    />
                )}
                {comparing && selection.view === "summary" && (
                    <Checkbox
                        checked={selection.changesOnly}
                        onChange={event => updateLauncherSelection({ changesOnly: event.target.checked })}
                    >
                        {t('Changes only')}
                    </Checkbox>
                )}
            </Flex>
            {content}
        </>
    );
}
