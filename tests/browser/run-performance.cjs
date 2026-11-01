// Isolated, minified production benchmark. Never served by the application build.
process.env.NODE_ENV = "production";
const fs = require("node:fs"), path = require("node:path"), http = require("node:http");
const webpack = require("webpack"), TerserPlugin = require("terser-webpack-plugin");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "../..");
const label = process.argv[2] || "candidate";
if (!/^[a-z0-9-]+$/.test(label)) throw Error("Use a simple benchmark label.");
const port = Number(process.argv[3] || 3003);
const output = path.join(root, "node_modules/.cache/phase5-" + label);
const aliases = Object.fromEntries(Object.entries(require("../../tsconfig.paths.json").compilerOptions.paths).map(([k,v]) => [k.replace("/*",""), path.resolve(root,v[0].replace("/*",""))]));
const revision = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
fs.mkdirSync(output, { recursive: true });
webpack({
    mode: "production", devtool: false, entry: path.join(__dirname, "performance.tsx"),
    output: { path: output, filename: "benchmark.js", publicPath: "/bench/" },
    resolve: { extensions: [".ts", ".tsx", ".js"], alias: aliases },
    plugins: [new webpack.DefinePlugin({ "process.env.PUBLIC_URL": JSON.stringify(""), "__BENCH_LABEL__": JSON.stringify(label), "__BENCH_REVISION__": JSON.stringify(revision) })],
    optimization: { minimizer: [new TerserPlugin({ parallel: false })] },
    module: { rules: [
        { test: /\.tsx?$/, exclude: /node_modules/, use: { loader: require.resolve("babel-loader"), options: { presets: [[require.resolve("babel-preset-react-app"), { runtime: "automatic" }]] } } },
        { test: /\.css$/, use: [require.resolve("style-loader"), { loader: require.resolve("css-loader"), options: { modules: { auto: true } } }] },
    ] },
}, (error, stats) => {
    if (error || stats.hasErrors()) { console.error(error || stats.toString({all:false,errors:true})); process.exitCode=1; return; }
    console.log("Production benchmark compiled: " + label);
    const html = '<!doctype html><html lang="id"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Phonix Fun performance fixture</title><style>body{margin:0}#benchmark-controls{position:fixed;z-index:1000;top:0;right:0;background:#fff;color:#111;max-width:420px;max-height:45vh;overflow:auto;padding:8px;font:13px system-ui}#benchmark-controls *{font:inherit}#benchmark-controls button{padding:8px}#output{white-space:pre-wrap}#benchmark-controls summary{cursor:pointer}</style><div id="root"></div><aside id="benchmark-controls"><button id="run">Run measurements</button><button id="board">Show comparison board</button><p id="status">Synthetic data only. No microphone.</p><details><summary>Results JSON</summary><pre id="output"></pre></details></aside><script src="/bench/benchmark.js"></script></html>';
    const mime={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".glb":"model/gltf-binary",".wasm":"application/wasm"};
    http.createServer((req,res)=>{
        const url=new URL(req.url,"http://127.0.0.1");
        if(url.pathname==="/"){res.setHeader("Content-Type",mime[".html"]);res.end(html);return;}
        const base=url.pathname.startsWith("/bench/")?output:path.join(root,"public");
        const relative=url.pathname.startsWith("/bench/")?url.pathname.slice(7):url.pathname.slice(1);
        let file; try{file=path.resolve(base,decodeURIComponent(relative));}catch{res.writeHead(400).end();return;}
        if(!file.startsWith(base+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
        res.setHeader("Content-Type",mime[path.extname(file)]||"application/octet-stream");
        res.setHeader("Cache-Control","no-store");fs.createReadStream(file).pipe(res);
    }).listen(port,"127.0.0.1",()=>console.log("Benchmark: http://127.0.0.1:"+port+"/"));
});
