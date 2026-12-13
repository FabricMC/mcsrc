import { Button, Checkbox, Divider, Flex, Input, Select, Space, Typography } from "antd";
import Header from "./Header";
import FileList from "./FileList";
import type { InputProps, InputRef } from "antd/es/input";
import { useObservable } from "../utils/UseObservable";
import { isSearching } from "../logic/JarFile";
import SearchResults from "./SearchResults";
import ReferenceResults from "./ReferenceResults";
import { formatReferenceQuery, methodReferenceKeys } from "../logic/FindAllReferences";
import { includeMethodHierarchy } from "../logic/Settings";
import { ArrowLeftOutlined, CaretDownOutlined } from "@ant-design/icons";
import { focusSearchEvent } from "../logic/Keybinds";
import { Fragment, useEffect, useRef, type JSX } from "react";
import { searchQuery, referencesQuery, searchType } from "../logic/State";
import { ClassIcon, FieldIcon, MethodIcon } from "./intellij-icons";
import { useT } from '../i18n/I18n';

const SideBar = () => {
    const currentReferenceQuery = useObservable(referencesQuery);
    const showReference = currentReferenceQuery !== "";
    const hierarchyKeys = useObservable(methodReferenceKeys) ?? [];
    const includeHierarchy = useObservable(includeMethodHierarchy.observable);
    const currentSearchType = useObservable(searchType);
    const focusSearch = useObservable(focusSearchEvent);
    const searchRef = useRef<InputRef>(null);
    const t = useT();

    useEffect(() => {
        if (focusSearch) {
            referencesQuery.next("");
            searchRef?.current?.focus();
        }
    }, [focusSearch]);

    useEffect(() => {
        if (focusSearch && !showReference) {
            searchRef?.current?.focus();
        }
    }, [focusSearch, showReference]);

    const onChange: InputProps['onChange'] = (e) => {
        searchQuery.next(e.target.value);
    };

    const makeIconizedLabel = (text: React.ReactNode, Icon: typeof ClassIcon) =>
        <Flex align="center" gap={4}>
            <Icon style={{ fontSize: 20 }} />
            {text}
        </Flex>;

    const searchTypeMenuItems: { value: string, label: JSX.Element; }[] = [
        { value: "classes", label: makeIconizedLabel(t('Classes'), ClassIcon) },
        { value: "methods", label: makeIconizedLabel(t('Methods'), MethodIcon) },
        { value: "fields", label: makeIconizedLabel(t('Fields'), FieldIcon) }
    ];

    const onBackClick = () => {
        referencesQuery.next("");
    };

    return (
        <Flex vertical style={{ height: "100%", padding: "0 4px" }}>
            <Header />
            {currentReferenceQuery ? (
                <>
                    <Button onClick={onBackClick} icon={<ArrowLeftOutlined />} type="text" style={{ alignSelf: "start" }}>
                        {t('Back')}
                    </Button>
                    <Flex vertical style={{ paddingInline: 8 }}>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t('References to')}</Typography.Text>
                        <Typography.Text strong ellipsis={{ tooltip: true }}>
                            {formatReferenceQuery(currentReferenceQuery)}
                        </Typography.Text>
                    </Flex>
                    {hierarchyKeys.length > 1 && <Checkbox
                        checked={includeHierarchy}
                        onChange={event => {
                            includeMethodHierarchy.value = event.target.checked;
                        }}
                        style={{ margin: "8px 8px 0" }}
                    >{t('Include method hierarchy')}</Checkbox>}
                </>
            ) : (
                <Space.Compact block>
                    <Input
                        ref={searchRef}
                        type="search"
                        defaultValue={searchQuery.value}
                        placeholder={t('Search {0}', currentSearchType)}
                        allowClear
                        onChange={onChange}
                    />
                    <Select
                        aria-label={t('Search type')}
                        title={t('Search type: {0}', currentSearchType)}
                        value={currentSearchType}
                        options={searchTypeMenuItems}
                        // use the label and not the suffix to have the icon
                        // be dimmed as well when the popup is open
                        labelRender={({ label }) =>
                            <Space.Compact block>
                                {label}
                                <CaretDownOutlined style={{ marginLeft: 4, color: "var(--ant-color-text)" }} />
                            </Space.Compact>
                        }
                        suffix={<></>}
                        styles={{ content: { marginRight: 0 } }}
                        onChange={value => searchType.next(value)}
                        popupMatchSelectWidth={112}
                        style={{ padding: "4px 7px", backgroundColor: "var(--ant-color-fill-alter)" }}
                    />
                </Space.Compact>
            )}
            <Divider size="small" />
            <div style={{ flexGrow: 1, overflowY: "auto" }}>
                {currentReferenceQuery
                    ? <ReferenceResults key={currentReferenceQuery} query={currentReferenceQuery} />
                    : <FileListOrSearchResults />}
            </div>
        </Flex>
    );
};

const FileListOrSearchResults = () => {
    const showSearchResults = useObservable(isSearching);
    return showSearchResults ? <SearchResults /> : <FileList />;
};

export default SideBar;
