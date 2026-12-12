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

type MessageApi = { error: (msg: string) => void; success: (msg: string) => void };
const symbolType = "mcsrcSymbolType";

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
            label: `Copy ${action.label}`,
            contextMenuGroupId: "9_cutcopypaste",
            precondition: action.types?.map(type => `${symbolType} == ${type}`).join(" || ") ?? symbolType,
            async run() {
                const symbol = getSymbol();
                if (!symbol) return;
                await navigator.clipboard.writeText(action.format(symbol));
                messageApi.success(`Copied ${action.label} to clipboard.`);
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
        label: 'Copy Permalink',
        contextMenuGroupId: '9_cutcopypaste',
        async run(editor) {
            const position = editor.getPosition();
            if (!position) {
                messageApi.error("Failed to get cursor position.");
                return;
            }

            if (!await firstValueFrom(supportsPermalinking)) {
                messageApi.error("Permalinks are not supported in this environment.");
                return;
            }

            const urlWithoutHash = window.location.origin + window.location.pathname + window.location.search;

            const prefix = side === "right" ? "#R" : "#L";
            await navigator.clipboard.writeText(urlWithoutHash + prefix + position.lineNumber);

            messageApi.success("Copied Permalink to clipboard.");
        }
    };
}

function createCopySymbolPermalinkAction(
    getSymbol: () => JavaSymbol | undefined,
    messageApi: MessageApi,
    type: 'method' | 'field'
): editor.IActionDescriptor {
    const memberName = type === 'method' ? 'Method' : 'Field';
    return {
        id: `copy_${type}_permalink`,
        label: `Copy Link to ${memberName}`,
        contextMenuGroupId: '9_cutcopypaste',
        precondition: `${symbolType} == ${type}`,
        async run() {
            if (!await firstValueFrom(supportsPermalinking)) {
                messageApi.error("Permalinks are not supported in this environment.");
                return;
            }

            const token = getSymbol();
            if (!token || token.type !== type) {
                messageApi.error(`Place the cursor on a ${type}.`);
                return;
            }

            const version = selectedMinecraftVersion.value;
            if (!version) {
                messageApi.error("Select a Minecraft version before copying a symbol link.");
                return;
            }

            const symbol = token.type === 'method'
                ? { type: 'method' as const, name: token.name, parameterTypes: parseMethodDescriptor(token.descriptor).parameterTypes }
                : { type: 'field' as const, name: token.name };
            const link = window.location.origin + symbolPermalink(version, token.className, symbol);
            await navigator.clipboard.writeText(link);
            messageApi.success(`Copied Link to ${memberName} to clipboard.`);
        }
    };
}
