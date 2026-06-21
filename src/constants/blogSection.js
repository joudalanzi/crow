export const DEFAULT_BLOG_SECTION = {
  section_title: 'أحدث المقالات',
  section_subtitle: 'نشارككم رؤيتنا ونصائحنا في تنظيم الفعاليات والمؤتمرات.',
  page_title: 'المدونة',
  page_subtitle: 'نشارككم رؤيتنا ونصائحنا في تنظيم الفعاليات والمؤتمرات.',
  show_more: 'عرض المزيد',
  show_less: 'عرض أقل',
  read_more: 'اقرأ المزيد',
};

export function mapApiBlogSection(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_BLOG_SECTION };
  return {
    section_title: raw.section_title || DEFAULT_BLOG_SECTION.section_title,
    section_subtitle: raw.section_subtitle || DEFAULT_BLOG_SECTION.section_subtitle,
    page_title: raw.page_title || DEFAULT_BLOG_SECTION.page_title,
    page_subtitle: raw.page_subtitle || DEFAULT_BLOG_SECTION.page_subtitle,
    show_more: raw.show_more || DEFAULT_BLOG_SECTION.show_more,
    show_less: raw.show_less || DEFAULT_BLOG_SECTION.show_less,
    read_more: raw.read_more || DEFAULT_BLOG_SECTION.read_more,
  };
}
