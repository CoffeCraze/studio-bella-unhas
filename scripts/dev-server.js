/* ============================================================
   Studio Bella Unhas — scripts/dev-server.js
   Servidor local de desenvolvimento: entrega os arquivos
   estáticos e a API /api/agenda usando armazenamento em memória
   (mesmas regras do servidor de produção).
   Uso: npm run dev  →  http://localhost:4173
   ============================================================ */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 4173;

// Garante que a API use o armazenamento em memória (sem tocar no Blob de produção)
process.env.AGENDA_STORAGE = 'memory';
const apiHandler = require('../api/agenda.js');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

function sendJson(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
  const filePath = path.resolve(ROOT, '.' + rel);
  if (!filePath.startsWith(ROOT + path.sep) && filePath !== ROOT) {
    return sendJson(res, 403, { ok: false, error: 'Acesso negado.' });
  }
  // Não expõe código do servidor, testes ou dependências
  const blocked = ['/api/', '/lib/', '/scripts/', '/tests/', '/node_modules/', '/.git/', '/.vercel/', '/.env'];
  if (blocked.some(function (b) { return rel.startsWith(b) || rel === b.slice(0, -1); })) {
    return sendJson(res, 404, { ok: false, error: 'Não encontrado.' });
  }
  fs.stat(filePath, function (err, stat) {
    if (err || !stat.isFile()) return sendJson(res, 404, { ok: false, error: 'Não encontrado.' });
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(filePath).pipe(res);
  });
}

function handleRequest(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/agenda') {
    const chunks = [];
    let size = 0;
    req.on('data', function (c) {
      size += c.length;
      if (size > 64 * 1024) { req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', function () {
      if (chunks.length) req.body = Buffer.concat(chunks).toString('utf8');
      Promise.resolve(apiHandler(req, res)).catch(function (e) {
        console.error(e);
        if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'Erro interno.' });
      });
    });
    return;
  }
  serveStatic(req, res, url.pathname);
}

function createAppServer() {
  return http.createServer(handleRequest);
}

if (require.main === module) {
  createAppServer().listen(PORT, '127.0.0.1', function () {
    console.log('Studio Bella Unhas (dev) em http://localhost:' + PORT);
  });
}

module.exports = { createAppServer: createAppServer, PORT: PORT };
