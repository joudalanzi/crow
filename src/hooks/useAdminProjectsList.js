import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../context/AppDataContext';
import { useAuth } from '../context/AuthContext';
import { adminApi } from '../utils/api';

export function getProjectDisplayLabel(b) {
  return (
    b?.name ||
    b?.title ||
    b?.customer_name ||
    b?.customerName ||
    (b?.id != null ? `مشروع #${b.id}` : 'مشروع')
  );
}

function normalizeProjectRow(b) {
  if (!b || b.id == null) return null;
  return {
    id: b.id,
    name: b.name || '',
    title: b.title || b.subject || b.event_type || '',
    customer_name: b.customer_name || b.customerName || '',
    customerName: b.customerName || b.customer_name || '',
    date: b.date || b.preferred_date || b.event_date || b.start_date || '',
    event_date: b.event_date || b.preferred_date || '',
    start_date: b.start_date || b.preferred_date || '',
    created_at: b.created_at || '',
  };
}

/**
 * قائمة مشاريع للاختيار في صفحات الحضور/الاستبيان.
 * تعرض فوراً من AppDataContext إن وُجدت، ثم تحدّث بالخلفية.
 */
export function useAdminProjectsList(bookingId = '') {
  const { bookings = [], refreshBookingsFromAPI } = useAppData();
  const { hasPermission } = useAuth();
  const canSeeAllProjects = hasPermission('bookings.view');

  const [remoteProjects, setRemoteProjects] = useState(null);
  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const bgRefreshDone = useRef(false);

  const contextProjects = useMemo(() => {
    if (!canSeeAllProjects || !Array.isArray(bookings) || bookings.length === 0) return [];
    return bookings.map(normalizeProjectRow).filter(Boolean);
  }, [bookings, canSeeAllProjects]);

  const projects = contextProjects.length > 0 ? contextProjects : (remoteProjects ?? []);
  const projectsLoading = canSeeAllProjects && projects.length === 0 && fetching;

  const bookingLabel = useMemo(() => {
    if (!bookingId) return '';
    const found = projects.find((b) => String(b?.id) === String(bookingId));
    return found ? getProjectDisplayLabel(found) : `مشروع #${bookingId}`;
  }, [bookingId, projects]);

  const projectsError = useMemo(() => {
    if (!canSeeAllProjects) {
      return bookingId ? '' : 'لا تملك صلاحية عرض قائمة المشاريع.';
    }
    return fetchError;
  }, [canSeeAllProjects, bookingId, fetchError]);

  useEffect(() => {
    if (!canSeeAllProjects) {
      setRemoteProjects([]);
      setFetchError('');
      return undefined;
    }

    if (contextProjects.length > 0) {
      if (!bgRefreshDone.current) {
        bgRefreshDone.current = true;
        void refreshBookingsFromAPI?.().catch(() => {});
      }
      return undefined;
    }

    let cancelled = false;
    setFetching(true);
    setFetchError('');
    adminApi
      .bookings({ page: 1, perPage: 200, summary: true })
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setRemoteProjects(list.map(normalizeProjectRow).filter(Boolean));
      })
      .catch((e) => {
        if (cancelled) return;
        setRemoteProjects([]);
        setFetchError(e?.data?.message || 'تعذر تحميل قائمة المشاريع.');
      })
      .finally(() => {
        if (!cancelled) setFetching(false);
      });

    return () => {
      cancelled = true;
    };
  }, [canSeeAllProjects, contextProjects.length, refreshBookingsFromAPI]);

  return {
    projects,
    projectsLoading,
    projectsError,
    bookingLabel,
    canSeeAllProjects,
    getProjectDisplayLabel,
  };
}
