// Builds the site into dist/ for Cloudflare Pages (build command: npm run build).
// Only files the browser needs are copied: the HTML pages and the assets, css and js folders.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
const folders = ['assets', 'css', 'js'];

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist);

for (const file of fs.readdirSync(root)) {
    // _headers: Cloudflare security headers. manifest + sw.js: installable app (PWA).
    if (file.endsWith('.html') || ['_headers', 'manifest.webmanifest', 'sw.js'].includes(file)) {
        fs.copyFileSync(path.join(root, file), path.join(dist, file));
    }
}

for (const folder of folders) {
    fs.cpSync(path.join(root, folder), path.join(dist, folder), { recursive: true });
}

// css/input.css is the Tailwind source, not needed on the site
fs.rmSync(path.join(dist, 'css', 'input.css'), { force: true });

console.log('Built dist/ with', fs.readdirSync(dist).join(', '));
