import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import logo from '../../img1.apng.png';
import styles from './AdminLogin.module.css';

export default function AdminLogin() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const from = location.state?.from?.pathname || '/admin';

  if (user) {
    navigate(from, { replace: true });
    return null;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const ok = await login(username.trim(), password);
      if (ok) {
        navigate(from, { replace: true });
      } else {
        setError('الاسم أو كلمة السر غير صحيحة.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.page} dir="rtl">
      <div className={styles.card}>
        <div className={styles.formSection}>
          <h1 className={styles.title}>تسجيل الدخول</h1>
          <form className={styles.form} onSubmit={handleSubmit}>
            <label className={styles.label}>
              <span className={styles.labelText}>اسم المستخدم</span>
              <input
                type="text"
                className={styles.input}
                placeholder="اسم المستخدم"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                required
              />
            </label>
            <label className={styles.label}>
              <span className={styles.labelText}>كلمة السر</span>
              <input
                type="password"
                className={styles.input}
                placeholder="********"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button type="submit" className={styles.submitBtn} disabled={loading}>
              {loading ? 'جاري التحقق...' : 'تسجيل الدخول'}
            </button>
          </form>
          <p className={styles.loginHint}>
            للتجربة: مدير عام <code>super_admin</code> / <code>super_admin</code> — مدير <code>admin</code> / <code>admin</code> — مشرف <code>supervisor</code> / <code>supervisor</code> — موظف <code>employee</code> / <code>employee</code>
          </p>
        </div>
        <div className={styles.brandSection}>
          <div className={styles.brandContent}>
            <p className={styles.brandTitle}>غراب</p>
            <p className={styles.brandSubtitle}>لوحة الإدارة</p>
            <img src={logo} alt="غراب - لتنظيم الفعاليات" className={styles.logo} />
          </div>
        </div>
      </div>
    </div>
  );
}
