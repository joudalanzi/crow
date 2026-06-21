import { buildSeoMetaHtml, injectSeoIntoHtml, resolveSeoPageKey } from '../shared/seoMetaCore.mjs';

const HTML_ROUTE_PREFIXES = ['/', '/about', '/services', '/contact', '/why-us', '/blog'];

function isSpaHtmlRequest(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (HTML_ROUTE_PREFIXES.includes(path)) return true;
  if (/^\/blog\/[^/]+$/.test(path)) return true;
  if (path.includes('.') && !path.endsWith('.html')) return false;
  return false;
}

/**
 * Injects SEO meta tags into index.html at request time (dev) so view-source matches page_key.
 */
export function seoInjectPlugin(options = {}) {
  const apiOrigin = (options.apiOrigin || 'http://127.0.0.1:8001').replace(/\/+$/, '');
  const frontendOrigin = (options.frontendOrigin || 'http://localhost:5173').replace(/\/+$/, '');
  let isBuild = false;

  async function fetchSeo(pageKey) {
    try {
      const res = await fetch(`${apiOrigin}/api/seo/${encodeURIComponent(pageKey)}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      return res.json();
    } catch {
      return null;
    }
  }

  function resolvePageKeyFromUrl(rawUrl) {
    const pathname = String(rawUrl || '/').split('?')[0];
    return resolveSeoPageKey(pathname);
  }

  async function injectForUrl(rawUrl, html) {
    const pageKey = resolvePageKeyFromUrl(rawUrl);
    const seo = await fetchSeo(pageKey);
    const metaHtml = buildSeoMetaHtml(seo, { pageKey, origin: frontendOrigin });
    return injectSeoIntoHtml(html, metaHtml);
  }

  return {
    name: 'vite-plugin-seo-inject',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    transformIndexHtml: {
      order: 'pre',
      async handler(html, ctx) {
        if (isBuild) return html;
        const rawUrl = ctx.originalUrl || ctx.path || '/';
        return injectForUrl(rawUrl, html);
      },
    },
    configureServer(server) {
      if (isBuild) return undefined;
      return () => {
        server.middlewares.use(async (req, res, next) => {
          if (req.method !== 'GET' && req.method !== 'HEAD') return next();

          const rawUrl = req.url || '/';
          const pathname = rawUrl.split('?')[0];
          if (!isSpaHtmlRequest(pathname)) return next();

          const accept = req.headers.accept || '';
          if (!accept.includes('text/html') && !accept.includes('*/*')) return next();

          try {
            const fs = await import('node:fs/promises');
            const pathMod = await import('node:path');
            const indexPath = pathMod.join(server.config.root, 'index.html');
            let html = await fs.readFile(indexPath, 'utf-8');
            html = await server.transformIndexHtml(rawUrl, html);

            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            if (req.method === 'HEAD') {
              res.end();
              return;
            }
            res.end(html);
          } catch {
            next();
          }
        });
      };
    },
  };
}
