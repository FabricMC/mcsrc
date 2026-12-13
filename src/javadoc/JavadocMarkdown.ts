import DOMPurify from 'dompurify';
import { Lexer, Marked } from 'marked';
import type { Token } from '../logic/Tokens';
import { readJavadocBlockTags, type JavadocBlockTag } from './editor/JavadocBlockTags';
import { displayName, shortType, type JavadocSymbols } from './editor/JavadocSymbols';
import { t } from '../i18n/I18n';

const tagLabels: Record<string, string> = {
    apiNote: t('API Note:'),
    implSpec: t('Implementation Requirements:'),
    implNote: t('Implementation Note:'),
    typeParam: t('Type Parameters:'),
    param: t('Parameters:'),
    return: t('Returns:'),
    throws: t('Throws:'),
    since: t('Since:'),
    version: t('Version:'),
    author: t('Author:'),
    hidden: t('Hidden:'),
    see: t('See Also:'),
};

function escapeHtml(text: string): string {
    return text.replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);
}

function readLeadingReturn(body: string): { description: string; end: number } | undefined {
    const start = /^(?:[ \t]*\n)* {0,3}\{@return(?=\s|})/.exec(body);
    if (!start) return undefined;

    const descriptionStart = start[0].length;
    let depth = 1;
    for (let index = descriptionStart; index < body.length; index++) {
        const character = body[index];
        if (character === '`' || character === '\\') {
            const rules = Lexer.rules.inline.normal;
            const rule = character === '`' ? rules.code : rules.escape;
            const literal = rule.exec(body.slice(index));
            if (literal) {
                index += literal[0].length - 1;
                continue;
            }
        }
        if (character === '{') {
            depth++;
        } else if (character === '}') {
            depth--;
            if (depth === 0) {
                return { description: body.slice(descriptionStart, index).trim(), end: index + 1 };
            }
        }
    }
    return undefined;
}

/** Renders Markdown and Java references using the same symbols and block tags as completion. */
export function renderJavadocMarkdown(markdown: string, symbols: JavadocSymbols, { kind = 'class' }: { kind?: Token['type'] } = {}): { html: string; links: Map<string, Token> } {
    const links = new Map<string, Token>();
    const definitions = new Marked().lexer(markdown).links;
    const resolveReference = (reference: string) => {
        const target = symbols.resolveReference(reference);
        const [owner, member] = reference.split('#');
        if (!target) {
            // Runtime libraries may be absent from the index and have no source to navigate to.
            const qualifiedClass = /^(?:[\p{ID_Continue}$]+\.)+\p{Lu}[\p{ID_Continue}$.]*$/u;
            if (!qualifiedClass.test(owner) || symbols.resolveClass(owner)) return undefined;
            if (member && !/^[\p{ID_Continue}$]+(?:\([\p{ID_Continue}$.,[\]\s]*\))?$/u.test(member)) return undefined;

            const label = shortType(reference).replace('#', '.');
            return { label, href: undefined };
        }

        const href = `#javadoc-${links.size}`;
        links.set(href, target);
        if (target.type === 'class') {
            return { href, label: displayName(target.className) };
        }
        const constructor = target.type === 'method' && target.name === '<init>';
        const prefix = constructor || target.className === symbols.owner ? '' : displayName(target.className) + '.';
        return { href, label: prefix + shortType(member) };
    };
    const parser = new Marked({
        async: false,
        renderer: {
            link(token) {
                if ('unlinked' in token && token.unlinked) {
                    return this.parser.parseInline(token.tokens);
                }
                return false;
            },
            heading({ depth, tokens }) {
                const level = Math.min(6, depth + (kind === 'class' ? 1 : 3));
                return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`;
            },
            checkbox({ checked }) {
                return checked ? '[x]' : '[ ]';
            },
        },
        hooks: {
            provideLexer(block) {
                return (source, options) => {
                    const lexer = new Lexer(options);
                    // Block tag descriptions share the document's Markdown link definitions.
                    lexer.tokens.links = { ...definitions };
                    return block ? lexer.lex(source) : lexer.inlineTokens(source);
                };
            },
        },
        tokenizer: {
            // JavaDoc supports CommonMark plus tables, rather than all GFM extensions.
            del() {
                return undefined;
            },
            url() {
                return undefined;
            },
            reflink(source, definitions) {
                const match = /^\[((?:\\.|[^\]\\])+)\](?:\[((?:\\.|[^\]\\])*)\])?/.exec(source);
                if (!match) return false;

                const reference = match[2] || match[1];
                const definition = reference.replace(/\s+/g, ' ').toLowerCase();
                if (Object.hasOwn(definitions, definition)) return false;

                const resolved = resolveReference(reference.replace(/\\([[\]])/g, '$1'));
                if (!resolved) return false;

                const { href } = resolved;
                const explicitLabel = match[1].replace(/\\([[\]])/g, '$1');
                const sameLabel = match[1] === reference;
                const label = sameLabel ? resolved.label : explicitLabel;
                const tokens = sameLabel ? [{ type: 'codespan', raw: label, text: label }] : this.lexer.inlineTokens(label);
                return { type: 'link', raw: match[0], href: href ?? '', unlinked: !href, title: null, text: label, tokens };
            },
        },
    });
    const referenceLink = (reference: string, label?: string) => {
        const resolved = resolveReference(reference);
        const href = resolved?.href;
        const content = label ? parser.parseInline(label, { async: false }) : `<code>${escapeHtml(resolved?.label ?? reference)}</code>`;
        if (!resolved && label) return `<code>${escapeHtml(reference)}</code> ${content}`;

        return href ? `<a href="${href}">${content}</a>` : content;
    };
    const tags = readJavadocBlockTags(markdown);
    const body = tags.length ? markdown.split('\n').slice(0, tags[0].line - 1).join('\n') : markdown;
    const inlineReturn = kind === 'method' ? readLeadingReturn(body) : undefined;
    const description = inlineReturn ? t('Returns {0}.', inlineReturn.description) + body.slice(inlineReturn.end) : body;
    const renderTag = (tag: JavadocBlockTag) => {
        let description = tag.description.trimEnd();
        let subject = '';
        if (tag.parameter) {
            const parameter = tag.parameter.replace(/^<(.+)>$/, '$1');
            subject = `<code>${escapeHtml(parameter)}</code> - `;
        } else if (tag.name === 'throws' || tag.name === 'exception' || tag.name === 'see') {
            const reference = /^([\p{ID_Continue}$.#]+(?:\([^)]*\))?)(?=\s|$)/u.exec(description);
            if (reference) {
                description = description.slice(reference[0].length).trim();
                if (tag.name === 'see') {
                    return referenceLink(reference[1], description || undefined);
                }
                subject = referenceLink(reference[1]) + ' - ';
            }
        }
        const content = description.includes('\n')
            ? parser.parse(description, { async: false })
            : parser.parseInline(description, { async: false });
        return subject + content;
    };
    const groups = new Map<string, JavadocBlockTag[]>();
    for (const tag of tags) {
        let name = tag.name === 'exception' ? 'throws' : tag.name;
        if (name === 'param' && tag.parameter?.startsWith('<')) {
            name = 'typeParam';
        }

        const group = groups.get(name) ?? [];
        group.push(tag);
        groups.set(name, group);
    }
    const renderGroup = (name: string) => {
        const group = groups.get(name);
        if (!group) {
            if (name !== 'return' || !inlineReturn) return '';

            const content = /\n[ \t]*\n/.test(inlineReturn.description)
                ? parser.parse(inlineReturn.description, { async: false })
                : parser.parseInline(inlineReturn.description, { async: false });
            return `<dt>${t('Returns:')}</dt>${content ? `<dd>${content}</dd>` : ''}`;
        }

        const label = tagLabels[name] ?? `@${name}`;
        const entries = group.map(tag => renderTag(tag));
        const descriptions = name === 'see'
            ? `<dd><ul class="tag-list">${entries.map(entry => `<li>${entry}</li>`).join('\n')}</ul></dd>`
            : entries.map(entry => `<dd>${entry}</dd>`).join('');
        return `<dt>${escapeHtml(label)}</dt>${descriptions}`;
    };
    let html = '';
    const deprecated = groups.get('deprecated');
    if (deprecated) {
        html += `<div class="deprecation-block"><span class="deprecated-label">${t('Deprecated.')}</span><div class="deprecation-comment">${deprecated.map(tag => renderTag(tag)).join('')}</div></div>`;
        groups.delete('deprecated');
    }
    html += `<div class="block">${parser.parse(description, { async: false })}</div>`;
    const order = [...Object.keys(tagLabels), ...groups.keys()];
    const names = [...new Set(order)].filter(name => name !== 'see' && (groups.has(name) || (name === 'return' && inlineReturn)));
    if (groups.has('see')) names.push('see');
    if (names.length) {
        html += `<dl class="notes javadoc-tags">${names.map(renderGroup).join('')}</dl>`;
    }

    return { html: DOMPurify.sanitize(html), links };
}
