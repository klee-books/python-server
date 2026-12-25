import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const pyodideDir = dirname(
    fileURLToPath(import.meta.resolve("pyodide"))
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