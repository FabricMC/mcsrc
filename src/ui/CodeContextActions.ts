import type { editor } from "monaco-editor";
import { findTokenAtPosition } from "./CodeUtils";
import type { DecompileResult } from "../workers/decompile/types";
import type { ClassFilePath } from "../utils/Names";
import { copyActions, findReferences, viewInheritance, type JavaSymbol } from "../logic/SymbolActions";
import { supportsPermalinking } from "../logic/Settings";
import { firstValueFrom } from "rxjs";
import { mobileDrawerOpen, selectedMinecraftVersion } from "../logic/State";
import { symbolPermalink } from "../logic/Permalink";
import { parseMethodDescriptor } from "../utils/JavaDescriptors";
import { t, type MessageKey } from "../i18n/I18n";

type MessageApi = { error: (msg: string) => void; success: (msg: string) => void };
const symbolType = "mcsrcSymbolType";

/** 每个复制动作对应的成功提示字典 key，保持默认英文输出与 e2e 断言一致。 */
const copySuccessMessageKey: Record<string, MessageKey> = {
    copy_aw: "Copied Class Tweaker entry to clipboard.",
    copy_at: "Copied Access Transformer entry to clipboard.",
    copy_mixin: "Copied Mixin target to clipboard.",
    copy_qualified_name: "Copied Qualified Name to clipboard.",
    copy_unpick_target: "Copied Unpick target to clipboard.",
    copy_unpick_scope: "Copied Unpick scope to clipboard."
};

export function installCodeActions(
    codeEditor: editor.IStandaloneCodeEditor,
    result: DecompileResult | undefined,
    classes: ReadonlySet<ClassFilePath> | undefined,
    messageApi: MessageApi
) {
    const context = codeEditor.createContextKey<string>(symbolType, "");
    const getToken = () => classes && findTokenAtPosition(codeEditor, result, codeEditor.getPosition(), classes);

    function getSymbol(): JavaSymbol | undefined {
        const token = getToken();
        if (token?.type === "class") return { type: "class", className: token.className };
        if (token?.type === "method" || token?.type === "field") return token;
    }

    function updateContext() {
        context.set(getSymbol()?.type ?? "");
    }

    updateContext();
    const cursor = codeEditor.onDidChangeCursorPosition(updateContext);
    const actions: editor.IActionDescriptor[] = [
        createCopyPermalinkAction(messageApi),
        createCopySymbolPermalinkAction(getSymbol, messageApi, "method"),
        createCopySymbolPermalinkAction(getSymbol, messageApi, "field"),
        ...copyActions.map(action => ({
            id: action.id,
            label: t(`Copy ${action.label}` as MessageKey),
            contextMenuGroupId: "9_cutcopypaste",
            precondition: action.types?.map(type => `${symbolType} == ${type}`).join(" || ") ?? symbolType,
            async run() {
                const symbol = getSymbol();
                if (!symbol) return;
                await navigator.clipboard.writeText(action.format(symbol));
                messageApi.success(t(copySuccessMessageKey[action.id] ?? "Copied to clipboard."));
            }
        })),
        {
            ...findReferences,
            contextMenuGroupId: "navigation",
            contextMenuOrder: 1,
            precondition: symbolType,
            run() {
                const symbol = getSymbol();
                if (!symbol) return;
                mobileDrawerOpen.next(true);
                findReferences.run(symbol);
            }
        },
        {
            ...viewInheritance,
            contextMenuGroupId: "navigation",
            contextMenuOrder: 2,
            run() {
                const token = getToken();
                const className = token?.type === "class" && token.declaration
                    ? token.className
                    : result?.className;
                if (className) viewInheritance.run(className);
            }
        }
    ];

    const registrations = actions.map(action => codeEditor.addAction(action));
    return () => {
        cursor.dispose();
        context.reset();
        for (const registration of registrations) {
            registration.dispose();
        }
    };
}

export function createCopyPermalinkAction(messageApi: MessageApi, side: "left" | "right" = "left"): editor.IActionDescriptor {
    return {
        id: 'copy_permalink',
        label: t('Copy Permalink'),
        contextMenuGroupId: '9_cutcopypaste',
        async run(editor) {
            const position = editor.getPosition();
            if (!position) {
                messageApi.error(t("Failed to get cursor position."));
                return;
            }

            if (!await firstValueFrom(supportsPermalinking)) {
                messageApi.error(t("Permalinks are not supported in this environment."));
                return;
            }

            const urlWithoutHash = window.location.origin + window.location.pathname + window.location.search;

            const prefix = side === "right" ? "#R" : "#L";
            await navigator.clipboard.writeText(urlWithoutHash + prefix + position.lineNumber);

            messageApi.success(t("Copied Permalink to clipboard."));
        }
    };
}

function createCopySymbolPermalinkAction(
    getSymbol: () => JavaSymbol | undefined,
    messageApi: MessageApi,
    type: 'method' | 'field'
): editor.IActionDescriptor {
    const memberName = type === 'method' ? t('Method') : t('Field');
    return {
        id: `copy_${type}_permalink`,
        label: t("Copy Link to {0}", memberName),
        contextMenuGroupId: '9_cutcopypaste',
        precondition: `${symbolType} == ${type}`,
        async run() {
            if (!await firstValueFrom(supportsPermalinking)) {
                messageApi.error(t("Permalinks are not supported in this environment."));
                return;
            }

            const token = getSymbol();
            if (!token || token.type !== type) {
                messageApi.error(t("Place the cursor on a {0}.", type));
                return;
            }

            const version = selectedMinecraftVersion.value;
            if (!version) {
                messageApi.error(t("Select a Minecraft version before copying a symbol link."));
                return;
            }

            const symbol = token.type === 'method'
                ? { type: 'method' as const, name: token.name, parameterTypes: parseMethodDescriptor(token.descriptor).parameterTypes }
                : { type: 'field' as const, name: token.name };
            const link = window.location.origin + symbolPermalink(version, token.className, symbol);
            await navigator.clipboard.writeText(link);
            messageApi.success(t("Copied Link to {0} to clipboard.", memberName));
        }
    };
}
