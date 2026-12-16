const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8'
};

function sendFile(res, filePath, statusCode = 200) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(statusCode, { 'Content-Type': contentType });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    res.end();
    return;
  }

  const reqPath = (req.url || '/').split('?')[0];
  let safePath;
  try {
    safePath = decodeURIComponent(reqPath);
  } catch {
    res.writeHead(400);
    res.end();
    return;
  }

  if (safePath === '/' || safePath === '/index.html') {
    sendFile(res, path.join(ROOT_DIR, 'index.html'));
    return;
  }

  if (safePath === '/styles.css') {
    sendFile(res, path.join(ROOT_DIR, 'styles.css'));
    return;
  }

  if (safePath.startsWith('/js/') || safePath.startsWith('/icons/')) {
    const resolved = path.resolve(ROOT_DIR, '.' + safePath);
    const allowedDir = path.resolve(ROOT_DIR, safePath.startsWith('/js/') ? 'js' : 'icons') + path.sep;
    if (!resolved.startsWith(allowedDir)) {
      res.writeHead(403);
      res.end();
      return;
    }
    fs.stat(resolved, (err, stats) => {
      if (err || !stats.isFile()) {
        res.writeHead(404);
        res.end();
        return;
      }
      sendFile(res, resolved);
    });
    return;
  }

  if (path.extname(safePath)) {
    res.writeHead(404);
    res.end();
    return;
  }

  sendFile(res, path.join(ROOT_DIR, 'index.html'));
});

server.listen(PORT, HOST, () => {
  console.log(`The Last Matchstick listening on http://${HOST}:${PORT}`);
});
