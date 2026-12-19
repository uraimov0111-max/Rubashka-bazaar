import http from 'node:http';
import { Readable } from 'node:stream';
import worker from './dist/server/index.js';

const host = '127.0.0.1';
const port = Number(process.env.LIBOS_PORT || 4173);
const origin = 'http://' + host + ':' + port;
// Windows demo runs offline; no credentials or external AI calls.
const demoEnv = Object.freeze({});
const allowedHosts = new Set([host + ':' + port, 'localhost:' + port]);
const server = http.createServer(async (req, res) => {
  try {
    if (!allowedHosts.has(req.headers.host) || !req.url?.startsWith('/') || req.url.startsWith('//')) {
      res.writeHead(400).end(); return;
    }
    const url = new URL(req.url, origin);
    if (url.origin !== origin) { res.writeHead(400).end(); return; }
    const options = { method: req.method, headers: req.headers };
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      options.body = Readable.toWeb(req);
      options.duplex = 'half';
    }
    const result = await worker.fetch(new Request(origin + url.pathname + url.search, options), demoEnv);
    res.writeHead(result.status, Object.fromEntries(result.headers));
    if (result.body) Readable.fromWeb(result.body).pipe(res);
    else res.end();
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});
server.listen(port, host, () => console.log('RUBASHKA: ' + origin));