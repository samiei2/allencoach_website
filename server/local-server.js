#!/usr/bin/env node
'use strict';

/**
 * Zero-dependency static file + quote-API server for local development and
 * for nginx-fronted deployments (nginx reverse-proxies /api/ to this
 * process and/or serves dist/ directly — see nginx/nuvio.conf).
 *
 * Usage:
 *   node build.js && node server/local-server.js
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { handleQuoteRequest } = require('../lib/quote-handler');

const PORT = process.env.PORT || 4000;
const DIST_DIR = path.join(__dirname, '..', 'dist');

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.ico': 'image/x-icon',
    '.xml': 'application/xml',
    '.txt': 'text/plain; charset=utf-8',
    '.webmanifest': 'application/manifest+json',
};

function sendJson(res, status, data) {
    const body = JSON.stringify(data);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
    });
    res.end(body);
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        let data = '';
        req.on('data', (chunk) => {
            data += chunk;
            if (data.length > 1e6) {
                reject(new Error('Payload too large'));
                req.destroy();
            }
        });
        req.on('end', () => resolve(data));
        req.on('error', reject);
    });
}

async function handleApi(req, res) {
    if (req.url === '/api/quote' && req.method === 'POST') {
        try {
            const raw = await readBody(req);
            const payload = raw ? JSON.parse(raw) : {};
            const result = await handleQuoteRequest(payload, { persistLocally: true });
            sendJson(res, result.ok ? 200 : result.status || 400, result);
        } catch (err) {
            sendJson(res, 400, { ok: false, error: 'Invalid request' });
        }
        return true;
    }
    return false;
}

function safeJoin(base, requestPath) {
    const resolved = path.join(base, requestPath);
    if (!resolved.startsWith(base)) return null;
    return resolved;
}

function streamFile(res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
}

function serve404(res) {
    const notFoundPath = path.join(DIST_DIR, '404.html');
    fs.stat(notFoundPath, (err, stat) => {
        if (!err && stat.isFile()) {
            res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
            fs.createReadStream(notFoundPath).pipe(res);
        } else {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('Not found');
        }
    });
}

function serveStatic(req, res) {
    const urlPath = decodeURIComponent(req.url.split('?')[0]);
    const requestPath = urlPath === '/' ? '/index.html' : urlPath;
    const filePath = safeJoin(DIST_DIR, requestPath);

    if (!filePath) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
    }

    fs.stat(filePath, (err, stat) => {
        if (!err && stat.isFile()) {
            streamFile(res, filePath);
            return;
        }
        // Support clean URLs, e.g. /services -> services.html
        const htmlPath = `${filePath}.html`;
        fs.stat(htmlPath, (err2, stat2) => {
            if (!err2 && stat2.isFile()) {
                streamFile(res, htmlPath);
            } else {
                serve404(res);
            }
        });
    });
}

const server = http.createServer(async (req, res) => {
    const handled = await handleApi(req, res);
    if (!handled) serveStatic(req, res);
});

server.listen(PORT, () => {
    if (!fs.existsSync(DIST_DIR)) {
        console.warn(`Warning: ${DIST_DIR} does not exist yet. Run "node build.js" first.`);
    }
    console.log(`Nuvio site running at http://localhost:${PORT}`);
    console.log(`Serving static files from ${DIST_DIR}`);
});
