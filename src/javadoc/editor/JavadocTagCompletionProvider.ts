import { languages, type editor, type Position } from 'monaco-editor';
import type { ClassName } from '../../utils/Names';
import type { JavadocDeclaration } from './JavadocDeclaration';
import { getMarkdownContext } from './JavadocReference';
import { readJavadocBlockTags, type JavadocBlockTag } from './JavadocBlockTags';
import { escapeSnippet, getCompletionRange, type CompletionRange } from './JavadocCompletionUtils';
import { classFilterText, completionName, displayName, isSuggestibleClass, sourceName } from './JavadocSymbols';
import { t } from '../../i18n/I18n';

interface TagContext {
    kind: 'tag' | 'parameter' | 'exception';
    prefix: string;
    range: CompletionRange;
    hasDescription: boolean;
}

interface DocumentedTags {
    tags: Set<string>;
    parameters: Set<string>;
    exceptions: Set<string>;
}

interface TagSuggestion {
    label: string;
    insertText: string;
    detail: string;
}

interface TagDefinition {
    name: string;
    content: string;
    detail: string;
    repeatable?: boolean;
}

const commonTags: TagDefinition[] = [
    { name: 'since', content: ' ${1:version}', detail: t('Specify when this API was introduced') },
    { name: 'deprecated', content: ' ${1:reason and replacement}', detail: t('Explain deprecation and suggest a replacement') },
    { name: 'see', content: ' ${1:Type#member}', detail: t('Reference a related API'), repeatable: true },
    { name: 'apiNote', content: '\n${1:description}', detail: t('Add API usage guidance') },
    { name: 'hidden', content: '', detail: t('Exclude this declaration from generated documentation') },
];

const methodTags: TagDefinition[] = [
    { name: 'throws', content: ' ${1:Exception} ${2:description}', detail: t('Document when an exception is thrown'), repeatable: true },
    { name: 'implSpec', content: '\n${1:description}', detail: t('Describe implementation requirements') },
    { name: 'implNote', content: '\n${1:description}', detail: t('Describe this implementation') },
];

const classTags: TagDefinition[] = [
    { name: 'author', content: ' ${1:name}', detail: t('Credit an author'), repeatable: true },
    { name: 'version', content: ' ${1:version}', detail: t('Specify the API version') },
];

function getTagContext(model: editor.ITextModel, position: Position): TagContext | null {
    const line = model.getLineContent(position.lineNumber);
    const cursor = position.column - 1;
    const beforeCursor = line.slice(0, cursor);
    const parameterMatch = /^ {0,3}@param[ \t]+([<\p{ID_Continue}$>]*)$/u.exec(beforeCursor);
    const exceptionMatch = /^ {0,3}@(throws|exception)[ \t]+([\p{ID_Continue}$.]*)$/u.exec(beforeCursor);
    const tagMatch = /^ {0,3}@(\w*)$/.exec(beforeCursor);
    let kind: TagContext['kind'];
    let prefix: string;
    if (parameterMatch) {
        kind = 'parameter';
        prefix = parameterMatch[1];
    } else if (exceptionMatch) {
        kind = 'exception';
        prefix = exceptionMatch[2];
    } else if (tagMatch) {
        kind = 'tag';
        prefix = `@${tagMatch[1]}`;
    } else {
        return null;
    }
    if (getMarkdownContext(model.getValue(), position).inCode) {
        return null;
    }
    const startColumn = position.column - prefix.length;
    const suffixPattern = kind === 'exception' ? /^[\p{ID_Continue}$.]*/u : /^[\p{ID_Continue}$<>]*/u;
    const suffix = suffixPattern.exec(line.slice(cursor))![0];
    const endColumn = position.column + suffix.length;
    return {
        kind,
        prefix,
        range: getCompletionRange(position, startColumn, endColumn),
        hasDescription: line.slice(endColumn - 1).trim().length > 0,
    };
}

function collectDocumentedTags(tags: JavadocBlockTag[], currentLine: number): DocumentedTags {
    const documented: DocumentedTags = { tags: new Set(), parameters: new Set(), exceptions: new Set() };
    for (const tag of tags) {
        if (tag.line === currentLine) continue;

        documented.tags.add(tag.name);
        if (tag.name === 'param' && tag.parameter) {
            documented.parameters.add(tag.parameter);
        }
        if (tag.name === 'throws' || tag.name === 'exception') {
            const exception = /^\S+/.exec(tag.description)?.[0];
            if (exception) documented.exceptions.add(exception);
        }
    }
    return documented;
}

function isExceptionDocumented(exception: string, documented: Set<string>): boolean {
    for (const name of documented) {
        if (name === exception || name === exception.split('.').at(-1) || exception === name.split('.').at(-1)) {
            return true;
        }
    }
    return false;
}

function createNamedTagSuggestions(tag: 'param' | 'throws', names: string[], context: TagContext): TagSuggestion[] {
    if (context.kind === 'tag' && context.hasDescription) {
        if (tag === 'throws' || names.length === 0) return [];

        return [{ label: '@param', insertText: '@param$0', detail: t('Document a parameter') }];
    }
    return names.map(name => {
        if (tag === 'throws' && name.startsWith('java.lang.')) {
            name = name.slice('java.lang.'.length);
        }
        const label = context.kind === 'tag' ? `@${tag} ${name}` : name;
        const description = context.hasDescription ? '' : ' ${1:description}';
        let detail = t('Document a parameter');
        if (tag === 'throws') {
            detail = t('Document a declared exception');
        } else if (name.startsWith('<')) {
            detail = t('Document a type parameter');
        }
        return { label, insertText: `${escapeSnippet(label)}${description}$0`, detail };
    });
}

function createTagSuggestions(declaration: JavadocDeclaration, documented: DocumentedTags, context: TagContext): TagSuggestion[] {
    const definitions: TagDefinition[] = [];
    if (declaration.returnsValue) {
        definitions.push({ name: 'return', content: ' ${1:description}', detail: t('Describe the returned value') });
    }
    if (declaration.type === 'method') {
        definitions.push(...methodTags);
    }
    definitions.push(...commonTags);
    if (declaration.type === 'class') {
        definitions.push(...classTags);
    }
    const suggestions: TagSuggestion[] = [];
    for (const definition of definitions) {
        if (!definition.repeatable && documented.tags.has(definition.name)) {
            continue;
        }
        const content = context.hasDescription ? '' : definition.content;
        suggestions.push({
            label: `@${definition.name}`,
            insertText: `@${definition.name}${content}$0`,
            detail: definition.detail,
        });
    }
    return suggestions;
}

export class JavadocTagCompletionProvider implements languages.CompletionItemProvider {
    readonly triggerCharacters = ['@', ' ', '<', '.'];
    private readonly declaration: JavadocDeclaration;
    private readonly model: editor.ITextModel;
    private readonly jarClasses?: ReadonlySet<ClassName>;

    constructor(declaration: JavadocDeclaration, model: editor.ITextModel, jarClasses?: ReadonlySet<ClassName>) {
        this.declaration = declaration;
        this.model = model;
        this.jarClasses = jarClasses;
    }

    provideCompletionItems(model: editor.ITextModel, position: Position): languages.CompletionList {
        if (model !== this.model) {
            return { suggestions: [] };
        }
        const context = getTagContext(model, position);
        if (!context) {
            return { suggestions: [] };
        }
        const tags = readJavadocBlockTags(model.getValue());
        const currentTag = tags.find(tag => tag.line === position.lineNumber);
        const continuation = currentTag?.description.split('\n').slice(1) ?? [];
        if (continuation.some(line => line.trim().length > 0)) {
            context.hasDescription = true;
        }
        const documented = collectDocumentedTags(tags, position.lineNumber);
        const missingParameters = [...this.declaration.typeParameters, ...this.declaration.parameters]
            .filter(parameter => !documented.parameters.has(parameter));
        const missingExceptions = this.declaration.exceptions.filter(exception => !isExceptionDocumented(exception, documented.exceptions));
        const suggestions: TagSuggestion[] = [];
        if (context.kind !== 'exception') {
            suggestions.push(...createNamedTagSuggestions('param', missingParameters, context));
        }
        if (context.kind !== 'parameter') {
            suggestions.push(...createNamedTagSuggestions('throws', missingExceptions, context));
        }
        if (context.kind === 'tag') {
            suggestions.push(...createTagSuggestions(this.declaration, documented, context));
        }
        const completions: languages.CompletionItem[] = suggestions.map((suggestion, index) => ({
                ...suggestion,
                filterText: suggestion.label,
                insertTextRules: languages.CompletionItemInsertTextRule.InsertAsSnippet,
                kind: languages.CompletionItemKind.Snippet,
                range: context.range,
                sortText: String(index).padStart(2, '0'),
        }));
        if (context.kind === 'exception' && this.jarClasses) {
            for (const className of this.jarClasses) {
                if (!isSuggestibleClass(className)) continue;

                const qualifiedName = sourceName(className);
                const description = context.hasDescription ? '' : ' ${1:description}';
                completions.push({
                    label: { label: displayName(className), description: qualifiedName },
                    kind: languages.CompletionItemKind.Class,
                    detail: qualifiedName,
                    insertText: `${escapeSnippet(completionName(className))}${description}$0`,
                    insertTextRules: languages.CompletionItemInsertTextRule.InsertAsSnippet,
                    filterText: classFilterText(className, context.prefix),
                    range: context.range,
                    sortText: `99:${displayName(className)}:${className}`,
                });
            }
        }
        return { suggestions: completions };
    }
}
