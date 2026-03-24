import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import logo from '../../img1.apng.png';
import styles from './AdminLogin.module.css';

// متطلبات كلمة السر
const PW_RULES = [
  { id: 'len',   label: '8 أحرف على الأقل',           test: (v) => v.length >= 8 },
  { id: 'upper', label: 'حرف كبير واحد على الأقل',     test: (v) => /[A-Z]/.test(v) },
  { id: 'num',   label: 'رقم واحد على الأقل',           test: (v) => /[0-9]/.test(v) },
  { id: 'spec',  label: 'رمز خاص واحد على الأقل (!@#$)', test: (v) => /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(v) },
];

function generateCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export default function AdminLogin() {
  const { login, user, resetPassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // ── تسجيل الدخول ─────────────────────────
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // ── تدفق نسيت كلمة السر ──────────────────
  const [step, setStep] = useState('login'); // login | email | code | reset
  const [fpEmail, setFpEmail] = useState('');
  const [fpError, setFpError] = useState('');
  const [fpLoading, setFpLoading] = useState(false);

  // خطوة الرمز
  const [code, setCode] = useState(['', '', '', '']);
  const [sentCode, setSentCode] = useState('');
  const [demoCode, setDemoCode] = useState(''); // للعرض التجريبي
  const [timer, setTimer] = useState(0);
  const [codeError, setCodeError] = useState('');
  const codeRefs = [useRef(), useRef(), useRef(), useRef()];

  // خطوة إعادة التعيين
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetDone, setResetDone] = useState(false);

  const from = location.state?.from?.pathname || '/admin';

  useEffect(() => {
    if (user) navigate(from, { replace: true });
  }, [user]);

  // عداد إعادة الإرسال
  useEffect(() => {
    if (timer <= 0) return;
    const id = setTimeout(() => setTimer((t) => t - 1), 1000);
    return () => clearTimeout(id);
  }, [timer]);

  // ── تسجيل الدخول ─────────────────────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const ok = await login(email.trim(), password);
      if (ok) navigate(from, { replace: true });
      else setError('البريد الإلكتروني أو كلمة السر غير صحيحة.');
    } finally {
      setLoading(false);
    }
  };

  // ── خطوة 1: إدخال البريد ─────────────────
  const handleSendCode = async (e) => {
    e?.preventDefault();
    setFpError('');
    if (!fpEmail.trim()) { setFpError('أدخل بريدك الإلكتروني'); return; }
    setFpLoading(true);
    // تأخير بسيط لمحاكاة الإرسال
    await new Promise((r) => setTimeout(r, 800));
    const generated = generateCode();
    setSentCode(generated);
    setDemoCode(generated);
    setCode(['', '', '', '']);
    setCodeError('');
    setTimer(40);
    setStep('code');
    setFpLoading(false);
    setTimeout(() => codeRefs[0].current?.focus(), 100);
  };

  // ── خطوة 2: إدخال الرمز ──────────────────
  const handleCodeInput = (idx, val) => {
    if (!/^\d?$/.test(val)) return;
    const next = [...code];
    next[idx] = val;
    setCode(next);
    setCodeError('');
    if (val && idx < 3) codeRefs[idx + 1].current?.focus();
  };

  const handleCodeKeyDown = (idx, e) => {
    if (e.key === 'Backspace' && !code[idx] && idx > 0) {
      codeRefs[idx - 1].current?.focus();
    }
  };

  const handleCodePaste = (e) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
    if (pasted.length === 4) {
      setCode(pasted.split(''));
      codeRefs[3].current?.focus();
    }
  };

  const handleVerifyCode = (e) => {
    e.preventDefault();
    const entered = code.join('');
    if (entered.length < 4) { setCodeError('أدخل الرمز المكوّن من 4 أرقام'); return; }
    if (entered !== sentCode) { setCodeError('الرمز غير صحيح، تحقق وأعد المحاولة'); return; }
    setCodeError('');
    setNewPw('');
    setConfirmPw('');
    setResetError('');
    setStep('reset');
  };

  const handleResend = () => {
    if (timer > 0) return;
    handleSendCode();
  };

  // ── خطوة 3: إعادة التعيين ────────────────
  const pwValid = PW_RULES.every((r) => r.test(newPw));

  const handleReset = async (e) => {
    e.preventDefault();
    setResetError('');
    if (!pwValid) { setResetError('كلمة السر لا تستوفي الشروط المطلوبة'); return; }
    if (newPw !== confirmPw) { setResetError('كلمتا السر غير متطابقتين'); return; }
    setFpLoading(true);
    const ok = await resetPassword(fpEmail.trim(), newPw);
    setFpLoading(false);
    if (ok) {
      setResetDone(true);
      setTimeout(() => backToLogin(), 2000);
    } else {
      setResetError('حدث خطأ، تأكد من البريد الإلكتروني وأعد المحاولة');
    }
  };

  const backToLogin = () => {
    setStep('login');
    setFpEmail('');
    setFpError('');
    setCode(['', '', '', '']);
    setCodeError('');
    setNewPw('');
    setConfirmPw('');
    setResetError('');
    setResetDone(false);
    setSentCode('');
    setDemoCode('');
  };

  // ── الواجهة ───────────────────────────────
  return (
    <div className={styles.page} dir="rtl">
      <div className={styles.card}>
        <div className={styles.formSection}>

          {/* ── تسجيل الدخول ── */}
          {step === 'login' && (
            <>
              <h1 className={styles.title}>تسجيل الدخول</h1>
              <form className={styles.form} onSubmit={handleSubmit}>
                <label className={styles.label}>
                  <span className={styles.labelText}>البريد الإلكتروني</span>
                  <input
                    type="email"
                    className={styles.input}
                    placeholder="example@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    dir="ltr"
                    required
                  />
                </label>
                <label className={styles.label}>
                  <span className={styles.labelText}>كلمة السر</span>
                  <input
                    type="password"
                    className={styles.input}
                    placeholder="••••••••"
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
                <button type="button" className={styles.forgotLink} onClick={() => { setStep('email'); setFpEmail(email); }}>
                  هل نسيت كلمة السر؟
                </button>
              </form>
              <p className={styles.loginHint}>
                للتجربة — مدير عام: <code>super_admin@gharab.com</code> / <code>super_admin</code> — مدير: <code>admin@gharab.com</code> / <code>admin</code> — مشرف: <code>supervisor@gharab.com</code> / <code>supervisor</code> — موظف: <code>employee@gharab.com</code> / <code>employee</code>
              </p>
            </>
          )}

          {/* ── خطوة 1: إدخال البريد ── */}
          {step === 'email' && (
            <>
              <button type="button" className={styles.backBtn} onClick={backToLogin}>← رجوع</button>
              <h1 className={styles.title}>نسيت كلمة السر</h1>
              <p className={styles.stepDesc}>أدخل بريدك الإلكتروني المسجّل وسنرسل لك رمز التحقق.</p>
              <form className={styles.form} onSubmit={handleSendCode}>
                <label className={styles.label}>
                  <span className={styles.labelText}>البريد الإلكتروني</span>
                  <input
                    type="email"
                    className={styles.input}
                    placeholder="example@email.com"
                    value={fpEmail}
                    onChange={(e) => setFpEmail(e.target.value)}
                    dir="ltr"
                    autoFocus
                    required
                  />
                </label>
                {fpError && <p className={styles.error}>{fpError}</p>}
                <button type="submit" className={styles.submitBtn} disabled={fpLoading}>
                  {fpLoading ? 'جاري الإرسال...' : 'إرسال رمز التحقق'}
                </button>
              </form>
            </>
          )}

          {/* ── خطوة 2: إدخال الرمز ── */}
          {step === 'code' && (
            <>
              <button type="button" className={styles.backBtn} onClick={() => setStep('email')}>← رجوع</button>
              <h1 className={styles.title}>أدخل رمز التحقق</h1>
              <p className={styles.stepDesc}>
                تم إرسال رمز مكوّن من 4 أرقام إلى <strong dir="ltr">{fpEmail}</strong>
              </p>
              {/* عرض الرمز للتجربة */}
              <div className={styles.demoCodeHint}>
                للتجربة — الرمز: <strong dir="ltr">{demoCode}</strong>
              </div>
              <form className={styles.form} onSubmit={handleVerifyCode}>
                <div className={styles.codeInputs} onPaste={handleCodePaste}>
                  {code.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={codeRefs[idx]}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      className={styles.codeBox}
                      value={digit}
                      onChange={(e) => handleCodeInput(idx, e.target.value)}
                      onKeyDown={(e) => handleCodeKeyDown(idx, e)}
                      dir="ltr"
                    />
                  ))}
                </div>
                {codeError && <p className={styles.error}>{codeError}</p>}
                <button type="submit" className={styles.submitBtn}>تأكيد الرمز</button>
                <button
                  type="button"
                  className={`${styles.resendBtn} ${timer > 0 ? styles.resendDisabled : ''}`}
                  onClick={handleResend}
                  disabled={timer > 0}
                >
                  {timer > 0 ? `إعادة الإرسال بعد ${timer}ث` : 'إعادة إرسال الرمز'}
                </button>
              </form>
            </>
          )}

          {/* ── خطوة 3: إعادة تعيين كلمة السر ── */}
          {step === 'reset' && !resetDone && (
            <>
              <button type="button" className={styles.backBtn} onClick={() => setStep('code')}>← رجوع</button>
              <h1 className={styles.title}>كلمة سر جديدة</h1>
              <p className={styles.stepDesc}>اختر كلمة سر قوية لحماية حسابك.</p>
              <form className={styles.form} onSubmit={handleReset}>
                <label className={styles.label}>
                  <span className={styles.labelText}>كلمة السر الجديدة</span>
                  <div className={styles.pwWrapper}>
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      className={styles.input}
                      placeholder="••••••••"
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      autoFocus
                    />
                    <button type="button" className={styles.eyeBtn} onClick={() => setShowNewPw((v) => !v)}>
                      {showNewPw ? 'إخفاء' : 'عرض'}
                    </button>
                  </div>
                </label>

                {/* Checklist متطلبات */}
                <ul className={styles.pwRules}>
                  {PW_RULES.map((r) => (
                    <li key={r.id} className={r.test(newPw) ? styles.ruleOk : styles.rulePending}>
                      <span className={styles.ruleIcon}>{r.test(newPw) ? '✓' : '○'}</span>
                      {r.label}
                    </li>
                  ))}
                </ul>

                <label className={styles.label}>
                  <span className={styles.labelText}>تأكيد كلمة السر</span>
                  <div className={styles.pwWrapper}>
                    <input
                      type={showConfirmPw ? 'text' : 'password'}
                      className={`${styles.input} ${confirmPw && newPw !== confirmPw ? styles.inputError : ''}`}
                      placeholder="••••••••"
                      value={confirmPw}
                      onChange={(e) => setConfirmPw(e.target.value)}
                    />
                    <button type="button" className={styles.eyeBtn} onClick={() => setShowConfirmPw((v) => !v)}>
                      {showConfirmPw ? 'إخفاء' : 'عرض'}
                    </button>
                  </div>
                </label>

                {resetError && <p className={styles.error}>{resetError}</p>}
                <button type="submit" className={styles.submitBtn} disabled={fpLoading || !pwValid || newPw !== confirmPw}>
                  {fpLoading ? 'جاري الحفظ...' : 'حفظ كلمة السر'}
                </button>
              </form>
            </>
          )}

          {/* ── نجاح ── */}
          {step === 'reset' && resetDone && (
            <div className={styles.successBox}>
              <div className={styles.successIcon}>✓</div>
              <h2 className={styles.successTitle}>تم تغيير كلمة السر</h2>
              <p className={styles.successDesc}>يمكنك الآن تسجيل الدخول بكلمة السر الجديدة.</p>
              <button className={styles.submitBtn} onClick={backToLogin}>العودة لتسجيل الدخول</button>
            </div>
          )}

        </div>

        {/* القسم الجانبي للبراند */}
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
