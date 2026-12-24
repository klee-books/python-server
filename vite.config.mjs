import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PYODIDE_EXCLUDE = [
    "!**/*.{md,html}",
    "!**/*.d.ts",
    "!**/*.whl",
    "!**/pyodide/node_modules"
];

function viteStaticCopyPyodide() {
    const pyodideDir = dirname(
        fileURLToPath(import.meta.resolve("pyodide"))
    );

    return viteStaticCopy({
        targets: [
            {
                src: [join(pyodideDir, "*")].concat(PYODIDE_EXCLUDE),
                dest: "assets"
            }
        ]
    });
}

export default defineConfig({
    optimizeDeps: {
        exclude: ["pyodide"]
    },

    plugins: [
        viteStaticCopyPyodide()
    ],

    build: {
        lib: {
            entry: "klee-server.js",
            formats: ["es"],
            fileName: "klee-server"
        }
    }
});