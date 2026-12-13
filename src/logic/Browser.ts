import { distinctUntilChanged, fromEvent, map, of, shareReplay, startWith, switchMap } from "rxjs";
import { theme } from "./Settings";

function mediaQuery(query: string) {
    const media = window.matchMedia(query);
    return fromEvent<MediaQueryListEvent>(media, "change").pipe(
        startWith(media),
        map(event => event.matches)
    );
}

export const isThin = mediaQuery("(width < 800px)").pipe(
    shareReplay({ bufferSize: 1, refCount: true })
);

const systemDarkMode = mediaQuery("(prefers-color-scheme: dark)");

export const isDarkMode = theme.observable.pipe(
    switchMap(mode => mode === "system" ? systemDarkMode : of(mode === "dark")),
    distinctUntilChanged(),
    shareReplay({ bufferSize: 1, refCount: true })
);
