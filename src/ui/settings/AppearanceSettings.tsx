import { DesktopOutlined, MoonOutlined, SunOutlined } from "@ant-design/icons";
import { Flex, Segmented } from "antd";
import { compactPackages, enableTabs, tabPersistance, theme, type ThemeMode } from "../../logic/Settings";
import { useObservable } from "../../utils/UseObservable";
import { locale as appLocale, useT, type Locale } from "../../i18n/I18n";
import { SettingSwitch } from "./SettingsControls";

const AppearanceSettings = () => {
    const tabsEnabled = useObservable(enableTabs.observable);
    const t = useT();

    return (
        <Flex vertical gap="large">
            <ThemeOption />
            <LanguageOption />
            <Flex vertical gap="middle">
                <SettingSwitch setting={enableTabs} title={t('Open files in tabs')} description={t('Keep each class you open in its own tab so you can switch between files.')} />
                <SettingSwitch setting={tabPersistance} title={t('Restore open tabs')} description={t('Reopen the same files and return to your active tab when you reload the page.')} disabled={!tabsEnabled} />
                <SettingSwitch setting={compactPackages} title={t('Compact packages')} description={t('Show single-child package chains on one row, such as net/minecraft/client.')} />
            </Flex>
        </Flex>
    );
};

const ThemeOption = () => {
    const value = useObservable(theme.observable);
    const t = useT();

    return (
        <Flex vertical gap="small">
            <span id="settings-theme-label">{t('Theme')}</span>
            <Segmented<ThemeMode>
                aria-labelledby="settings-theme-label"
                block
                value={value}
                onChange={value => theme.value = value}
                options={[
                    { value: 'light', label: t('Light'), icon: <SunOutlined aria-hidden="true" /> },
                    { value: 'system', label: t('System'), icon: <DesktopOutlined aria-hidden="true" /> },
                    { value: 'dark', label: t('Dark'), icon: <MoonOutlined aria-hidden="true" /> },
                ]}
            />
        </Flex>
    );
};

const LanguageOption = () => {
    const value = useObservable(appLocale.observable);
    const t = useT();

    return (
        <Flex vertical gap="small">
            <span id="settings-locale-label">{t('Language')}</span>
            <Segmented<Locale>
                aria-labelledby="settings-locale-label"
                block
                value={value}
                onChange={value => appLocale.value = value}
                options={[
                    { value: 'en', label: 'English' },
                    { value: 'zh-CN', label: '简体中文' },
                ]}
            />
        </Flex>
    );
};

export default AppearanceSettings;
