const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const root = path.resolve(__dirname, "..");
const localeDir = path.join(root, "src/data/locales");
const errors = [];
const placeholders = text => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]))].sort();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function readCatalog(file) {
    const source = fs.readFileSync(file, "utf8"), ast = ts.parseJsonText(file, source), seen = new Set();
    function visit(node) {
        if (ts.isPropertyAssignment(node)) {
            const key = node.name.text;
            if (seen.has(key)) errors.push(`${file}: duplicate key ${key}`);
            seen.add(key);
        }
        ts.forEachChild(node, visit);
    }
    visit(ast);
    const catalog = JSON.parse(source);
    for (const [key, value] of Object.entries(catalog)) {
        if (!/^[a-z]+(?:\.[a-z][a-zA-Z0-9]*)+$/.test(key)) errors.push(`${file}: use short English namespaced keys: ${key}`);
        if (typeof value !== "string" || !value.trim()) errors.push(`${file}: ${key} must contain text`);
        else if (/[{}]/.test(value.replace(/\{[a-z][a-zA-Z0-9]*\}/g, ""))) errors.push(`${file}: malformed named placeholder in ${key}`);
    }
    return catalog;
}
const base = readCatalog(path.join(localeDir, "id.json"));
for (const file of fs.readdirSync(localeDir).filter(name => name.endsWith(".json") && name !== "id.json")) {
    const catalog = readCatalog(path.join(localeDir, file));
    for (const key of Object.keys(base)) {
        if (!Object.hasOwn(catalog, key)) errors.push(`${file}: missing ${key}`);
        else if (typeof catalog[key] === "string" && !same(placeholders(base[key]), placeholders(catalog[key]))) errors.push(`${file}: placeholder mismatch for ${key}`);
    }
    for (const key of Object.keys(catalog)) if (!Object.hasOwn(base, key)) errors.push(`${file}: unknown ${key}`);
}

const used = new Set();
// HtmlWebpackPlugin injects escaped catalog values before the browser loads JavaScript.
const html = fs.readFileSync(path.join(root, "public/index.html"), "utf8");
for (const [, key] of html.matchAll(/<%-\s*require\("\.\.\/src\/data\/locales\/id\.json"\)\["([^"]+)"\]\s*%>/g)) {
    if (!Object.hasOwn(base, key)) errors.push(`public/index.html: unknown key ${key}`);
    used.add(key);
}
function inspect(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) { if (entry.name !== "locales") inspect(file); continue; }
        if (!/\.tsx?$/.test(file) || /\.test\./.test(file)) continue;
        const ast = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
        const location = node => `${path.relative(root, file)}:${ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1}`;
        function visit(node) {
            if (ts.isStringLiteral(node) && Object.hasOwn(base, node.text)) used.add(node.text);
            if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "t" && node.arguments[0]) {
                const key = node.arguments[0];
                const keys = ts.isStringLiteral(key) ? [key.text] : ts.isConditionalExpression(key) && ts.isStringLiteral(key.whenTrue) && ts.isStringLiteral(key.whenFalse) ? [key.whenTrue.text, key.whenFalse.text] : [];
                for (const name of keys) {
                    if (!Object.hasOwn(base, name)) { errors.push(`${location(node)}: unknown key ${name}`); continue; }
                    const values = node.arguments[1];
                    if (values && !ts.isObjectLiteralExpression(values)) continue;
                    const supplied = values ? values.properties.map(prop => prop.name?.getText(ast)).sort() : [];
                    if (!same(placeholders(base[name]), supplied)) errors.push(`${location(node)}: ${name} expects {${placeholders(base[name]).join(", ")}}, received {${supplied.join(", ")}}`);
                }
            }
            // Names/brand identity and deliberate symbols are the only raw JSX text.
            if (ts.isJsxText(node) && /[A-Za-z]/.test(node.text) && !["Depi Prihamdani", "Kronoxis", "Acesteels"].includes(node.text.trim())) errors.push(`${location(node)}: move visible text into the catalog: ${node.text.trim()}`);
            if (ts.isJsxAttribute(node) && ["title", "placeholder", "aria-label", "alt"].includes(node.name.getText(ast)) && node.initializer && ts.isStringLiteral(node.initializer) && /[A-Za-z]/.test(node.initializer.text)) errors.push(`${location(node)}: translate ${node.name.getText(ast)}`);
            ts.forEachChild(node, visit);
        }
        visit(ast);
    }
}
inspect(path.join(root, "src"));
for (const key of Object.keys(base)) if (!used.has(key)) errors.push(`id.json: unused key ${key}`);
if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; }
else console.log(`Translation check passed: ${Object.keys(base).length} keys, matching placeholders, no raw UI copy.`);
