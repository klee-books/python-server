import vscodeTextmate from "vscode-textmate";
import oniguruma from "vscode-oniguruma";
import pythonGrammar from "./python.tmLanguage.json" assert { type: "json" };
import onigWasmUrl from "vscode-oniguruma/release/onig.wasm?url";

async function loadOniguruma() {
    const response = await fetch(onigWasmUrl);

    if (!response.ok) {
        throw new Error(`Failed to load Oniguruma WASM: ${response.status}`);
    }

    await oniguruma.loadWASM(await response.arrayBuffer());

    return {
        createOnigScanner(patterns) {
            return new oniguruma.OnigScanner(patterns);
        },

        createOnigString(value) {
            return new oniguruma.OnigString(value);
        }
    };
}

const registry = new vscodeTextmate.Registry({
    onigLib: loadOniguruma(),

    loadGrammar(scopeName) {
        if (scopeName !== "source.python") {
            return null;
        }

        return vscodeTextmate.parseRawGrammar(
            JSON.stringify(pythonGrammar),
            "python.tmLanguage.json"
        );
    }
});

const grammar = await registry.loadGrammar("source.python");

function escapeHtml(value) {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

export function highlight(source) {
    const parts = source.split(/(\r\n|\n|\r)/);

    let ruleStack = vscodeTextmate.INITIAL;
    let result = "";

    const bracketStack = [];

    const bracketPairs = {
        ")": "(",
        "]": "[",
        "}": "{"
    };

    for (let i = 0; i < parts.length; i += 2) {
        const line = parts[i];

        const tokenized = grammar.tokenizeLine(
            line,
            ruleStack
        );

        ruleStack = tokenized.ruleStack;

        let position = 0;

        for (const token of tokenized.tokens) {
            if (token.startIndex > position) {
                result += escapeHtml(
                    line.slice(position, token.startIndex)
                );
            }

            const text = line.slice(
                token.startIndex,
                token.endIndex
            );

            const className = classForScopes(token.scopes);

            const isStringOrComment = token.scopes.some(
                scope => /^(string|comment)(\.|$)/.test(scope)
            );

            let runClass = null;
            let runText = "";

            function flushRun() {
                if (!runText) return;

                if (runClass) {
                    result += `<span class="${runClass}">${escapeHtml(runText)}</span>`;
                } else {
                    result += escapeHtml(runText);
                }

                runText = "";
            }

            for (const character of text) {
                let characterClass = className;

                if (!isStringOrComment) {
                    if ("([{".includes(character)) {
                        const depth = bracketStack.length;
                        characterClass = `bracket-${depth % 3}`;

                        bracketStack.push({
                            character,
                            color: characterClass
                        });
                    } else if (bracketPairs[character]) {
                        const expected = bracketPairs[character];
                        const top = bracketStack.at(-1);

                        if (top && top.character === expected) {
                            characterClass = top.color;
                            bracketStack.pop();
                        } else {
                            characterClass = `bracket-${bracketStack.length % 3}`;
                        }
                    }
                }

                if (characterClass !== runClass) {
                    flushRun();
                    runClass = characterClass;
                }

                runText += character;
            }

            flushRun();

            position = token.endIndex;
        }

        if (position < line.length) {
            result += escapeHtml(line.slice(position));
        }

        if (i + 1 < parts.length) {
            result += parts[i + 1];
        }
    }

    return result;
}

function classForScopes(scopes) {
    for (const scope of [...scopes].reverse()) {
        const name = scope.replace(/\.python$/, "");

        if (name.startsWith("keyword.control")) {
            return "keyword-control";
        }

        if (name.startsWith("keyword.operator")) {
            return "keyword-operator";
        }

        if (name.startsWith("storage.type")) {
            return "storage-type";
        }

        if (name.startsWith("storage.modifier")) {
            return "storage-modifier";
        }

        if (name.startsWith("constant.numeric")) {
            return "constant-numeric";
        }

        if (name.startsWith("constant.language")) {
            return "constant-language";
        }

        if (name.startsWith("constant.character.escape")) {
            return "constant-character-escape";
        }

        if (name.startsWith("constant.character")) {
            return "constant-character";
        }

        if (name.startsWith("constant.other")) {
            return "constant-other";
        }

        if (name.startsWith("string.quoted.docstring")) {
            return "comment-documentation";
        }

        if (name.startsWith("string")) {
            return "string";
        }

        if (name.startsWith("comment")) {
            return "comment";
        }

        if (name.startsWith("entity.name.function")) {
            return "entity-name-function";
        }

        if (name.startsWith("entity.name.class")) {
            return "entity-name-type";
        }

        if (name.startsWith("entity.name.type")) {
            return "entity-name-type";
        }

        if (name.startsWith("entity.name.exception")) {
            return "entity-name-exception";
        }

        if (name.startsWith("entity.name.namespace")) {
            return "entity-name-namespace";
        }

        if (name.startsWith("support.function")) {
            return "support-function";
        }

        if (name.startsWith("support.type")) {
            return "support-type";
        }

        if (name.startsWith("support.class")) {
            return "support-class";
        }

        if (name.startsWith("variable.language")) {
            return "variable-language";
        }

        if (name.startsWith("variable.parameter")) {
            return "variable";
        }

        if (name.startsWith("variable")) {
            return "variable";
        }

        if (name.startsWith("invalid.illegal")) {
            return "invalid-illegal";
        }

        if (name.startsWith("invalid")) {
            return "invalid";
        }

        if (name.startsWith("punctuation")) {
            return "punctuation";
        }
    }

    return null;
}