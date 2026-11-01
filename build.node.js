const fs = require("node:fs/promises");
const path = require("node:path");
const { spawn } = require("node:child_process");

async function directory(root, name, create = false) {
    const target = path.resolve(root, name);
    if (path.dirname(target) !== root || target === root) throw new Error("Build target must be a direct project child.");
    if (create) await fs.mkdir(target, { recursive: true });
    const stat = await fs.lstat(target);
    if (!stat.isDirectory() || stat.isSymbolicLink() || await fs.realpath(target) !== target) throw new Error("Refusing linked build directory: " + target);
    return target;
}
async function entries(directory) { return (await fs.readdir(directory)).filter(name => name !== ".git"); }
async function clear(root, target) {
    // Recheck resolved paths immediately before recursive removal. Never remove a worktree's .git.
    await directory(root, path.basename(target));
    for (const name of await entries(target)) await fs.rm(path.join(target, name), { recursive: true, force: true });
}
async function copyContents(from, to) {
    for (const name of await entries(from)) await fs.cp(path.join(from, name), path.join(to, name), { recursive: true, dereference: false, verbatimSymlinks: true });
}
async function runBuild(root, compile) {
    root = await fs.realpath(root);
    // CRA empties its output directory. Reject a linked build path before invoking it.
    await directory(root, "build", true);
    // No change to the deployed worktree until compilation and output validation succeed.
    await compile();
    const source = await directory(root, "build");
    await fs.access(path.join(source, "index.html"));
    const target = await directory(root, "dist", true);
    const backup = await fs.mkdtemp(path.join(root, ".dist-backup-"));
    await copyContents(target, backup);
    try {
        await clear(root, target); await copyContents(source, target);
    } catch (error) {
        try { await clear(root, target); await copyContents(backup, target); }
        catch (rollback) { throw new Error("Publish and rollback failed. Previous output is retained at " + backup, { cause: rollback }); }
        throw new Error("Publish failed; previous output restored. Backup retained at " + backup, { cause: error });
    }
    await directory(root, path.basename(backup));
    await fs.rm(backup, { recursive: true });
}
function compile() {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [require.resolve("@craco/craco/dist/bin/craco.js"), "build"], {
            cwd: __dirname, stdio: "inherit", env: { ...process.env, BUILD_PATH: "build" },
        });
        child.on("error", reject);
        child.on("exit", code => code === 0 ? resolve() : reject(new Error("Production build failed (exit " + code + ").")));
    });
}
if (require.main === module) runBuild(__dirname, compile).then(() => {
    console.log("Build copied to dist; its Git worktree is preserved. No commit or push was performed.");
}).catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { runBuild };
