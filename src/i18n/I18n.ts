import { BehaviorSubject } from 'rxjs';
import { useObservable } from '../utils/UseObservable';
import en from './en.json';
import zhCN from './zh-CN.json';

export const locales = ['en', 'zh-CN'] as const;
export type Locale = typeof locales[number];
export type MessageKey = keyof typeof en;

const STORAGE_KEY = 'setting_locale';

function readLocale(): Locale {
    if (typeof localStorage === 'undefined') return 'en';
    const stored = localStorage.getItem(STORAGE_KEY);
    return locales.find(value => value === stored) ?? 'en';
}

export function parseLocale(value: string | null): Locale {
    return locales.find(locale => locale === value) ?? 'en';
}

const localeSubject = new BehaviorSubject<Locale>(readLocale());

export const locale = {
    get value(): Locale {
        return localeSubject.value;
    },
    set value(value: Locale) {
        localeSubject.next(value);
        if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, value);
    },
    get observable() {
        return localeSubject.asObservable();
    }
};

if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
        if (event.key !== STORAGE_KEY) return;
        const value = parseLocale(event.newValue);
        if (value !== localeSubject.value) localeSubject.next(value);
    });
}

const messages: Record<Locale, Record<MessageKey, string>> = {
    en,
    'zh-CN': zhCN
};

export function translate(key: MessageKey, ...params: (string | number)[]): string {
    let message: string = messages[locale.value][key] ?? key;
    params.forEach((param, index) => {
        message = message.replaceAll(`{${index}}`, String(param));
    });
    return message;
}

export const t = translate;

export function useT() {
    useObservable(localeSubject);
    return translate;
}
