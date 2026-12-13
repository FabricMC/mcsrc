/// <reference types="node" />
import { readFile } from "node:fs/promises";
import { expect, it, vi } from "vitest";
import { load } from "../../../java/build/generated/teavm/wasm-gc/mcsrc.wasm-runtime.js";
import { toArrayBuffer } from "../../utils/ArrayBuffer";
import { JarIndexer } from "./types";

vi.mock("../../utils/Jar", () => ({}));

const ACC_STATIC = 0x0008;

it("restores qualified members, method flags and bridge targets from the compact index", async () => {
    const wasm = new URL("../../../java/build/generated/teavm/wasm-gc/mcsrc.wasm", import.meta.url);
    const instance = await load(new Uint8Array(await readFile(wasm)));
    const indexer = new JarIndexer();
    const runtime = instance.exports as Awaited<ReturnType<typeof indexer.getIndexer>>;
    indexer.getIndexer = async () => runtime;

    for (const name of ["NavigationChild", "ChatFormatting"]) {
        const file = new URL(`../../../java/build/classes/java/dummy3/net/minecraft/${name}.class`, import.meta.url);
        runtime.index(toArrayBuffer(await readFile(file)));
    }

    const members = await indexer.getMemberData();
    const child = members.find(data => data.className === "net/minecraft/NavigationChild");
    const formatting = members.find(data => data.className === "net/minecraft/ChatFormatting");
    const bridge = "net/minecraft/NavigationChild:value:(Ljava/lang/Object;)Ljava/lang/Object;";
    const target = "net/minecraft/NavigationChild:value:(Ljava/lang/String;)Ljava/lang/String;";
    expect(child?.methods).toContain(target);
    expect(child?.methodBridges[bridge]).toBe(target);
    expect(formatting?.fields).toContain("net/minecraft/ChatFormatting:EXAMPLE:Lnet/minecraft/ChatFormatting;");
    expect(formatting?.methodAccess["net/minecraft/ChatFormatting:exampleMethod:()V"]).toBe(ACC_STATIC);
});
