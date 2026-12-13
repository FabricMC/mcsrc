import { Dropdown, List, message, theme } from "antd";
import type { MenuProps } from "antd";
import { searchResults, type SearchResult } from "../logic/JarFile";
import { useObservable } from "../utils/UseObservable";
import { openCodeTab } from "../logic/tabs";
import { outerClassFilePath, toClassFilePath, toClassName, withoutClassExtension } from "../utils/Names";
import { requestTokenJump } from "./CodeExtensions";
import { copyActions, findReferences, viewInheritance, type JavaSymbol } from "../logic/SymbolActions";
import { t, type MessageKey } from "../i18n/I18n";

/** 每个复制动作对应的成功提示字典 key，保持默认英文输出与 e2e 断言一致。 */
const copySuccessMessageKey: Record<string, MessageKey> = {
    copy_aw: "Copied Class Tweaker entry to clipboard.",
    copy_at: "Copied Access Transformer entry to clipboard.",
    copy_mixin: "Copied Mixin target to clipboard.",
    copy_qualified_name: "Copied Qualified Name to clipboard.",
    copy_unpick_target: "Copied Unpick target to clipboard.",
    copy_unpick_scope: "Copied Unpick scope to clipboard."
};

function getSearchResultToken(item: SearchResult): JavaSymbol {
    if (item.type === "classes") {
        return { type: "class", className: toClassName(item.value) };
    }

    const [className, name, descriptor] = item.value.split(":");
    return {
        type: item.type === "methods" ? "method" : "field",
        className: toClassName(className),
        name,
        descriptor
    };
}

function getMenuItems(symbol: JavaSymbol): MenuProps["items"] {
    return [
        { key: findReferences.id, label: t(findReferences.label as MessageKey), onClick: () => findReferences.run(symbol) },
        { key: viewInheritance.id, label: t(viewInheritance.label as MessageKey), onClick: () => viewInheritance.run(symbol.className) },
        { type: "divider" },
        ...copyActions.map(action => ({
            key: action.id,
            label: t(`Copy ${action.label}` as MessageKey),
            disabled: action.types && !action.types.includes(symbol.type),
            onClick: async () => {
                await navigator.clipboard.writeText(action.format(symbol));
                message.success(t(copySuccessMessageKey[action.id] ?? "Copied to clipboard."));
            }
        }))
    ];
}

function getResultClassFilePath(item: SearchResult) {
    if (item.type === "classes") {
        return item.value;
    }

    return outerClassFilePath(toClassFilePath(toClassName(item.value.split(":")[0])));
}

function openSearchResult(item: SearchResult) {
    const classFilePath = getResultClassFilePath(item);

    if (item.type !== "classes") {
        const [owner, name, descriptor] = item.value.split(":");
        const targetType = item.type === "methods" ? "method" : "field";
        const target = targetType === "method" ? `${name}:${descriptor}` : name;
        requestTokenJump(classFilePath, targetType, target, toClassName(owner));
    }

    openCodeTab(classFilePath);
}

function formatSearchResult(item: SearchResult, mutedColor: string) {
    if (item.type === "classes") {
        const path = withoutClassExtension(item.value);
        const nameStart = path.lastIndexOf("/") + 1;

        return <>
            <span style={{ color: mutedColor }}>{path.slice(0, nameStart)}</span>
            {path.slice(path.lastIndexOf("/") + 1)}
        </>;
    }

    const [className, name, descriptor] = item.value.split(":");
    const owner = className.split("/").pop() || className;

    return item.type === "methods"
        ? <>
            <span style={{ color: mutedColor }}>{owner}.</span>
            {name}
            <span style={{ color: mutedColor }}>{descriptor}</span>
        </>
        : <>
            <span style={{ color: mutedColor }}>{owner}.</span>
            {name}
            <span style={{ color: mutedColor }}>: {descriptor}</span>
        </>;
}

const SearchResults = () => {
    const { token } = theme.useToken();
    const results = useObservable(searchResults);

    return (
        <List<SearchResult>
            size="small"
            dataSource={results}
            renderItem={(item) => (
                <Dropdown
                    menu={{ items: getMenuItems(getSearchResultToken(item)) }}
                    trigger={["contextMenu"]}
                >
                    <List.Item
                        onClick={() => openSearchResult(item)}
                        style={{
                            cursor: "pointer",
                            padding: "2px 8px",
                            fontSize: "12px",
                            transition: "background-color 0.2s"
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.1)'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                        {formatSearchResult(item, token.colorTextTertiary)}
                    </List.Item>
                </Dropdown>
            )}
        />
    );
};

export default SearchResults;
