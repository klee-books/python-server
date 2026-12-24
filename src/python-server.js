import { mountVFS } from "./vfs.js";
import { loadPyodide } from "pyodide";

let pyodide;

async function runWithOutput(code) {
    let stdout = "";
    const decoder = new TextDecoder();

    pyodide.setStdout({
        write(buffer) {
            stdout += decoder.decode(buffer, { stream: true });
            return buffer.length;
        }
    });

    function appendValue(value) {
        if (value === undefined || value === null) {
            return;
        }

        if (stdout && !stdout.endsWith("\n")) {
            stdout += "\n";
        }

        stdout += String(value);
    }

    try {
        const value = await pyodide.runPythonAsync(code);
        stdout += decoder.decode();
        appendValue(value);

        return {
            result: stdout,
            errorReport: []
        };
    } catch (error) {
        stdout += decoder.decode();
        appendValue(error.message);

        return {
            result: stdout,
            errorReport: []
        };
    }
}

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
        return await runWithOutput(initialCode);
    }
}

export async function execute(line) {
    if (!pyodide) {
        throw new Error("Python has not been initialized");
    }

    try {
        const result = await runWithOutput(line);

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