/**
 * Post-build: copy dynamic sitemap.xml and robots.txt from Laravel into dist/.
 * Requires backend running (or falls back to generated defaults).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(path.resolve(__dirname, '..'), 'dist');

const apiOrigin = (process.env.VITE_DEV_API_ORIGIN || process.env.VITE_API_BASE_URL?.replace(/\/api$/, '') || 'http://127.0.0.1:8001').replace(/\/+$/, '');
const frontendOrigin = (process.env.VITE_FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');

function fallbackSitemap() {
  const pages = ['/', '/about', '/services', '/contact', '/blog'];
  const now = new Date().toISOString();
  const urls = pages.map((p) => `  <url>
    <loc>${frontendOrigin}${p === '/' ? '/' : p}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${p === '/' ? '1.0' : '0.8'}</priority>
  </url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

function fallbackRobots() {
  return `User-agent: *
Allow: /
Disallow: /admin
Disallow: /admin-login

Sitemap: ${frontendOrigin}/sitemap.xml
`;
}

async function fetchOrFallback(file, fallback) {
  try {
    const res = await fetch(`${apiOrigin}/${file}`, { headers: { Accept: '*/*' } });
    if (res.ok) return await res.text();
  } catch {
    /* backend offline */
  }
  console.warn(`[fetch-sitemap-dist] API unavailable — using fallback for ${file}`);
  return fallback();
}

async function main() {
  try {
    await fs.access(distDir);
  } catch {
    console.warn('[fetch-sitemap-dist] dist/ not found — skip');
    return;
  }

  const sitemap = await fetchOrFallback('sitemap.xml', fallbackSitemap);
  const robots = await fetchOrFallback('robots.txt', fallbackRobots);

  await fs.writeFile(path.join(distDir, 'sitemap.xml'), sitemap, 'utf8');
  await fs.writeFile(path.join(distDir, 'robots.txt'), robots, 'utf8');
  console.log('[fetch-sitemap-dist] wrote dist/sitemap.xml and dist/robots.txt');
}

main().catch((e) => {
  console.error('[fetch-sitemap-dist] failed:', e);
  process.exit(1);
});
