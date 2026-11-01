// Isolated production smoke-test server. No fault controls are included in the application build.
process.env.NODE_ENV = "test";
const fs = require("node:fs"), path = require("node:path"), http = require("node:http"), webpack = require("webpack");
const root = path.resolve(__dirname, "../.."), build = path.join(root, "build"), output = path.join(root, "node_modules/.cache/phonix-phase4");
fs.mkdirSync(output, { recursive: true });
webpack({ mode: "development", devtool: false, entry: path.join(__dirname, "assessment-fixture.ts"), output: { path: output, filename: "fixture.js" },
 resolve: { extensions: [".ts", ".tsx", ".js"] }, module: { rules: [{ test: /\.tsx?$/, exclude: /node_modules/, use: { loader: require.resolve("babel-loader"), options: { presets: [require.resolve("babel-preset-react-app")] } } }] },
}, (error, stats) => {
 if(error || stats.hasErrors()) { console.error(error || stats.toString({ all: false, errors: true })); process.exitCode=1; return; }
 let fault = "";
 const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Phase 4 isolated fixture</title>
 <style>body{font:18px system-ui;max-width:800px;padding:24px}button,a{display:block;margin:12px 0;padding:12px}</style>
 <h1>Phase 4 isolated fixture</h1><p>Synthetic names and silent WAVs on port 3002; no microphone or user sessions.</p>
 <button id="create">Create synthetic assessment</button><p id="status">Ready</p>
 <button data-fault="GameBoard.glb">Block board model</button><button data-fault="T_Wood_A.png">Block wood texture</button><button data-fault="">Restore assets</button>
 <p id="fault">No fault</p><a href="/">Open production app</a><script src="/__fixture.js"></script>
 <script>document.querySelectorAll('[data-fault]').forEach(button=>button.onclick=async()=>{await fetch('/__fault?name='+encodeURIComponent(button.dataset.fault));document.querySelector('#fault').textContent=button.dataset.fault||'Assets restored';});</script></html>`;
 const mime={".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".glb":"model/gltf-binary",".wasm":"application/wasm"};
 http.createServer((req,res)=>{
  const url=new URL(req.url,"http://127.0.0.1:3002");
  if(url.pathname==="/__fixture"){res.setHeader("Content-Type","text/html; charset=utf-8");res.end(html);return;}
  if(url.pathname==="/__fault"){const value=url.searchParams.get("name");if(!["GameBoard.glb","T_Wood_A.png",""].includes(value)){res.writeHead(400).end();return;}fault=value;res.end("OK");return;}
  let pathname;try{pathname=decodeURIComponent(url.pathname);}catch{res.writeHead(400).end();return;}
  if(fault && pathname.endsWith("/"+fault)){res.writeHead(503).end("Simulated asset failure");return;}
  const file=pathname==="/__fixture.js"?path.join(output,"fixture.js"):path.resolve(build,"."+(pathname==="/"?"/index.html":pathname));
  if(pathname!=="/__fixture.js"&&!file.startsWith(build+path.sep)){res.writeHead(403).end();return;}
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
  res.setHeader("Content-Type",mime[path.extname(file)]||"application/octet-stream");res.setHeader("Cache-Control","no-store");fs.createReadStream(file).pipe(res);
 }).listen(3002,"127.0.0.1",()=>console.log("Phase 4 fixture: http://127.0.0.1:3002/__fixture"));
});

