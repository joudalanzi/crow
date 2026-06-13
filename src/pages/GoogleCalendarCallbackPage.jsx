import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { mapOAuthError, OAUTH_MSG } from '../components/GoogleCalendarConnect';

export default function GoogleCalendarCallbackPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [text, setText] = useState('جاري إكمال ربط Google Calendar…');

  useEffect(() => {
    const connected = searchParams.get('connected');
    const error = searchParams.get('error') || searchParams.get('google_error');
    const ok = connected === '1' || connected === 'true';
    const errorText = error ? mapOAuthError(error) : null;
    const isPopup = Boolean(window.opener && window.opener !== window);

    if (errorText) {
      setText(`فشل الربط: ${errorText}`);
    } else if (ok) {
      setText('✓ تم ربط Google Calendar بنجاح — جاري العودة…');
    }

    if (isPopup) {
      try {
        window.opener.postMessage(
          { type: OAUTH_MSG, ok, error: errorText },
          window.location.origin
        );
      } catch (_) {}
      const t = setTimeout(() => window.close(), 800);
      return () => clearTimeout(t);
    }

    const t = setTimeout(() => {
      navigate(
        ok ? '/admin?tab=profile&google=connected' : '/admin?tab=profile&google=error',
        { replace: true }
      );
    }, errorText ? 2800 : 1200);

    return () => clearTimeout(t);
  }, [navigate, searchParams]);

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'Tajawal, sans-serif',
        direction: 'rtl',
        padding: '2rem',
        textAlign: 'center',
      }}
    >
      <p style={{ fontSize: '1.05rem', color: '#374151', maxWidth: '28rem', lineHeight: 1.7 }}>{text}</p>
    </div>
  );
}
