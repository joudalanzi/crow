/**
 * ربط حالات المشروع بين الواجهة والـ API (Laravel: pending|in_progress|confirmed|cancelled|…)
 * «مكتمل» في الواجهة = confirmed في السيرفر.
 */

/** استجابة السيرفر → قيم عرض الواجهة (مكتمل بدل confirmed) */
export function bookingStatusFromApi(apiStatus) {
  const s = String(apiStatus || 'pending').toLowerCase();
  // السيرفر يخزّن under_review — الواجهة تستخدم pending مع «قيد المراجعة»
  if (s === 'under_review') return 'pending';
  if (s === 'confirmed') return 'completed';
  if (s === 'rejected') return 'cancelled';
  if (s === 'in_progress') return 'in_progress';
  return s;
}

/** اختيار المستخدم في الواجهة → ما يُرسل للـ API */
export function bookingStatusToApi(uiStatus) {
  const s = String(uiStatus || 'pending').toLowerCase();
  if (s === 'completed') return 'confirmed';
  return s;
}
