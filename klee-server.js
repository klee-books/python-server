import {
    initialize as initializePython,
    do as execute
} from "./src/python-server.js";

export async function initialize(filepath, vfs) {
    if (!vfs) {
        const syntaxOnlyError = () => {
            throw new Error("Cannot execute code in a syntax-only service");
        };

        return {
            errorReport: [],
            initializationResult: {
                ok: true,
                result: "",
                errorReport: []
            },
            do: syntaxOnlyError,
            say: syntaxOnlyError,
            highlight(source) {
                return source;
            }
        };
    }

    const source = new TextDecoder().decode(vfs.readFile(filepath));

    await initializePython(source, vfs);

    return {
        errorReport: [],

        initializationResult: {
            ok: true,
            result: "",
            errorReport: []
        },

        async do(line) {
            return await execute(line);
        },

        async say(line) {
            return await execute(line);
        },

        highlight(source) {
            return source;
        }
    };
}