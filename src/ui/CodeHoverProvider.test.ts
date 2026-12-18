import { describe, expect, it, vi } from "vitest";

// Stub browser-only Monaco and UI dependencies so pure hover formatters run in Node.
vi.mock("monaco-editor", () => ({
    editor: {},
    Range: class {},
}));

vi.mock("./CodeUtils", () => ({
    findTokenAtPosition: vi.fn(),
}));

import { formatCharLiteral, formatIntegerHover } from "./CodeHoverProvider";

describe("CodeHoverProvider integer char formatting", () => {
    it("formats printable ASCII and BMP Unicode characters as Java char literals", () => {
        expect(formatCharLiteral(123)).toBe("'{'");
        expect(formatCharLiteral(93)).toBe("']'");
        expect(formatCharLiteral(65)).toBe("'A'");
        expect(formatCharLiteral(32)).toBe("' '");
        expect(formatCharLiteral(167)).toBe("'§'");
    });

    it("escapes single quote and backslash in char literals", () => {
        expect(formatCharLiteral(39)).toBe("'\\''");
        expect(formatCharLiteral(92)).toBe("'\\\\'");
    });

    it("excludes non-printable, surrogate, private-use, and out-of-range values", () => {
        expect(formatCharLiteral(-1)).toBeNull();
        expect(formatCharLiteral(0)).toBeNull();
        expect(formatCharLiteral(10)).toBeNull();
        expect(formatCharLiteral(31)).toBeNull();
        expect(formatCharLiteral(127)).toBeNull();
        expect(formatCharLiteral(159)).toBeNull();
        expect(formatCharLiteral(0x200B)).toBeNull();
        expect(formatCharLiteral(0xD800)).toBeNull();
        expect(formatCharLiteral(0xE000)).toBeNull();
        expect(formatCharLiteral(0xFFFF)).toBeNull();
        expect(formatCharLiteral(0x10000)).toBeNull();
    });

    it("includes char representation in integer hover markdown and escapes backtick safely", () => {
        const braceHover = formatIntegerHover(123);
        expect(braceHover).toContain("**Decimal:** `123`");
        expect(braceHover).toContain("**Hex:** `0x7B`");
        expect(braceHover).toContain("**Char:** `'{'`");

        const backtickHover = formatIntegerHover(96);
        expect(backtickHover).toContain("**Char:** `` '`' ``");

        expect(formatIntegerHover(0)).not.toContain("**Char:**");
        expect(formatIntegerHover(-1)).not.toContain("**Char:**");
        expect(formatIntegerHover(0xFF0000)).not.toContain("**Char:**");
    });
});
