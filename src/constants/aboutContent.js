const card = (title, text) => ({ title, text });

export const DEFAULT_ABOUT = {
  tag: 'من نحن',
  heading_prefix: 'تعرف على',
  heading_highlight: 'شركة غراب',
  vision: card(
    'رؤيتنا',
    'شركة غراب شركة سعودية متخصصة في تنظيم الفعاليات والمؤتمرات والمعارض. نسعى لتقديم تجارب فريدة ومميزة تتجاوز التوقعات. من خلال فريق شغوف بالإبداع والابتكار، نؤمن بأن كل فعالية قصة تستحق أن تُروى بأفضل شكل ممكن.',
  ),
  location: card('موقعنا', 'الرياض المربع'),
  phone: card('اتصل بنا', '920034410'),
  email: card('البريد', 'grow11gr@gmail.com'),
  extra: card('شركة جديدة', 'طموح بلا حدود'),
};

function mapCard(src, fallback) {
  return {
    title: src?.title || fallback.title,
    text: src?.text || fallback.text,
  };
}

export function mapApiAbout(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ABOUT };
  return {
    tag: raw.tag || DEFAULT_ABOUT.tag,
    heading_prefix: raw.heading_prefix || DEFAULT_ABOUT.heading_prefix,
    heading_highlight: raw.heading_highlight || DEFAULT_ABOUT.heading_highlight,
    vision: mapCard(raw.vision, DEFAULT_ABOUT.vision),
    location: mapCard(raw.location, DEFAULT_ABOUT.location),
    phone: mapCard(raw.phone, DEFAULT_ABOUT.phone),
    email: mapCard(raw.email, DEFAULT_ABOUT.email),
    extra: mapCard(raw.extra, DEFAULT_ABOUT.extra),
  };
}
