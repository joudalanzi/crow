import React, { createContext, useContext, useState, useEffect } from 'react';

const STORAGE_KEY = 'ghuraab_app_data';

const defaultServices = [
  {
    id: 1,
    title: 'الفعاليات الافتراضية',
    desc: 'تنظيم وإدارة الفعاليات الافتراضية والمؤتمرات أونلاين باحترافية.',
    customImage: '',
    hasGallery: false,
    youtube: false,
  },
  {
    id: 2,
    title: 'التصوير والتوثيق',
    desc: 'تصوير وتوثيق احترافي لجميع فعالياتكم.',
    customImage: '',
    hasGallery: true,
    youtube: false,
  },
  {
    id: 3,
    title: 'تنظيم المؤتمرات والمعارض',
    desc: 'تنظيم مؤتمرات ومعارض احترافية من التخطيط حتى التنفيذ والتوثيق، وإدارة الفعاليات المصاحبة بأعلى المعايير.',
    customImage: '',
    hasGallery: false,
    youtube: true,
  },
];

const defaultArticles = [
  { id: 1, title: 'كيف تختار منظم فعاليات ناجح', category: 'نصائح', date: '٢٠٢٤', image: '', snippet: 'نصائح عملية لاختيار شريكك في تنظيم فعاليتك القادمة.', content: '' },
  { id: 2, title: 'أهمية التصوير الاحترافي في الفعاليات', category: 'تصوير', date: '٢٠٢٤', image: '', snippet: 'لماذا التوثيق البصري جزء أساسي من نجاح أي فعالية.', content: '' },
  { id: 3, title: 'من المؤتمر إلى النجاح', category: 'مؤتمرات', date: '٢٠٢٤', image: '', snippet: 'خطوات تنظيم مؤتمر يترك أثراً إيجابياً على الحضور.', content: '' },
];

const defaultBookings = [
  { id: 1, name: 'أحمد محمد', email: 'ahmed@example.com', date: '٢٠٢٥-٠٣-١٥', subject: 'حفل تخرج', status: 'pending' },
  { id: 2, name: 'سارة علي', email: 'sara@example.com', date: '٢٠٢٥-٠٤-٠١', subject: 'مؤتمر تقني', status: 'confirmed' },
];

const defaultGalleryImages = [];

const defaultVirtualEventsItems = [];

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { services: defaultServices, articles: defaultArticles, bookings: defaultBookings, galleryImages: defaultGalleryImages, virtualEventsItems: defaultVirtualEventsItems };
    const parsed = JSON.parse(raw);
    const services = Array.isArray(parsed.services) && parsed.services.length > 0
      ? parsed.services
      : defaultServices;
    const galleryImages = Array.isArray(parsed.galleryImages) && parsed.galleryImages.length > 0 ? parsed.galleryImages : defaultGalleryImages;
    const virtualEventsItems = Array.isArray(parsed.virtualEventsItems) ? parsed.virtualEventsItems : defaultVirtualEventsItems;
    return {
      services,
      articles: Array.isArray(parsed.articles) ? parsed.articles : defaultArticles,
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : defaultBookings,
      galleryImages,
      virtualEventsItems,
    };
  } catch (_) {
    return { services: defaultServices, articles: defaultArticles, bookings: defaultBookings, galleryImages: defaultGalleryImages, virtualEventsItems: defaultVirtualEventsItems };
  }
}

function sanitizeForStorage(arr, imageKey = 'image') {
  return arr.map((item) => {
    const img = item[imageKey];
    if (typeof img === 'string' && img.startsWith('blob:')) return { ...item, [imageKey]: '' };
    return item;
  });
}

function saveData(data) {
  try {
    const toSave = {
      services: sanitizeForStorage(data.services, 'customImage'),
      articles: sanitizeForStorage(data.articles),
      bookings: data.bookings,
      galleryImages: sanitizeForStorage(data.galleryImages || [], 'url'),
      virtualEventsItems: sanitizeForStorage(data.virtualEventsItems || [], 'image'),
    };
    const str = JSON.stringify(toSave);
    localStorage.setItem(STORAGE_KEY, str);
  } catch (err) {
    if (err?.name === 'QuotaExceededError' || err?.code === 22) {
      console.warn('التخزين المحلي ممتلئ. قلّل عدد أو حجم الصور ثم جرّب مرة أخرى.');
    }
  }
}

const AppDataContext = createContext(null);

export function AppDataProvider({ children }) {
  const [data, setData] = useState(loadData);

  useEffect(() => {
    saveData(data);
  }, [data]);

  const setServices = (fn) => setData((d) => ({ ...d, services: fn(d.services) }));
  const setArticles = (fn) => setData((d) => ({ ...d, articles: fn(d.articles) }));
  const setBookings = (fn) => setData((d) => ({ ...d, bookings: fn(d.bookings) }));
  const setGalleryImages = (fn) => setData((d) => ({ ...d, galleryImages: fn(d.galleryImages || defaultGalleryImages) }));
  const setVirtualEventsItems = (fn) => setData((d) => ({ ...d, virtualEventsItems: fn(d.virtualEventsItems || defaultVirtualEventsItems) }));

  return (
    <AppDataContext.Provider value={{ ...data, setServices, setArticles, setBookings, setGalleryImages, setVirtualEventsItems }}>
      {children}
    </AppDataContext.Provider>
  );
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}
