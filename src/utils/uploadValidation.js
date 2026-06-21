/** امتدادات ممنوعة لرفع ملفات السيو (أمان) */
export const BLOCKED_UPLOAD_EXTENSIONS = ['php', 'py'];

export const BLOCKED_UPLOAD_MESSAGE = 'غير مسموح بتحميل ملفات ال php و py';

export function getFileExtension(name) {
  if (!name || typeof name !== 'string') return '';
  const parts = name.trim().split('.');
  if (parts.length < 2) return '';
  return parts.pop().toLowerCase();
}

export function isBlockedUploadFile(file) {
  if (!file?.name) return false;
  const ext = getFileExtension(file.name);
  return BLOCKED_UPLOAD_EXTENSIONS.includes(ext);
}

export function isImageFile(fileOrMime) {
  if (!fileOrMime) return false;
  const mime = typeof fileOrMime === 'string' ? fileOrMime : fileOrMime.type;
  return typeof mime === 'string' && mime.startsWith('image/');
}

export function isImagePath(path) {
  if (!path || typeof path !== 'string') return false;
  return /\.(jpe?g|png|gif|webp|svg|bmp|avif)(\?|$)/i.test(path);
}
