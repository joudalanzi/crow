export const DEFAULT_SERVICES_SECTION = {
  tag: 'خدماتنا',
  title: 'ما الذي نقدمه؟',
  subtitle: 'نقدم حزمة متكاملة من الخدمات لتغطية كل احتياجات فعاليتك.',
};

export function mapApiServicesSection(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SERVICES_SECTION };
  return {
    tag: raw.tag || DEFAULT_SERVICES_SECTION.tag,
    title: raw.title || DEFAULT_SERVICES_SECTION.title,
    subtitle: raw.subtitle || DEFAULT_SERVICES_SECTION.subtitle,
  };
}
