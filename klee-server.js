import {
    initialize as initializePython,
    do as execute
} from "./src/python-server.js";

export async function initialize(filepath, vfs) {
    if (!vfs) {
        throw new Error("The Python language server requires a VFS.");
    }

    const source = new TextDecoder().decode(vfs.readFile(filepath));

    await initializePython(source, vfs);

    return {
        errorReport: null,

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