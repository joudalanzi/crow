/** Shared SEO HTML builder (Node + browser safe — no import.meta) */

export const SEO_DEFAULTS = {
  title: 'غراب | لتنظيم الفعاليات',
  description: 'غراب — شريككم في تنظيم الفعاليات والمؤتمرات والمعارض باحترافية عالية.',
  keywords: 'تنظيم فعاليات, مؤتمرات, معارض, غراب, السعودية',
  robots: 'index, follow',
  site_name: 'غراب',
};

const ROUTE_TO_PAGE_KEY = {
  '/': 'home',
  '/blog': 'blog',
  '/about': 'about',
  '/services': 'services',
  '/contact': 'contact',
  '/why-us': 'why-us',
};

export const SEO_DIST_ROUTES = [
  { dir: '', pageKey: 'home' },
  { dir: 'about', pageKey: 'about' },
  { dir: 'services', pageKey: 'services' },
  { dir: 'contact', pageKey: 'contact' },
  { dir: 'blog', pageKey: 'blog' },
];

export function resolveSeoPageKey(pathname = '/') {
  let path = String(pathname || '/').split('?')[0];
  if (path.endsWith('/index.html')) {
    path = path.slice(0, -'/index.html'.length) || '/';
  }
  path = path.replace(/\/+$/, '') || '/';
  if (path.startsWith('/blog/') && path !== '/blog') return 'blog';
  if (path.startsWith('/blog')) return 'blog';
  return ROUTE_TO_PAGE_KEY[path] || 'home';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isImagePath(path) {
  if (!path || typeof path !== 'string') return false;
  return /\.(jpe?g|png|gif|webp|svg|bmp|avif)(\?|$)/i.test(path);
}

export function normalizeSeoPayload(seo, { pageKey, origin } = {}) {
  const base = String(origin || 'http://localhost:5173').replace(/\/+$/, '');
  const useHomeDefaults = pageKey === 'home' || !pageKey;
  const title = seo?.title || (useHomeDefaults ? SEO_DEFAULTS.title : '');
  const description = seo?.description || (useHomeDefaults ? SEO_DEFAULTS.description : '');
  const keywords = seo?.keywords || (useHomeDefaults ? SEO_DEFAULTS.keywords : '');
  const robots = seo?.robots || SEO_DEFAULTS.robots;
  const pathFallback = {
    home: '/',
    blog: '/blog',
    about: '/about',
    services: '/services',
    contact: '/contact',
    'why-us': '/why-us',
  }[pageKey] || '/';
  const canonical = seo?.canonical_url || `${base}${pathFallback}`;
  const ogImageRaw = seo?.og_image_url || seo?.og_image || '';
  const ogImage = ogImageRaw && isImagePath(ogImageRaw) ? ogImageRaw : '';
  const jsonLd = seo?.json_ld || null;

  return {
    title,
    description,
    keywords,
    robots,
    canonical_url: canonical,
    og_image_url: ogImage,
    json_ld: jsonLd,
    site_name: SEO_DEFAULTS.site_name,
  };
}

export function buildSeoMetaHtml(seo, options = {}) {
  const normalized = normalizeSeoPayload(seo, options);
  const lines = [];

  lines.push(`<title>${escapeHtml(normalized.title)}</title>`);
  if (normalized.description) {
    lines.push(`<meta name="description" content="${escapeHtml(normalized.description)}" />`);
  }
  if (normalized.keywords) {
    lines.push(`<meta name="keywords" content="${escapeHtml(normalized.keywords)}" />`);
  }
  lines.push(`<meta name="robots" content="${escapeHtml(normalized.robots)}" />`);
  if (normalized.canonical_url) {
    lines.push(`<link rel="canonical" href="${escapeHtml(normalized.canonical_url)}" />`);
  }

  lines.push('<meta property="og:type" content="website" />');
  lines.push('<meta property="og:locale" content="ar_SA" />');
  if (normalized.title) {
    lines.push(`<meta property="og:title" content="${escapeHtml(normalized.title)}" />`);
  }
  if (normalized.description) {
    lines.push(`<meta property="og:description" content="${escapeHtml(normalized.description)}" />`);
  }
  if (normalized.canonical_url) {
    lines.push(`<meta property="og:url" content="${escapeHtml(normalized.canonical_url)}" />`);
  }
  if (normalized.og_image_url) {
    lines.push(`<meta property="og:image" content="${escapeHtml(normalized.og_image_url)}" />`);
    lines.push(`<meta property="og:image:alt" content="${escapeHtml(normalized.title)}" />`);
  }
  lines.push(`<meta property="og:site_name" content="${escapeHtml(normalized.site_name)}" />`);

  lines.push(`<meta name="twitter:card" content="${normalized.og_image_url ? 'summary_large_image' : 'summary'}" />`);
  if (normalized.title) {
    lines.push(`<meta name="twitter:title" content="${escapeHtml(normalized.title)}" />`);
  }
  if (normalized.description) {
    lines.push(`<meta name="twitter:description" content="${escapeHtml(normalized.description)}" />`);
  }
  if (normalized.og_image_url) {
    lines.push(`<meta name="twitter:image" content="${escapeHtml(normalized.og_image_url)}" />`);
  }

  if (normalized.json_ld) {
    lines.push(`<script type="application/ld+json">${JSON.stringify(normalized.json_ld)}</script>`);
  }

  return lines.join('\n    ');
}

export function stripExistingSeoTags(html) {
  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>\s*/gi, '');
  out = out.replace(/<meta name="description"[^>]*>\s*/gi, '');
  out = out.replace(/<meta name="keywords"[^>]*>\s*/gi, '');
  out = out.replace(/<meta name="robots"[^>]*>\s*/gi, '');
  out = out.replace(/<link rel="canonical"[^>]*>\s*/gi, '');
  out = out.replace(/<meta property="og:[^"]+"[^>]*>\s*/gi, '');
  out = out.replace(/<meta name="twitter:[^"]+"[^>]*>\s*/gi, '');
  out = out.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/gi, '');
  return out;
}

export function injectSeoIntoHtml(html, metaHtml) {
  let out = stripExistingSeoTags(html);
  if (out.includes('<!-- SEO_INJECT -->')) {
    return out.replace('<!-- SEO_INJECT -->', metaHtml);
  }
  return out.replace('</head>', `    ${metaHtml}\n  </head>`);
}
