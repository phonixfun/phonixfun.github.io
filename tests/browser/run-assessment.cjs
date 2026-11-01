// Build with npm run build:check first, then node tests/browser/run-assessment.cjs.
// Port 3002 has separate browser storage from the user's development sessions on port 3000.
process.env.NODE_ENV = 'test';
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const webpack = require('webpack');
const root = path.resolve(__dirname, '../..');
const build = path.join(root, 'build');
const output = path.join(root, 'node_modules/.cache/phonix-fun-assessment');
fs.mkdirSync(output, { recursive: true });
webpack({ mode: 'development', devtool: false, entry: path.join(__dirname, 'assessment-fixture.ts'),
    output: { path: output, filename: 'fixture.js' }, resolve: { extensions: ['.ts', '.tsx', '.js'] },
    module: { rules: [{ test: /\.tsx?$/, exclude: /node_modules/, use: { loader: require.resolve('babel-loader'), options: { presets: [require.resolve('babel-preset-react-app')] } } }] },
}, (error, stats) => {
    if (error || stats.hasErrors()) { console.error(error || stats.toString({ all: false, errors: true })); process.exitCode = 1; return; }
    const html = '<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width"><title>Phase 3 assessment fixture</title><style>body{font:18px system-ui;max-width:900px;padding:30px}button,a{display:block;padding:12px}p{white-space:pre-wrap}</style><h1>Isolated assessment fixture</h1><p>This port uses separate local storage. Creates synthetic names and silent WAVs, without a microphone.</p><button id="create">Create synthetic assessment</button><p id="status">Ready</p><a href="/">Open production assessment UI</a><script src="/__fixture.js"></script></html>';
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
    http.createServer((req, res) => {
        let pathname;
        try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1:3002').pathname); } catch { res.writeHead(400).end(); return; }
        if (pathname === '/__fixture') { res.setHeader('Content-Type', 'text/html'); res.end(html); return; }
        let file = pathname === '/__fixture.js' ? path.join(output, 'fixture.js') : path.resolve(build, '.' + (pathname === '/' ? '/index.html' : pathname));
        if (pathname !== '/__fixture.js' && !file.startsWith(build + path.sep)) { res.writeHead(403).end(); return; }
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404).end('Build the application first.'); return; }
        res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream'); res.setHeader('Cache-Control', 'no-store');
        const stream = fs.createReadStream(file); stream.on('error', () => { res.statusCode = 500; res.end(); }); stream.pipe(res);
    }).listen(3002, '127.0.0.1', () => console.log('Phase 3 fixture: http://127.0.0.1:3002/__fixture'));
});
