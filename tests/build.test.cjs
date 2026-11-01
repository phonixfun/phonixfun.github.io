const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs/promises"), os = require("node:os"), path = require("node:path");
const { runBuild } = require("../build.node.js");
async function fixture(t) {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "phonix-build-"));
    t.after(async () => { assert.equal(path.dirname(root), await fs.realpath(os.tmpdir())); assert.ok(path.basename(root).startsWith("phonix-build-")); await fs.rm(root, { recursive: true, force: true }); });
    await fs.mkdir(path.join(root, "dist")); await fs.mkdir(path.join(root, "build"));
    await fs.writeFile(path.join(root, "dist", ".git"), "gitdir: preserved-worktree");
    await fs.writeFile(path.join(root, "dist", "index.html"), "previous");
    await fs.writeFile(path.join(root, "dist", "old.js"), "previous asset");
    await fs.writeFile(path.join(root, "build", "index.html"), "replacement");
    return root;
}
test("a failed compilation leaves the previous dist and its Git metadata untouched", async t => {
    const root = await fixture(t);
    await assert.rejects(runBuild(root, async () => { throw new Error("compiler failed"); }), /compiler failed/);
    assert.equal(await fs.readFile(path.join(root, "dist", "index.html"), "utf8"), "previous");
    assert.equal(await fs.readFile(path.join(root, "dist", ".git"), "utf8"), "gitdir: preserved-worktree");
});
test("successful publishing replaces stale assets and preserves worktree metadata", async t => {
    const root = await fixture(t); await runBuild(root, async () => {});
    assert.equal(await fs.readFile(path.join(root, "dist", "index.html"), "utf8"), "replacement");
    assert.equal(await fs.readFile(path.join(root, "dist", ".git"), "utf8"), "gitdir: preserved-worktree");
    await assert.rejects(fs.access(path.join(root, "dist", "old.js")));
});
test("copy failure restores previous output and retains a rollback copy", async t => {
    const root = await fixture(t), original = fs.cp;
    let failed = false;
    t.mock.method(fs, "cp", async (from, to, options) => {
        if (!failed && from === path.join(root, "build", "index.html")) { failed = true; throw new Error("disk full"); }
        return original(from, to, options);
    });
    await assert.rejects(runBuild(root, async () => {}), /previous output restored/);
    assert.equal(await fs.readFile(path.join(root, "dist", "index.html"), "utf8"), "previous");
    assert.equal(await fs.readFile(path.join(root, "dist", "old.js"), "utf8"), "previous asset");
    assert.ok((await fs.readdir(root)).some(name=>name.startsWith(".dist-backup-")));
});
