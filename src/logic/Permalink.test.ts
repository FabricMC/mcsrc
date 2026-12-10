import { describe, it, expect, vi } from 'vitest';

// Mock the Settings module
vi.mock('./Settings', () => ({
    resetPermalinkAffectingSettings: vi.fn(),
    supportsPermalinking: { pipe: vi.fn() }
}));

// Mock the State module to prevent initialization issues
vi.mock('./State', () => ({
    selectedMinecraftVersion: { subscribe: vi.fn() },
    selectedFile: { subscribe: vi.fn() },
    selectedLines: { subscribe: vi.fn() },
    diffLeftSelectedMinecraftVersion: { subscribe: vi.fn() },
    diffSelectionSide: { subscribe: vi.fn() },
    diffView: { subscribe: vi.fn() },
    vineflowerVersion: { subscribe: vi.fn() }
}));

vi.mock('./MinecraftApi', () => ({
    hasOfficialMappings: vi.fn(),
    minecraftVersions: { subscribe: vi.fn() }
}));

// Import the actual parsing function
import { parsePathToState, symbolPermalink } from './Permalink';

describe('Permalink', () => {
    describe('symbol links', () => {
        it('parses a readable method link with its parameter types', () => {
            const state = parsePathToState('2/26.1-mock-2/net/minecraft/NavigationChild#value(int,java.lang.String[])');

            expect(state?.file).toBe('net/minecraft/NavigationChild.class');
            expect(state?.minecraftVersion).toBe('26.1-mock-2');
            expect(state?.symbol).toEqual({
                type: 'method',
                name: 'value',
                parameterTypes: ['int', 'java.lang.String[]'],
                owner: 'net/minecraft/NavigationChild'
            });
        });

        it('distinguishes no-argument methods from fields', () => {
            expect(parsePathToState('2/26.1-mock-2/net/minecraft/ChatFormatting#getName()')?.symbol?.type).toBe('method');
            expect(parsePathToState('2/26.1-mock-2/net/minecraft/ChatFormatting#RED')?.symbol?.type).toBe('field');
        });

        it.each(['$', '%24'])('uses the outer class file for a nested field with a %s separator', separator => {
            const state = parsePathToState(`2/26.1-mock-2/net/minecraft/NavigationChild${separator}Nested#example`);

            expect(state?.file).toBe('net/minecraft/NavigationChild.class');
            expect(state?.symbol?.owner).toBe('net/minecraft/NavigationChild$Nested');
            expect(state?.symbol?.name).toBe('example');
        });

        it('copies a /2/ link with a Minecraft version', () => {
            const link = symbolPermalink('26.1-mock-2', 'net/minecraft/NavigationChild', {
                type: 'method', name: 'value', parameterTypes: ['int']
            });

            expect(link).toBe('/2/26.1-mock-2/net/minecraft/NavigationChild#value(int)');
            expect(symbolPermalink('26.1-mock-2', 'net/minecraft/ChatFormatting', {
                type: 'method', name: 'getName', parameterTypes: []
            })).toBe('/2/26.1-mock-2/net/minecraft/ChatFormatting#getName()');
            expect(symbolPermalink('26.1-mock-2', 'net/minecraft/Example', {
                type: 'method', name: 'setNames', parameterTypes: ['java.lang.String[]']
            })).toBe('/2/26.1-mock-2/net/minecraft/Example#setNames(java.lang.String[])');
        });

        it('rejects symbol links without a Minecraft version', () => {
            expect(parsePathToState('2/net/minecraft/ChatFormatting#RED')).toBeNull();
            expect(parsePathToState('2/net/minecraft/ChatFormatting#getName()')).toBeNull();
        });

        it('rejects symbol links outside /2/', () => {
            expect(parsePathToState('net/minecraft/ChatFormatting#RED')).toBeNull();
            expect(parsePathToState('1/26.1-mock-2/net/minecraft/ChatFormatting#RED')?.symbol).toBeUndefined();
        });
    });

    describe('parsePathToState', () => {
        describe('Default State', () => {
            it('should return default state when path is empty', () => {
                expect(parsePathToState('')).toEqual(null);
            });

            it('should return null when path has insufficient segments', () => {
                expect(parsePathToState('1')).toEqual(null);
            });

            it('should return default state when path is malformed', () => {
                expect(parsePathToState('//')).toEqual(null);
            });
        });

        describe('Basic Path Parsing', () => {
            it('should parse simple permalink with version, mc version, and file', () => {
                const state = parsePathToState('1/1.21/net/minecraft/ChatFormatting')!;

                expect(state.version).toBe(1);
                expect(state.minecraftVersion).toBe('1.21');
                expect(state.file).toBe('net/minecraft/ChatFormatting.class');
                expect(state.selectedLines).toBe(null);
            });

            it('should parse version-only permalink', () => {
                const state = parsePathToState('1/26.2-rc-1')!;

                expect(state.version).toBe(1);
                expect(state.minecraftVersion).toBe('26.2-rc-1');
                expect(state.file).toBeUndefined();
                expect(state.selectedLines).toBe(null);
            });

            it('should append .class if not present', () => {
                const state = parsePathToState('1/1.21/net/minecraft/ChatFormatting')!;
                expect(state.file).toBe('net/minecraft/ChatFormatting.class');
            });

            it('should not duplicate .class extension', () => {
                const state = parsePathToState('1/1.21/net/minecraft/ChatFormatting.class')!;
                expect(state.file).toBe('net/minecraft/ChatFormatting.class');
            });

            it('should handle nested package paths', () => {
                const state = parsePathToState('1/1.21/net/minecraft/world/entity/player/Player')!;
                expect(state.file).toBe('net/minecraft/world/entity/player/Player.class');
            });
        });

        describe('Normal Mod Line Number Parsing', () => {
            it('should parse single line number with #', () => {
                const state = parsePathToState('1/1.21/net/minecraft/ChatFormatting#L123')!;

                expect(state.selectedLines).toEqual({
                    line: 123,
                    lineEnd: undefined
                });
            });

            it('should parse line range with #', () => {
                const state = parsePathToState('1/1.21/net/minecraft/ChatFormatting#L10-20')!;

                expect(state.selectedLines).toEqual({
                    line: 10,
                    lineEnd: 20
                });
            });

            it('should handle URL-encoded line marker (%23)', () => {
                const state = parsePathToState('1/1.21/net/minecraft/ChatFormatting%23L50')!;

                expect(state.selectedLines).toEqual({
                    line: 50,
                    lineEnd: undefined
                });
            });

            it('should handle URL-encoded line range (%23)', () => {
                const state = parsePathToState('1/1.21/net/minecraft/ChatFormatting%23L10-20')!;

                expect(state.selectedLines).toEqual({
                    line: 10,
                    lineEnd: 20
                });
            });

            it('should handle line number at end of complex path', () => {
                const state = parsePathToState('1/1.21/net/minecraft/world/entity/player/Player#L456')!;

                expect(state.file).toBe('net/minecraft/world/entity/player/Player.class');
                expect(state.selectedLines).toEqual({
                    line: 456,
                    lineEnd: undefined
                });
            });

            it('should return null selectedLines when no line number present', () => {
                const state = parsePathToState('1/1.21/net/minecraft/ChatFormatting')!;
                expect(state.selectedLines).toBe(null);
            });

            it('should return null selectedLines when line number is malformed', () => {
                const state = parsePathToState('1/1.21/net/minecraft/ChatFormatting#Labc')!;
                expect(state.selectedLines).toBe(null);
            });

            it('should return null selectedLines when line number is not at the end', () => {
                const state = parsePathToState('1/1.21/net/minecraft/ChatFormatting#L5something')!;
                expect(state.selectedLines).toBe(null);
            });

            it('should return null selectedLines when using #R', () => {
                const state = parsePathToState('1/1.21/net/minecraft/ChatFormatting#R12')!;
                expect(state.selectedLines).toBe(null);
            });

            it('should return null selectedLines when using #LR', () => {
                const state = parsePathToState('1/1.21/net/minecraft/ChatFormatting#LR12')!;
                expect(state.selectedLines).toBe(null);
            });
        });

        describe('URL Decoding', () => {
            it('should decode URL-encoded minecraft version', () => {
                const state = parsePathToState('1/1.21%2B/net/minecraft/ChatFormatting')!;
                expect(state.minecraftVersion).toBe('1.21+');
            });

            it('should handle spaces in version (unlikely but possible)', () => {
                const state = parsePathToState('1/test%20version/net/minecraft/ChatFormatting')!;
                expect(state.minecraftVersion).toBe('test version');
            });
        });

        describe('Backwards Compatibility', () => {
            it('should handle legacy version name 25w45a', () => {
                const state = parsePathToState('1/25w45a/net/minecraft/ChatFormatting')!;
                expect(state.minecraftVersion).toBe('25w45a_unobfuscated');
            });

            it('should not modify other version names', () => {
                const state = parsePathToState('1/25w46a/net/minecraft/ChatFormatting')!;
                expect(state.minecraftVersion).toBe('25w46a');
            });

            it('should handle the legacy version with line numbers', () => {
                const state = parsePathToState('1/25w45a/net/minecraft/ChatFormatting#L100')!;

                expect(state.minecraftVersion).toBe('25w45a_unobfuscated');
                expect(state.selectedLines).toEqual({
                    line: 100,
                    lineEnd: undefined
                });
            });
        });

        describe('Diff Path Parsing', () => {
            it('should parse a diff permalink', () => {
                const state = parsePathToState('1/diff/1.21/1.21.4/net/minecraft/ChatFormatting')!;

                expect(state.version).toBe(2);
                expect(state.minecraftVersion).toBe('1.21.4');
                expect(state.file).toBe('net/minecraft/ChatFormatting.class');
                expect(state.selectedLines).toBe(null);
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21' });
            });

            it('should parse a diff permalink with a nested file path', () => {
                const state = parsePathToState('1/diff/1.21/1.21.4/net/minecraft/world/entity/player/Player')!;

                expect(state.file).toBe('net/minecraft/world/entity/player/Player.class');
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21' });
            });

            it('should not append .class if already present in diff path', () => {
                const state = parsePathToState('1/diff/1.21/1.21.4/net/minecraft/ChatFormatting.class')!;
                expect(state.file).toBe('net/minecraft/ChatFormatting.class');
            });

            it('should URL-decode versions in diff path', () => {
                const state = parsePathToState('1/diff/1.21%2B/1.21.4%2B/net/minecraft/ChatFormatting')!;
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21+' });
                expect(state.minecraftVersion).toBe('1.21.4+');
            });

            it('should parse a diff permalink without a file', () => {
                const state = parsePathToState('1/diff/1.21/1.21.4')!;

                expect(state.version).toBe(2);
                expect(state.minecraftVersion).toBe('1.21.4');
                expect(state.file).toBeUndefined();
                expect(state.selectedLines).toBe(null);
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21' });
            });

            it('should return null when diff path has insufficient segments', () => {
                expect(parsePathToState('1/diff/1.21')).toBeNull();
                expect(parsePathToState('1/diff')).toBeNull();
            });

            it('should not set diff when path is not a diff path', () => {
                const state = parsePathToState('1/1.21.4/net/minecraft/ChatFormatting')!;
                expect(state.diff).toBeUndefined();
            });
        });

        describe('Version 2 Diff Mode Line Number Parsing', () => {
            it('should parse single line number with #L', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting#L123')!;

                expect(state.selectedLines).toEqual({
                    line: 123,
                    lineEnd: undefined
                });
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21', selectionSide: 'left' });
            });

            it('should parse line range with #L', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting#L10-20')!;

                expect(state.selectedLines).toEqual({
                    line: 10,
                    lineEnd: 20
                });
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21', selectionSide: 'left' });
            });

            it('should parse single line number with #R', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting#R123')!;

                expect(state.selectedLines).toEqual({
                    line: 123,
                    lineEnd: undefined
                });
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21', selectionSide: 'right' });
            });

            it('should parse line range with #R', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting#R10-20')!;

                expect(state.selectedLines).toEqual({
                    line: 10,
                    lineEnd: 20
                });
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21', selectionSide: 'right' });
            });

            it('should handle URL-encoded line marker (%23) with L', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting%23L50')!;

                expect(state.selectedLines).toEqual({
                    line: 50,
                    lineEnd: undefined
                });
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21', selectionSide: 'left' });
            });

            it('should handle URL-encoded line marker (%23) with R', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting%23R50')!;

                expect(state.selectedLines).toEqual({
                    line: 50,
                    lineEnd: undefined
                });
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21', selectionSide: 'right' });
            });

            it('should handle URL-encoded line range (%23) with L', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting%23L10-20')!;

                expect(state.selectedLines).toEqual({
                    line: 10,
                    lineEnd: 20
                });
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21', selectionSide: 'left' });
            });

            it('should handle URL-encoded line range (%23) with R', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting%23R10-20')!;

                expect(state.selectedLines).toEqual({
                    line: 10,
                    lineEnd: 20
                });
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21', selectionSide: 'right' });
            });

            it('should handle line number at end of complex path', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting/ChatFormatting#L123')!;

                expect(state.selectedLines).toEqual({
                    line: 123,
                    lineEnd: undefined
                });
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21', selectionSide: 'left' });
            });

            it('should return null selectedLines when no line number present', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting')!;
                expect(state.selectedLines).toBe(null);
                expect(state.diff!.selectionSide).toBeUndefined();
            });

            it('should return null selectedLines when line number is malformed', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting#Labc')!;
                expect(state.selectedLines).toBe(null);
                expect(state.diff!.selectionSide).toBeUndefined();
            });

            it('should return null selectedLines when line number is not at the end', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting#L5something')!;
                expect(state.selectedLines).toBe(null);
                expect(state.diff!.selectionSide).toBeUndefined();
            });

            it('should return null selectedLines when using #LR', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting#LR12')!;
                expect(state.selectedLines).toBe(null);
                expect(state.diff!.selectionSide).toBeUndefined();
            });
        });

        it.each(['L', 'R'])('should ignore #%s line numbers in version 1 diff permalinks', side => {
            const state = parsePathToState(`1/diff/1.21/1.21.4/net/minecraft/ChatFormatting#${side}12`)!;

            expect(state.file).toBe('net/minecraft/ChatFormatting.class');
            expect(state.selectedLines).toBe(null);
            expect(state.diff).toEqual({ leftMinecraftVersion: '1.21' });
        });

        describe('Version 2 URLs (/2/)', () => {
            it('should parse a /2/ permalink with version 2', () => {
                const state = parsePathToState('2/1.21/net/minecraft/ChatFormatting')!;

                expect(state.version).toBe(2);
                expect(state.minecraftVersion).toBe('1.21');
                expect(state.file).toBe('net/minecraft/ChatFormatting.class');
                expect(state.selectedLines).toBe(null);
            });

            it('should parse a /2/ permalink with line numbers', () => {
                const state = parsePathToState('2/1.21.4/net/minecraft/server/MinecraftServer#L100-200')!;

                expect(state.version).toBe(2);
                expect(state.minecraftVersion).toBe('1.21.4');
                expect(state.file).toBe('net/minecraft/server/MinecraftServer.class');
                expect(state.selectedLines).toEqual({ line: 100, lineEnd: 200 });
            });

            it('should parse a /2/ diff permalink', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4/net/minecraft/ChatFormatting')!;

                expect(state.version).toBe(2);
                expect(state.minecraftVersion).toBe('1.21.4');
                expect(state.file).toBe('net/minecraft/ChatFormatting.class');
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21' });
            });

            it('should parse a /2/ diff permalink without a file', () => {
                const state = parsePathToState('2/diff/1.21/1.21.4')!;

                expect(state.version).toBe(2);
                expect(state.minecraftVersion).toBe('1.21.4');
                expect(state.file).toBeUndefined();
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21' });
            });
        });

        describe('Real-world Examples', () => {
            it('should parse multiline permalink', () => {
                const state = parsePathToState('1/1.21.4/net/minecraft/server/MinecraftServer#L250-260')!;

                expect(state.version).toBe(1);
                expect(state.minecraftVersion).toBe('1.21.4');
                expect(state.file).toBe('net/minecraft/server/MinecraftServer.class');
                expect(state.selectedLines).toEqual({
                    line: 250,
                    lineEnd: 260
                });
            });

            it('should parse a real-world diff permalink', () => {
                const state = parsePathToState('2/diff/1.21.4/1.21.5/net/minecraft/server/MinecraftServer#R250-260')!;

                expect(state.version).toBe(2);
                expect(state.minecraftVersion).toBe('1.21.5');
                expect(state.file).toBe('net/minecraft/server/MinecraftServer.class');
                expect(state.diff).toEqual({ leftMinecraftVersion: '1.21.4', selectionSide: 'right' });
                expect(state.selectedLines).toEqual({
                    line: 250,
                    lineEnd: 260
                });
            });
        });
    });
});
