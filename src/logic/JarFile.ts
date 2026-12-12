import { catchError, combineLatest, debounceTime, distinctUntilChanged, from, map, Observable, of, shareReplay, startWith, switchMap } from 'rxjs';
import { performSearch } from './Search';
import { searchQuery, searchType } from './State';
import { isClassFilePath, type ClassFilePath } from '../utils/Names';
import { jarIndex } from '../workers/jar-index/client';
import type { Field, Method } from '../workers/jar-index/types';

export const jarClasses = jarIndex.pipe(
    map(index => {
        const classes = Object.keys(index.minecraftJar.jar.entries)
            .filter((file): file is ClassFilePath => isClassFilePath(file) && !file.includes('$'));
        return { index, classes, paths: new Set(classes) };
    }),
    shareReplay({ bufferSize: 1, refCount: true })
);

export const classesList = jarClasses.pipe(map(jar => jar.classes));
export const classPaths = jarClasses.pipe(map(jar => jar.paths));

const debouncedSearchQuery: Observable<string> = searchQuery.pipe(
    debounceTime(200),
    distinctUntilChanged()
);

export type SearchResult =
    | { type: "classes"; value: ClassFilePath }
    | { type: "methods"; value: Method }
    | { type: "fields"; value: Field };

function memberSearchText(member: Method | Field): string {
    return member.split(":")[1] || member;
}

const memberData = jarIndex.pipe(
    switchMap(index => from(index.getMemberData()).pipe(
        startWith([]),
        catchError(error => {
            console.error("Failed to load searchable members", error);
            return of([]);
        })
    ))
);

export const searchResults: Observable<SearchResult[]> = searchType.pipe(
    distinctUntilChanged(),
    switchMap(type => {
        if (type === "classes") {
            return combineLatest([classesList, debouncedSearchQuery]).pipe(
                map(([classes, query]) => performSearch(query, classes).map(value => ({ type, value })))
            );
        }

        const members = memberData.pipe(
            map(classes => classes.flatMap(data => data[type]).filter(member => member.length > 0))
        );
        return combineLatest([members, debouncedSearchQuery]).pipe(
            map(([members, query]) => performSearch(query, members, memberSearchText).map(value => ({ type, value })))
        );
    })
);

export const isSearching = searchQuery.pipe(
    map((query) => query.length > 0)
);
