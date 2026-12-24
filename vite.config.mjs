import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const pyodideDir = dirname(
    fileURLToPath(import.meta.resolve("pyodide"))
);

const onigWasm = fileURLToPath(
    import.meta.resolve("vscode-oniguruma/release/onig.wasm")
);

export default defineConfig({
    optimizeDeps: {
        exclude: ["pyodide"]
    },

    plugins: [
        viteStaticCopy({
            targets: [
                {
                    src: join(pyodideDir, "*"),
                    dest: "assets",
                    rename: {
                        stripBase: true
                    }
                },
                {
                    src: onigWasm,
                    dest: "src"
                }
            ]
        })
    ],

    build: {
        lib: {
            entry: "klee-server.js",
            formats: ["es"],
            fileName: "klee-server"
        }
    }
});