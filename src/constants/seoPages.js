/** Maps home-page section ids (navbar) to SEO page_key */
const SEO_KEY_BY_SECTION = {
  hero: 'home',
  about: 'about',
  services: 'services',
  'why-us': 'why-us',
  blog: 'blog',
  contact: 'contact',
};

/** SEO-friendly paths (view-source + crawlers) */
export const SEO_PATH_BY_PAGE_KEY = {
  home: '/',
  about: '/about',
  services: '/services',
  contact: '/contact',
  blog: '/blog',
  'why-us': '/why-us',
};

export const SEO_PAGE_KEY_BY_PATH = Object.fromEntries(
  Object.entries(SEO_PATH_BY_PAGE_KEY).map(([key, path]) => [path, key]),
);

/** Section id to scroll when landing on a path route */
export const SECTION_ID_BY_PATH = {
  '/about': 'about',
  '/services': 'services',
  '/contact': 'contact',
  '/why-us': 'why-us',
};

export function resolveHomeSeoKey(hash) {
  const id = String(hash || '').replace(/^#/, '').trim();
  if (!id || id === 'hero') return 'home';
  return SEO_KEY_BY_SECTION[id] || 'home';
}

export function resolveSeoPageKeyFromLocation(pathname = '/', hash = '') {
  let path = String(pathname || '/').split('?')[0];
  path = path.replace(/\/+$/, '') || '/';
  if (path.startsWith('/blog')) return 'blog';
  if (SEO_PAGE_KEY_BY_PATH[path]) return SEO_PAGE_KEY_BY_PATH[path];
  return resolveHomeSeoKey(hash);
}

/** Redirect legacy /#section URLs to dedicated paths for correct HTML SEO */
export function legacyHashToPath(hash) {
  const id = String(hash || '').replace(/^#/, '').trim();
  if (!id || id === 'hero') return null;
  if (id === 'blog') return '/blog';
  return SEO_PATH_BY_PAGE_KEY[id] || null;
}

export const CANONICAL_PATH_BY_PAGE_KEY = {
  home: '/',
  about: '/about',
  services: '/services',
  contact: '/contact',
  blog: '/blog',
  'why-us': '/why-us',
};
