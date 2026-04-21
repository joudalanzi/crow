import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { adminApi } from '../utils/api';
import styles from './SurveyPage.module.css';

export default function SurveyPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';

  const [pageLoading, setPageLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [survey, setSurvey] = useState(null);
  const [answers, setAnswers] = useState(() => ({})); // qid -> { option_id?, text? }

  useEffect(() => {
    setErr('');
    setOk('');
    setSurvey(null);
    setSubmitted(false);
    setAnswers({});
  }, [token]);

  useEffect(() => {
    let cancelled = false;
    if (!token) return;
    setPageLoading(true);
    setErr('');
    adminApi
      .surveyInfo(token)
      .then((res) => {
        if (cancelled) return;
        setSurvey(res?.survey || null);
        setSubmitted(Boolean(res?.submitted));
      })
      .catch((e) => {
        if (cancelled) return;
        setErr(e?.data?.message || 'تعذر فتح رابط الاستبيان.');
      })
      .finally(() => {
        if (!cancelled) setPageLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const questions = useMemo(() => (Array.isArray(survey?.questions) ? survey.questions : []), [survey]);

  const setOpt = (qid, optionId) => {
    setAnswers((prev) => ({ ...prev, [qid]: { ...(prev[qid] || {}), option_id: Number(optionId) } }));
  };
  const setText = (qid, text) => {
    setAnswers((prev) => ({ ...prev, [qid]: { ...(prev[qid] || {}), text: String(text || '') } }));
  };

  const canSubmit = useMemo(() => {
    if (!token || !survey || submitted) return false;
    return true;
  }, [token, survey, submitted]);

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setErr('');
    setOk('');
    try {
      const payload = questions.map((q) => {
        const qid = Number(q?.id);
        const a = answers[qid] || {};
        return {
          question_id: qid,
          option_id: a.option_id ?? null,
          text: a.text ?? '',
        };
      });
      await adminApi.surveySubmit(token, payload);
      setOk('شكراً لك');
      setSubmitted(true);
    } catch (e) {
      setErr(e?.data?.message || 'تعذر إرسال الإجابات. حاول لاحقاً.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.wrap} dir="rtl">
      <div className={styles.card}>
        <h1 className={styles.title}>{survey?.title || 'استبيان'}</h1>
        {!token && <p className={styles.err}>الرابط غير مكتمل.</p>}
        {!!token && pageLoading && <p className={styles.hint}>جاري التحميل…</p>}
        {!!token && !pageLoading && submitted && (
          <div className={styles.ok}>تم إرسال الرد مسبقًا. شكرًا لك.</div>
        )}
        {!!token && !pageLoading && !submitted && survey?.intro && (
          <p className={styles.hint}>{survey.intro}</p>
        )}

        {!!token && !pageLoading && !submitted && (
          <div className={styles.form}>
            {questions.map((q, idx) => {
              const qid = Number(q?.id);
              const a = answers[qid] || {};
              const required = Boolean(q?.required);
              const type = String(q?.type || '');
              const opts = Array.isArray(q?.options) ? q.options : [];
              return (
                <div key={qid || idx} className={styles.qCard}>
                  <div className={styles.qTitle}>
                    {idx + 1}. {q?.prompt || '—'} {required ? <span className={styles.req}>*</span> : null}
                  </div>
                  {type === 'text' ? (
                    <textarea
                      className={styles.input}
                      rows={3}
                      value={String(a.text || '')}
                      onChange={(e) => setText(qid, e.target.value)}
                      placeholder="اكتب إجابتك هنا…"
                      disabled={submitting}
                    />
                  ) : (
                    <div className={styles.opts}>
                      {opts.map((o) => (
                        <label key={o.id} className={styles.opt}>
                          <input
                            type="radio"
                            name={`q_${qid}`}
                            checked={Number(a.option_id || 0) === Number(o.id)}
                            onChange={() => setOpt(qid, o.id)}
                            disabled={submitting}
                          />
                          <span>{o.label}</span>
                        </label>
                      ))}
                      {opts.length === 0 && <div className={styles.hint}>لا توجد خيارات لهذا السؤال.</div>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {ok && <div className={styles.ok}>{ok}</div>}
        {err && <div className={styles.err}>{err}</div>}

        {!!token && !pageLoading && !submitted && (
          <button type="button" className={styles.btn} onClick={submit} disabled={!canSubmit || submitting}>
            {submitting ? 'جاري الإرسال…' : 'إرسال'}
          </button>
        )}
      </div>
    </div>
  );
}

