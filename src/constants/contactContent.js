const card = (title, text) => ({ title, text });

export const DEFAULT_CONTACT = {
  tag: 'تواصل معنا',
  title: 'نرحب بكم',
  description: 'أخبرنا عن فعاليتك وسنرد عليكم في أقرب وقت.',
  location: card('الموقع', 'الرياض، المربع'),
  phone: card('الهاتف', '920034410'),
  email: card('البريد', 'grow11gr@gmail.com'),
};

function mapCard(src, fallback) {
  return {
    title: src?.title || fallback.title,
    text: src?.text || fallback.text,
  };
}

export function mapApiContact(raw) {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CONTACT };
  return {
    tag: raw.tag || DEFAULT_CONTACT.tag,
    title: raw.title || DEFAULT_CONTACT.title,
    description: raw.description || DEFAULT_CONTACT.description,
    location: mapCard(raw.location, DEFAULT_CONTACT.location),
    phone: mapCard(raw.phone, DEFAULT_CONTACT.phone),
    email: mapCard(raw.email, DEFAULT_CONTACT.email),
  };
}
