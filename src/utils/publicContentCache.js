const HOME_HERO_KEY = 'ghuraab_home_hero_v1';
const SOCIAL_MEDIA_KEY = 'ghuraab_social_media_v1';

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota / private mode */
  }
}

export function loadCachedHomeHero() {
  return readJson(HOME_HERO_KEY);
}

export function saveCachedHomeHero(hero) {
  if (hero && typeof hero === 'object') writeJson(HOME_HERO_KEY, hero);
}

export function loadCachedSocialMedia() {
  return readJson(SOCIAL_MEDIA_KEY);
}

export function saveCachedSocialMedia(content) {
  if (content && typeof content === 'object') writeJson(SOCIAL_MEDIA_KEY, content);
}
