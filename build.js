#!/usr/bin/env node
'use strict';

/**
 * Zero-dependency static site builder.
 *
 * Reads src/layout.html (the shared shell) and src/pages/*.html (content
 * fragments with a few leading `<!-- KEY: value -->` metadata comments),
 * stitches them together, and writes plain .html files to dist/. The
 * output is fully static, so it can be served as-is by Vercel, nginx, or
 * any other static file server — no server-side rendering at request time.
 */

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const PAGES_DIR = path.join(SRC, 'pages');
const LAYOUT_PATH = path.join(SRC, 'layout.html');
const DIST = path.join(ROOT, 'dist');

const NAV_ITEMS = [
  { key: 'home', href: '/', label: 'Home' },
  { key: 'services', href: '/services', label: 'Services' },
  { key: 'industries', href: '/industries', label: 'Industries' },
  { key: 'about', href: '/about', label: 'About' },
  { key: 'contact', href: '/contact', label: 'Contact' },
];

function rimraf(dir) {
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function parsePage(raw) {
  const meta = { title: '', description: '', nav: '' };
  const lines = raw.split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    const match = line.match(/^<!--\s*(TITLE|DESCRIPTION|NAV)\s*:\s*(.*?)\s*-->$/);
    if (match) {
      meta[match[1].toLowerCase()] = match[2];
      i++;
    } else if (line === '') {
      i++;
    } else {
      break;
    }
  }
  return { meta, content: lines.slice(i).join('\n') };
}

function buildNav(activeKey) {
  return NAV_ITEMS.map((item) => {
    const isActive = item.key === activeKey;
    const cls = isActive ? ' class="active"' : '';
    const aria = isActive ? ' aria-current="page"' : '';
    return `<li><a href="${item.href}"${cls}${aria}>${item.label}</a></li>`;
  }).join('\n            ');
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function build() {
  if (!fs.existsSync(LAYOUT_PATH)) {
    throw new Error(`Missing layout file: ${LAYOUT_PATH}`);
  }

  rimraf(DIST);
  fs.mkdirSync(DIST, { recursive: true });

  const layout = fs.readFileSync(LAYOUT_PATH, 'utf8');
  const pageFiles = fs
    .readdirSync(PAGES_DIR)
    .filter((f) => f.endsWith('.html'))
    .sort();

  for (const file of pageFiles) {
    const raw = fs.readFileSync(path.join(PAGES_DIR, file), 'utf8');
    const { meta, content } = parsePage(raw);
    const html = layout
      .split('{{TITLE}}').join(escapeHtml(meta.title || 'Nuvio'))
      .split('{{DESCRIPTION}}').join(escapeHtml(meta.description || ''))
      .split('{{NAV}}').join(buildNav(meta.nav))
      .split('{{CONTENT}}').join(content)
      .split('{{YEAR}}').join(String(new Date().getFullYear()));
    fs.writeFileSync(path.join(DIST, file), html);
  }

  const assetsDir = path.join(SRC, 'assets');
  if (fs.existsSync(assetsDir)) {
    copyDir(assetsDir, path.join(DIST, 'assets'));
  }

  const staticDir = path.join(SRC, 'static');
  if (fs.existsSync(staticDir)) {
    for (const entry of fs.readdirSync(staticDir)) {
      fs.copyFileSync(path.join(staticDir, entry), path.join(DIST, entry));
    }
  }

  console.log(`Built ${pageFiles.length} pages into ${path.relative(ROOT, DIST)}/`);
}

build();
