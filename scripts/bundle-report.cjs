const fs = require("node:fs");
const path = require("node:path");
const { gzipSync } = require("node:zlib");
const root = path.join(__dirname, "..", "build");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "asset-manifest.json")));
const entry = new Set(manifest.entrypoints);
const rows = Object.values(manifest.files).filter(file => /\.js$/.test(file)).map(url => {
    const relative = "static/js/" + path.basename(url);
    const data = fs.readFileSync(path.join(root, relative));
    return { file: relative, bytes: data.length, gzipBytes: gzipSync(data).length, entry: entry.has(relative) };
}).sort((a,b) => b.gzipBytes - a.gzipBytes);
console.log(JSON.stringify({ measuredAt: new Date().toISOString(), entryGzipBytes: rows.filter(row=>row.entry).reduce((sum,row)=>sum+row.gzipBytes,0), totalJsGzipBytes: rows.reduce((sum,row)=>sum+row.gzipBytes,0), chunks: rows }, null, 2));
