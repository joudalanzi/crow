export const DEFAULT_HOME_HERO = {
  badge: 'شريكك في تنظيم الفعاليات',
  title: 'نُحقق لك فعاليات ومؤتمرات بمعايير عالمية',
  description: 'نقدم خدمات تنظيم المؤتمرات والمعارض وإدارة الفعاليات والتصوير والتوثيق بأعلى معايير الجودة والاحترافية.',
  brand: 'غراب',
  tagline: 'لتنظيم الفعاليات',
  logo: null,
  logo_url: null,
};

export function mapApiHomeHero(hero) {
  if (!hero || typeof hero !== 'object') return { ...DEFAULT_HOME_HERO };
  return {
    badge: hero.badge || DEFAULT_HOME_HERO.badge,
    title: hero.title || DEFAULT_HOME_HERO.title,
    description: hero.description || DEFAULT_HOME_HERO.description,
    brand: hero.brand || DEFAULT_HOME_HERO.brand,
    tagline: hero.tagline || DEFAULT_HOME_HERO.tagline,
    logo: hero.logo || null,
    logo_url: hero.logo_url || null,
  };
}
