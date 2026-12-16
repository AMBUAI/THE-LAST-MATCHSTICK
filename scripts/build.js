const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const FILES_TO_COPY = [
  'index.html',
  'styles.css'
];

const DIRS_TO_COPY = [
  'js',
  'icons'
];

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function assertAssetReferences(html) {
  const attrRegex = /(?:src|href)=["'](\/[^"']+)["']/g;
  let match;
  while ((match = attrRegex.exec(html)) !== null) {
    const rel = match[1].replace(/^\/+/, '');
    const target = path.join(DIST, rel);
    if (!fs.existsSync(target)) {
      throw new Error(`Missing asset referenced in index.html: ${match[1]}`);
    }
  }
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

for (const file of FILES_TO_COPY) {
  const src = path.join(ROOT, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required file: ${file}`);
  }
  fs.copyFileSync(src, path.join(DIST, file));
}

for (const dir of DIRS_TO_COPY) {
  const src = path.join(ROOT, dir);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required directory: ${dir}`);
  }
  copyDir(src, path.join(DIST, dir));
}

const indexHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
assertAssetReferences(indexHtml);

if (indexHtml.includes('serviceWorker') || indexHtml.includes('manifest.json')) {
  throw new Error('PWA references unexpectedly remain in built index.html');
}

console.log('Production build complete -> dist/');
