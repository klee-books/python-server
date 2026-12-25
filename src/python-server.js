import { mountVFS } from "./vfs.js";
import { loadPyodide } from "pyodide";

let pyodide;

const REPL_FILENAME = "=stdin";

function parsePythonError(error) {
    const traceback = error.message || String(error);

    const frames = [
        ...traceback.matchAll(
            /File "([^"]+)", line (\d+)/g
        )
    ];

    const frame = frames.at(-1);

    const exceptionLine = traceback.trim().split("\n").at(-1);

    const exception = exceptionLine.match(
        /^([\w.]+):\s*(.*)$/
    );

    const errorType = exception
        ? exception[1]
        : "PythonError";

    const message = exception
        ? exception[2]
        : exceptionLine;

    const filename = frame?.[1] ?? null;
    const line = frame ? Number(frame[2]) : null;

    return {
        result: `${errorType}: ${message}`,

        errorReport: line === null ? [] : [{
            errorCode: null,
            message,
            explanation: "",
            sourceFile: filename === REPL_FILENAME
                ? null
                : filename,
            startLine: line,
            startPosition: null,
            endLine: line,
            endPosition: null
        }]
    };
}

async function runWithOutput(code, filename = REPL_FILENAME) {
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
        const value = await pyodide.runPythonAsync(
            code,
            { filename }
        );

        stdout += decoder.decode();
        appendValue(value);

        return {
            result: stdout,
            errorReport: []
        };
    } catch (error) {
        stdout += decoder.decode();

        const diagnostic = parsePythonError(error);

        return {
            result: stdout,
            errorReport: diagnostic.errorReport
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
        return await runWithOutput(initialCode, "main.py");
    }

    return {
        result: "",
        errorReport: []
    };
}

export async function execute(line) {
    if (!pyodide) {
        throw new Error("Python has not been initialized");
    }

    return await runWithOutput(line);
}

export { execute as do };