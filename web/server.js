// FieldPulse AI - Multi-Platform Tactical Triage Web Server
// Clean, secure pure Node.js static file server for PRoot ARM64, Localhost & Cloud environments
// Zero secrets, zero server-side AI keys, zero password proxies (all Auth & AI through Firebase client SDKs)

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = parseInt(process.env.PORT, 10) || 5000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'microphone=(self)',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' https://www.gstatic.com https://accounts.google.com https://www.google.com https://www.google.com/recaptcha/ https://www.recaptcha.net",
    "connect-src 'self' https://*.googleapis.com https://firebaseremoteconfig.googleapis.com https://*.firebaseio.com https://*.cloudfunctions.net https://www.google.com https://www.recaptcha.net https://accounts.google.com/gsi/",
    "frame-src 'self' https://accounts.google.com https://www.google.com https://recaptcha.google.com https://www.recaptcha.net https://fieldpulse-093d.firebaseapp.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: https://*.googleusercontent.com https://www.gstatic.com",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'"
  ].join('; ')
};

function sendJson(res, statusCode, data) {
  const jsonStr = JSON.stringify(data);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(jsonStr)
  });
  res.end(jsonStr);
}

function serveStaticFile(req, res, filePath) {
  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Single-page application fallback for navigation routes
      const fallbackPath = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(fallbackPath, (fallbackErr, content) => {
        if (fallbackErr) {
          res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
          return res.end('404 Not Found');
        }
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': Buffer.byteLength(content)
        });
        res.end(content);
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    // Cache control: service worker and app.js network-first / no-cache
    const isCode = ext === '.js' || ext === '.mjs' || ext === '.html' || ext === '.json';
    const cacheControl = isCode ? 'no-cache, must-revalidate' : 'public, max-age=86400';

    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': cacheControl
    });

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = decodeURIComponent(parsedUrl.pathname);

  // Security: Reject path traversal
  const safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
  let filePath = path.join(PUBLIC_DIR, safePath === '/' ? 'index.html' : safePath);

  // Ensure filePath stays within PUBLIC_DIR
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('403 Forbidden');
  }

  // Health check endpoint
  if (pathname === '/health' || pathname === '/api/status') {
    return sendJson(res, 200, {
      status: 'ok',
      service: 'FieldPulse AI Multi-Platform Static Server',
      version: '3.1.0',
      hybridEngine: 'Firebase AI Logic (Client-Side Gemini Nano + Cloud Gemini 3.8 Flash / 3.5 Flash Lite)',
      architecture: '#BuildHybridAI Standards Compliant',
      timestamp: new Date().toISOString()
    });
  }

  // Pure static file serving
  serveStaticFile(req, res, filePath);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`FieldPulse Multi-Platform server running at http://localhost:${PORT}`);
  console.log(`Serving static files from: ${PUBLIC_DIR}`);
  console.log(`All AI and Auth handled client-side via Firebase AI Logic and Firebase Auth SDKs.`);
});
