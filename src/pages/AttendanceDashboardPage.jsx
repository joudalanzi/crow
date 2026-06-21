import { Navigate, useSearchParams } from 'react-router-dom';

/** إعادة توجيه الروابط القديمة إلى تبويب الحضور داخل لوحة الإدارة */
export default function AttendanceDashboardPage() {
  const [params] = useSearchParams();
  const bookingId = params.get('booking_id') || '';
  const intent = params.get('intent');
  if (intent === 'survey') {
    const target = bookingId
      ? `/admin?tab=survey&booking_id=${encodeURIComponent(bookingId)}`
      : '/admin?tab=survey';
    return <Navigate to={target} replace />;
  }
  const target = bookingId
    ? `/admin?tab=attendance&booking_id=${encodeURIComponent(bookingId)}`
    : '/admin?tab=attendance';
  return <Navigate to={target} replace />;
}
