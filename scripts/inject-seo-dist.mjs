/**
 * Post-build: inject page-specific SEO meta tags into dist HTML files.
 * Creates dist/{about,services,contact,blog}/index.html for view-source per route.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSeoMetaHtml, injectSeoIntoHtml, SEO_DIST_ROUTES } from '../shared/seoMetaCore.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const distDir = path.join(root, 'dist');
const distIndex = path.join(distDir, 'index.html');

const apiOrigin = (process.env.VITE_DEV_API_ORIGIN || process.env.VITE_API_BASE_URL?.replace(/\/api$/, '') || 'http://127.0.0.1:8001').replace(/\/+$/, '');
const frontendOrigin = (process.env.VITE_FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');

async function fetchSeo(pageKey) {
  const res = await fetch(`${apiOrigin}/api/seo/${encodeURIComponent(pageKey)}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  return res.json();
}

async function writeSeoHtml(baseHtml, targetPath, pageKey) {
  let seo = null;
  try {
    seo = await fetchSeo(pageKey);
  } catch {
    /* defaults */
  }
  const metaHtml = buildSeoMetaHtml(seo, { pageKey, origin: frontendOrigin });
  const out = injectSeoIntoHtml(baseHtml, metaHtml);
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, out, 'utf8');
}

async function main() {
  let baseHtml;
  try {
    baseHtml = await fs.readFile(distIndex, 'utf8');
  } catch {
    console.warn('[inject-seo-dist] dist/index.html not found — skip');
    return;
  }

  for (const route of SEO_DIST_ROUTES) {
    const target = route.dir
      ? path.join(distDir, route.dir, 'index.html')
      : distIndex;
    await writeSeoHtml(baseHtml, target, route.pageKey);
    console.log(`[inject-seo-dist] SEO injected: ${route.dir || '/'} → ${route.pageKey}`);
  }
}

main().catch((e) => {
  console.error('[inject-seo-dist] failed:', e);
  process.exit(1);
});
