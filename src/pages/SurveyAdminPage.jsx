import { Navigate, useSearchParams } from 'react-router-dom';

/** إعادة توجيه الروابط القديمة إلى تبويب الاستبيان داخل لوحة الإدارة */
export default function SurveyAdminPage() {
  const [params] = useSearchParams();
  const bookingId = params.get('booking_id') || '';
  const target = bookingId
    ? `/admin?tab=survey&booking_id=${encodeURIComponent(bookingId)}`
    : '/admin?tab=survey';
  return <Navigate to={target} replace />;
}
