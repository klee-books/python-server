import { mountVFS } from "./vfs.js";
import { loadPyodide } from "pyodide";

let pyodide;

export async function initialize(initialCode = "", vfs) {
    if (!vfs) {
        throw new Error("The Python server requires a VFS.");
    }

    const indexURL = typeof window === "undefined"
        ? new URL("../node_modules/pyodide/", import.meta.url).href
        : new URL("./assets/", import.meta.url).href;

    pyodide = await loadPyodide({ indexURL });

    mountVFS(pyodide.FS, vfs);

    if (initialCode) {
        return await pyodide.runPythonAsync(initialCode);
    }
}

export async function execute(line) {
    if (!pyodide) {
        throw new Error("Python has not been initialized");
    }

    try {
        const result = await pyodide.runPythonAsync(line);

        return {
            ok: true,
            result: result ?? "",
            errorReport: []
        };
    } catch (error) {
        return {
            ok: false,
            result: error.message,
            errorReport: []
        };
    }
}

export { execute as do };