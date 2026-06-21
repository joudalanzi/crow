import { storagePublicUrl } from './api';

/**
 * Resolve logo URL from API entity. Never falls back to bundled default images
 * (avoids flashing the old hardcoded logo before API/cache loads).
 */
export function resolveBrandLogoSrc(entity, { ready = true } = {}) {
  const url = entity?.logo_url || (entity?.logo ? storagePublicUrl(entity.logo) : '');
  if (url) return url;
  if (!ready) return null;
  return null;
}
