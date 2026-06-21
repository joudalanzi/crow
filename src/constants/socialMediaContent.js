export const DEFAULT_SOCIAL_MEDIA = {
  brand_name: 'غراب',
  about_text: 'شريككم الأمثل في تنظيم الفعاليات والمؤتمرات بأعلى معايير الجودة والاحترافية',
  social_heading: 'تواصل معنا',
  copyright: '2024 شركة غراب لتنظيم الفعاليات جميع الحقوق محفوظة',
  logo: null,
  logo_url: null,
  social: [
    { key: 'x', label: 'X (Twitter)', url: 'https://x.com/crow__em?s=21' },
    { key: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/crow__em?igsh=MXBkd2h6Zm82cTc2OA%3D%3D&utm_source=qr' },
    { key: 'tiktok', label: 'TikTok', url: 'https://www.tiktok.com/@grow_111?_r=1&_t=ZS-94FlKyaqwld' },
    { key: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/in/%D8%BA%D8%B1%D8%A7%D8%A8-%D9%84%D9%84%D8%AF%D8%B9%D8%A7%D9%8A%D8%A9-%D9%88%D8%A7%D9%84%D8%A5%D8%B9%D9%84%D8%A7%D9%86-66b05a3aa?utm_source=share&utm_campaign=share_via&utm_content=profile&utm_medium=ios_app' },
  ],
};

function mapSocialItem(src, fallback) {
  return {
    key: src?.key || fallback.key,
    label: src?.label || fallback.label,
    url: src?.url ?? fallback.url ?? null,
  };
}

export function mapApiSocialMedia(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_SOCIAL_MEDIA,
      social: DEFAULT_SOCIAL_MEDIA.social.map((s) => ({ ...s })),
    };
  }
  const social = Array.isArray(raw.social) ? raw.social : [];
  return {
    brand_name: raw.brand_name || DEFAULT_SOCIAL_MEDIA.brand_name,
    about_text: raw.about_text || DEFAULT_SOCIAL_MEDIA.about_text,
    social_heading: raw.social_heading || DEFAULT_SOCIAL_MEDIA.social_heading,
    copyright: raw.copyright || DEFAULT_SOCIAL_MEDIA.copyright,
    logo: raw.logo || null,
    logo_url: raw.logo_url || null,
    social: DEFAULT_SOCIAL_MEDIA.social.map((fallback, i) => mapSocialItem(social[i], fallback)),
  };
}

export function socialUrlByKey(content, key) {
  const item = (content?.social || []).find((s) => s.key === key);
  return item?.url || '';
}
