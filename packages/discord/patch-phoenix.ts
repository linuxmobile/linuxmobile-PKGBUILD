// Applies Discord Phoenix Patcher's host patch to the runtime binary.
// Usage: node patch-phoenix.ts <patcher-source-dir> <binary> [abi]
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const [patcher, binary, abi = "x86_64"] = process.argv.slice(2);
if (!patcher || !binary) {
    throw new Error("usage: patch-phoenix.ts <patcher-source-dir> <binary> [abi]");
}

const { patchPhoenixHost } = await import(pathToFileURL(`${patcher}/src/lib/apk/native.ts`).href);

const bytes = readFileSync(binary);
const { offset, length } = patchPhoenixHost(bytes, abi);
writeFileSync(binary, bytes);
console.log(`Patched ${binary} at 0x${offset.toString(16)} (${length} bytes)`);
