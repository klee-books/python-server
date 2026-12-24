import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PYODIDE_DIR = dirname(
    fileURLToPath(import.meta.resolve("pyodide"))
);

export default defineConfig({
    optimizeDeps: {
        exclude: ["pyodide"]
    },

    plugins: [
        viteStaticCopy({
            targets: [
                "pyodide-lock.json",
                "pyodide.asm.mjs",
                "pyodide.asm.wasm",
                "python_stdlib.zip"
            ].map(file => ({
                src: join(PYODIDE_DIR, file),
                dest: "assets"
            }))
        })
    ],

    build: {
        emptyOutDir: true,

        lib: {
            entry: "klee-server.js",
            formats: ["es"],
            fileName: "klee-server"
        }
    }
});