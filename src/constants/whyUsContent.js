const defaultCard = (title, desc) => ({ title, desc, image: null, image_url: null });

export const DEFAULT_WHY_US = {
  tag: 'لماذا نحن',
  title: 'ما الذي يميز غراب؟',
  cards: [
    defaultCard('فريق محترف', 'خبراء في تنظيم الفعاليات والمؤتمرات'),
    defaultCard('جودة عالية', 'معايير عالمية في التنفيذ والخدمة'),
    defaultCard('التزام بالمواعيد', 'نسلم المشاريع في الوقت المتفق عليه'),
    defaultCard('دعم متواصل', 'نرافقك من التخطيط حتى انتهاء الفعالية'),
  ],
};

function mapCard(src, fallback) {
  return {
    title: src?.title || fallback.title,
    desc: src?.desc || fallback.desc,
    image: src?.image || null,
    image_url: src?.image_url || null,
  };
}

export function mapApiWhyUs(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_WHY_US, cards: DEFAULT_WHY_US.cards.map((c) => ({ ...c })) };
  const cards = Array.isArray(raw.cards) ? raw.cards : [];
  return {
    tag: raw.tag || DEFAULT_WHY_US.tag,
    title: raw.title || DEFAULT_WHY_US.title,
    cards: DEFAULT_WHY_US.cards.map((fallback, i) => mapCard(cards[i], fallback)),
  };
}
