import {
    initialize as initializePython,
    do as execute
} from "./src/python-server.js";
import { highlight } from "./src/python-highlighter.js";

export async function initialize(filepath, vfs) {
    if (!vfs) {
        const syntaxOnlyError = () => {
            throw new Error("Cannot execute code in a syntax-only service");
        };

        return {
            initializationResult: {
                result: "",
                errorReport: []
            },
            do: syntaxOnlyError,
            say: syntaxOnlyError,
            highlight(source) {
                return highlight(source);
            }
        };
    }

    const source = new TextDecoder().decode(vfs.readFile(filepath));

    const result = await initializePython(source, vfs);

    return {

        initializationResult: {
            result: result,
            errorReport: []
        },

        async do(line) {
            return await execute(line);
        },

        async say(line) {
            return await execute(line);
        },

        highlight(source) {
            return highlight(source);
        }
    };
}