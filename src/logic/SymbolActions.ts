import { referencesQuery } from "./State";
import { openInheritanceViewTab } from "./tabs";
import { dollarToDottedClassName, dottedClassNameFromClassName, type ClassName } from "../utils/Names";

export type JavaSymbol =
    | { type: "class"; className: ClassName }
    | { type: "field" | "method"; className: ClassName; name: string; descriptor: string };

export const findReferences = {
    id: "find_all_references",
    label: "Find All References",
    run(symbol: JavaSymbol) {
        referencesQuery.next(symbol.type === "class" ? symbol.className : `${symbol.className}:${symbol.name}:${symbol.descriptor}`);
    }
};

export const viewInheritance = {
    id: "view_inheritance",
    label: "View Inheritance Hierarchy",
    run(className: ClassName) {
        openInheritanceViewTab(`hierarchy::${className}`);
    }
};

interface CopyAction {
    id: string;
    label: string;
    types?: JavaSymbol["type"][];
    format: (symbol: JavaSymbol) => string;
}

export const copyActions: CopyAction[] = [
    {
        id: "copy_aw",
        label: "Class Tweaker / Access Widener",
        format(symbol) {
            if (symbol.type === "class") return `accessible class ${symbol.className}`;
            return `accessible ${symbol.type} ${symbol.className} ${symbol.name} ${symbol.descriptor}`;
        }
    },
    {
        id: "copy_at",
        label: "Access Transformer",
        format(symbol) {
            const owner = dottedClassNameFromClassName(symbol.className);
            if (symbol.type === "class") return `public ${owner}`;
            if (symbol.type === "field") return `public ${owner} ${symbol.name}`;
            return `public ${owner} ${symbol.name}${symbol.descriptor}`;
        }
    },
    {
        id: "copy_mixin",
        label: "Mixin Target",
        format(symbol) {
            if (symbol.type === "class") return symbol.className;
            const separator = symbol.type === "field" ? ":" : "";
            return `L${symbol.className};${symbol.name}${separator}${symbol.descriptor}`;
        }
    },
    {
        id: "copy_qualified_name",
        label: "Qualified Name",
        format(symbol) {
            const owner = dollarToDottedClassName(dottedClassNameFromClassName(symbol.className));
            return symbol.type === "class" ? owner : `${owner}.${symbol.name}`;
        }
    },
    {
        id: "copy_unpick_target",
        label: "Unpick Target",
        format(symbol) {
            const owner = dottedClassNameFromClassName(symbol.className);
            if (symbol.type === "class") return `target_annotation ${owner}`;
            return `target_${symbol.type} ${owner} ${symbol.name} ${symbol.descriptor}`;
        }
    },
    {
        id: "copy_unpick_scope",
        label: "Unpick Scope",
        types: ["class", "method"],
        format(symbol) {
            const owner = dottedClassNameFromClassName(symbol.className);
            if (symbol.type === "class") return `@scope class ${owner}`;
            return `@scope method ${owner} ${symbol.name} ${symbol.descriptor}`;
        }
    }
];
