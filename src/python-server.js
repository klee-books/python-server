import { loadPyodide } from "pyodide";
import { mountVFS } from "./vfs.js";

let pyodide;

export async function initialize(initialCode = "", vfs) {
    if (!vfs) {
        throw new Error("The Python server requires a VFS.");
    }

    pyodide = await loadPyodide();

    mountVFS(pyodide.FS, vfs);

    if (initialCode) {
        return await pyodide.runPythonAsync(initialCode);
    }
}

export async function execute(line) {
    if (!pyodide) {
        throw new Error("Python has not been initialized");
    }

    return await pyodide.runPythonAsync(line);
}

export { execute as do };