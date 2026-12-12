// Applies Discord Phoenix Patcher's host patch to the runtime binary.
// Usage: node patch-phoenix.ts <patcher-source-dir> <binary> [abi]
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const [patcher, binary, abi = "x86_64"] = process.argv.slice(2);
if (!patcher || !binary) {
    throw new Error("usage: patch-phoenix.ts <patcher-source-dir> <binary> [abi]");
}

const { patchPhoenixHost } = await import(pathToFileURL(`${patcher}/src/native/host.ts`).href);

const bytes = readFileSync(binary);
const result = patchPhoenixHost(bytes, abi);
// Current patchers return every patched offset; older ones returned a single offset.
const offsets: number[] = result.offsets ?? (result.offset !== undefined ? [result.offset] : []);
if (!offsets.length) {
    throw new Error("Phoenix patcher reported no patched offsets; refusing to ship an unpatched binary");
}

// Fail the build if the patch did not actually land in the buffer being
// written back, instead of silently shipping the pristine binary. Old
// patchers stub evaluator functions with a per-architecture "return true"
// sequence; grant-bypass patchers (Phoenix 2.0.101497+) instead NOP out the
// branch guarding the granted-state store.
const returnTrue: Record<string, number[]> = {
    "x86_64": [0xb0, 0x01, 0xc3],
    "arm64-v8a": [0x20, 0x00, 0x80, 0x52, 0xc0, 0x03, 0x5f, 0xd6],
    "armeabi-v7a": [0x01, 0x20, 0x70, 0x47]
};
const nopPatch: Record<string, number[]> = {
    "x86_64": [0x90, 0x90],
    "arm64-v8a": [0x1f, 0x20, 0x03, 0xd5]
};
const stub = nopPatch[abi]?.length === result.length ? nopPatch[abi] : returnTrue[abi];
if (stub) {
    for (const offset of offsets) {
        if (!stub.every((byte, index) => bytes[offset + index] === byte)) {
            throw new Error(`Phoenix patch did not land at 0x${offset.toString(16)}`);
        }
    }
}

writeFileSync(binary, bytes);
console.log(
    `Patched ${binary} at ${offsets.map(offset => `0x${offset.toString(16)}`).join(", ")} (${result.length} bytes each)`
);
