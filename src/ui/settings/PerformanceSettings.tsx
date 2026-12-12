import { Flex } from "antd";
import { autoJarIndex, preferWasmDecompiler } from "../../logic/Settings";
import { SettingSwitch } from "./SettingsControls";
import { useT } from '../../i18n/I18n';

const PerformanceSettings = () => {
    const t = useT();
    return (
        <Flex vertical gap="middle">
            <SettingSwitch setting={autoJarIndex} title={t('Index classes automatically')} description={t('Scan the JAR for file-tree icons, hierarchy navigation, and Javadoc symbols. When off, searches and reference lookups can still build the index on demand.')} />
            <SettingSwitch setting={preferWasmDecompiler} title={t('Prefer WASM decompiler')} description={t('Use WebAssembly instead of JavaScript when available; this may improve decompilation speed.')} />
        </Flex>
    );
};

export default PerformanceSettings;
