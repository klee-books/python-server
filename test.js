import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { initialize } from "./klee-server.js";

// Load Klee's VFS.
const vfsSource = await readFile("../Klee/web/assets/vfs.js", "utf8");

const vfsModule = await import(
    `data:text/javascript;base64,${Buffer.from(vfsSource).toString("base64")}`
);

const vfs = new vfsModule.VFS();

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Put the initial Python program in the VFS.
vfs.writeFile(
    "main.py",
    encoder.encode(`
import os
from pathlib import Path

Path("startup.txt").write_text("Python initialized")
`)
);

// Initialize through the Klee interface.
const server = await initialize("main.py", vfs);

assert.equal(server.errorReport, null);
assert.equal(typeof server.do, "function");
assert.equal(typeof server.highlight, "function");

// Test initial program execution.
let result = await server.do('Path("startup.txt").read_text()');

assert.equal(result, "Python initialized");

// Test persistent interpreter state.
await server.do("x = 42");

result = await server.do("x + 8");

assert.equal(result, 50);

// Test Python -> VFS -> JavaScript.
await server.do(
    'Path("python-test.txt").write_text("Written by Python")'
);

assert.equal(
    decoder.decode(vfs.readFile("python-test.txt")),
    "Written by Python"
);

// Test JavaScript -> VFS -> Python.
vfs.writeFile(
    "javascript-test.txt",
    encoder.encode("Written by JavaScript")
);

result = await server.do(
    'Path("javascript-test.txt").read_text()'
);

assert.equal(result, "Written by JavaScript");

// Test directory listing.
result = await server.do('sorted(os.listdir("."))');

assert.deepEqual(result.toJs(), [
    "javascript-test.txt",
    "main.py",
    "python-test.txt",
    "startup.txt"
]);

result.destroy();

// Test highlighting interface.
const source = "print('hello')";

assert.equal(server.highlight(source), source);

// Test missing-file handling.
await assert.rejects(
    () => initialize("missing.py", vfs)
);

console.log("All tests passed.");