export const SYSTEM_INTERFACES = [
  { key: 'home', label: 'الرئيسية', path: '/', hint: 'الهيرو والشعار', permView: 'seo.view' },
  { key: 'blog', label: 'المدونة', path: '/blog', hint: 'المقالات وسيو ومحتوى القسم', permView: 'blog.view' },
  { key: 'about', label: 'من نحن', path: '/#about', hint: 'نصوص قسم من نحن', permView: 'seo.view' },
  { key: 'why-us', label: 'لماذا نحن', path: '/#why-us', hint: 'بطاقات لماذا نحن', permView: 'seo.view' },
  { key: 'social-media', label: 'حسابات السوشل ميديا', path: 'الفوتر', hint: 'الشعار والروابط', permView: 'seo.view' },
  { key: 'services', label: 'خدماتنا / الفعاليات', path: '/#services', hint: 'الفعاليات وسيو ومحتوى القسم', permView: 'services.view' },
  { key: 'contact', label: 'تواصل معنا', path: '/#contact', hint: 'نصوص التواصل', permView: 'seo.view' },
];

export const LABEL_OVERRIDES = {
  blog: 'المدونة / إدارة المقالات',
  services: 'خدماتنا / إدارة الفعاليات',
};

export function canAccessSystemInterface(hasPermission, pageKey) {
  const item = SYSTEM_INTERFACES.find((i) => i.key === pageKey);
  if (!item) return false;
  return hasPermission(item.permView);
}

export function visibleSystemInterfaces(hasPermission) {
  return SYSTEM_INTERFACES.filter((i) => hasPermission(i.permView));
}

export function mergeSeoPagesWithInterfaces(seoPages, hasPermission) {
  const byKey = Object.fromEntries((seoPages || []).map((p) => [p.page_key, p]));
  return visibleSystemInterfaces(hasPermission).map((def) => {
    const page = byKey[def.key];
    return {
      page_key: def.key,
      label: LABEL_OVERRIDES[def.key] || page?.label || def.label,
      path: page?.path || def.path,
      hint: def.hint,
      summary: def.hint,
      ...(page || {}),
    };
  });
}
