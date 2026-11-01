// Run from the project root: node tests/browser/run-smoke.cjs
// Output stays in the ignored dependency cache; close with Ctrl+C after testing.
process.env.NODE_ENV = 'test';
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const webpack = require('webpack');
const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'node_modules/.cache/phonix-fun-smoke');
fs.mkdirSync(output, { recursive: true });
webpack({
    mode: 'development', devtool: false, entry: path.join(__dirname, 'recording-smoke.ts'),
    output: { path: output, filename: 'smoke.js' }, resolve: { extensions: ['.ts', '.tsx', '.js'] },
    module: { rules: [{ test: /\.tsx?$/, exclude: /node_modules/, use: { loader: require.resolve('babel-loader'), options: { presets: [require.resolve('babel-preset-react-app')] } } }] },
}, (error, stats) => {
    if (error || stats.hasErrors()) { console.error(error || stats.toString({ all: false, errors: true })); process.exitCode = 1; return; }
    const html = '<!doctype html><html lang="en"><meta charset="UTF-8"><title>Phonix Fun recording smoke test</title><style>body{font:18px system-ui;padding:30px;max-width:1000px}button{padding:14px}pre{white-space:pre-wrap}</style><h1>Recording and storage smoke test</h1><p>Uses generated audio and a separate test database. Does not access the microphone.</p><button id="run">Run 3s and 6s checks</button><p id="status">Ready</p><pre id="output"></pre><script src="/smoke.js"></script></html>';
    const server = http.createServer((req, res) => {
        if (req.url === '/smoke.js') {
            res.setHeader('Content-Type', 'text/javascript');
            const stream = fs.createReadStream(path.join(output, 'smoke.js'));
            stream.on('error', () => { res.statusCode = 404; res.end('Rebuild the smoke test.'); }); stream.pipe(res);
        }
        else { res.setHeader('Content-Type', 'text/html'); res.end(html); }
    });
    server.listen(3001, '127.0.0.1', () => console.log('Synthetic recording test: http://127.0.0.1:3001'));
});
