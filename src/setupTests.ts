import { runInThisContext } from "vm";
import { randomFillSync } from "crypto";

// Jest 27 does not expose these Node 20 web APIs in its test sandbox.
for (const name of ["DOMException", "structuredClone"]) {
    if (!(name in globalThis)) Object.defineProperty(globalThis, name, { value: runInThisContext(name), configurable: true });
}
if (!globalThis.crypto?.getRandomValues) Object.defineProperty(globalThis, "crypto", { value: { getRandomValues: randomFillSync }, configurable: true });
