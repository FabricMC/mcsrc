import { BehaviorSubject, map, type Observable } from "rxjs";
import { activeJavadocFile } from "./JavadocState";
import { bytecode } from "../logic/Settings";
import type { Token } from "../logic/Tokens";
import {
    getStoredJavadoc,
    JavadocElementKind,
    setStoredJavadoc,
    writeJavadocSource,
    type JavadocSource,
    type JavadocTarget,
} from "./JavadocStorage";
import { t } from "../i18n/I18n";

export { activeJavadocFile } from "./JavadocState";

export type JavadocString = string;

export const activeJavadocToken = new BehaviorSubject<Token | null>(null);
export const javadocRevision = new BehaviorSubject(0);

export function activateJavadocFile(file: JavadocSource) {
    activeJavadocToken.next(null);
    bytecode.value = false;
    activeJavadocFile.next(file);
    publishJavadocChange();
}

export function deactivateJavadocFile() {
    activeJavadocToken.next(null);
    activeJavadocFile.next(null);
    publishJavadocChange();
}

export async function saveTokenJavadoc(token: Token, javadoc: JavadocString | undefined, file = activeJavadocFile.value) {
    if (!file) throw new Error(t("No Javadoc mapping file selected"));
    if (file !== activeJavadocFile.value) throw new Error(t("The Javadoc mapping source has changed"));

    const target = getJavadocTarget(token);
    if (!target) throw new Error(t("This token cannot have Javadoc"));

    const previous = getStoredJavadoc(target);
    const next = javadoc?.replace(/\r\n?/g, "\n") || null;
    if (previous === next) return;

    setStoredJavadoc(target, next);

    try {
        await writeJavadocSource(file, target.owner);
    } catch (error) {
        setStoredJavadoc(target, previous);
        throw error;
    }

    publishJavadocChange();
}

export function observeJavadocForToken(token: Token): Observable<JavadocString | null> {
    return javadocRevision.pipe(map(() => getJavadocForToken(token)));
}

export function getJavadocForToken(token: Token): JavadocString | null {
    const target = getJavadocTarget(token);
    return target ? getStoredJavadoc(target) : null;
}

function getJavadocTarget(token: Token): JavadocTarget | null {
    switch (token.type) {
        case "class":
            return {
                kind: JavadocElementKind.Class,
                owner: token.className,
                name: "",
                descriptor: "",
            };
        case "field":
            return {
                kind: JavadocElementKind.Field,
                owner: token.className,
                name: token.name,
                descriptor: token.descriptor,
            };
        case "method":
            return {
                kind: JavadocElementKind.Method,
                owner: token.className,
                name: token.name,
                descriptor: token.descriptor,
            };
        default:
            return null;
    }
}

export function publishJavadocChange() {
    javadocRevision.next(javadocRevision.value + 1);
}
