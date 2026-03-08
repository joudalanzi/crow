/**
 * تخزين بيانات التطبيق والصور في IndexedDB بدل localStorage
 * لتفادي حد التخزين (~5MB) وحفظ الصور بشكل دائم
 */
const DB_NAME = 'ghuraab_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_data';
const STORAGE_KEY = 'ghuraab_app_data';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
  });
}

/**
 * تحميل البيانات من IndexedDB. إن لم توجد، يحاول استرجاعها من localStorage (ترحيل مرة واحدة)
 */
export function loadDataFromStorage() {
  return openDB().then((db) => {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STORAGE_KEY);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const raw = req.result;
        if (raw != null && typeof raw === 'string') {
          try {
            resolve(JSON.parse(raw));
          } catch (_) {
            resolve(null);
          }
        } else {
          resolve(null);
        }
      };
    });
  }).catch(() => null);
}

/**
 * حفظ البيانات في IndexedDB (سعة كبيرة فلا تُفقد الصور). إن فشل، يُحفظ في localStorage احتياطاً.
 */
export function saveDataToStorage(data) {
  const str = JSON.stringify(data);
  return openDB()
    .then((db) => {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(str, STORAGE_KEY);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => resolve();
      });
    })
    .catch(() => {
      try {
        localStorage.setItem(STORAGE_KEY, str);
      } catch (_) {}
    });
}

/**
 * استرجاع البيانات من localStorage (للترحيل من النسخ القديمة)
 */
export function loadDataFromLocalStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export { STORAGE_KEY };
