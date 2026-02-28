import React, { useState, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAppData } from '../context/AppDataContext';
import { compressAndReadAsDataUrl } from '../utils/imageStorage';
import styles from './AdminDashboard.module.css';

const TABS = [
  { id: 'bookings', label: 'إدارة الحجوزات' },
  { id: 'services', label: 'إدارة الفعاليات والخدمات' },
  { id: 'blog', label: 'إدارة المدونة' },
];

const STATUS_OPTIONS = [
  { value: 'pending', label: 'قيد المراجعة' },
  { value: 'confirmed', label: 'مؤكد' },
  { value: 'cancelled', label: 'ملغي' },
];

function AdminDashboard() {
  const { logout } = useAuth();
  const { services, setServices, articles, setArticles, bookings, setBookings, galleryImages = [], setGalleryImages, virtualEventsItems = [], setVirtualEventsItems } = useAppData();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('bookings');
  const serviceFileRef = useRef(null);
  const articleFileRef = useRef(null);
  const galleryFileRef = useRef(null);
  const virtualEventFileRef = useRef(null);
  const [galleryEditIndex, setGalleryEditIndex] = useState(null);
  const [virtualEventForm, setVirtualEventForm] = useState(null);
  const [bookingForm, setBookingForm] = useState(null);

  const handleLogout = () => {
    logout();
    navigate('/admin/login', { replace: true });
  };

  const updateBookingStatus = (id, status) => {
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
  };

  const editBooking = (b) => setBookingForm({ ...b });
  const cancelBookingForm = () => setBookingForm(null);
  const saveBooking = () => {
    if (!bookingForm?.name?.trim() || !bookingForm?.email?.trim()) return;
    setBookings((prev) => prev.map((x) => (x.id === bookingForm.id ? { ...bookingForm } : x)));
    setBookingForm(null);
  };

  const deleteBooking = (id) => {
    setBookings((prev) => prev.filter((b) => b.id !== id));
    setBookingForm((f) => (f?.id === id ? null : f));
  };
  const triggerServiceFile = () => serviceFileRef.current?.click();
  const triggerArticleFile = () => articleFileRef.current?.click();

  const [serviceForm, setServiceForm] = useState(null);
  const [articleForm, setArticleForm] = useState(null);

  const editService = (s) => setServiceForm({ ...s, customImage: s.customImage || '' });
  const cancelServiceForm = () => setServiceForm(null);
  const saveService = () => {
    if (!serviceForm?.title.trim()) return;
    const payload = { title: serviceForm.title, desc: serviceForm.desc, customImage: serviceForm.customImage || '' };
    setServices((prev) => prev.map((x) => (x.id === serviceForm.id ? { ...x, ...payload } : x)));
    setServiceForm(null);
  };
  const onServiceImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAndReadAsDataUrl(file);
      setServiceForm((f) => (f ? { ...f, customImage: dataUrl } : f));
    } catch (_) {}
    e.target.value = '';
  };
  const removeServiceImage = () => setServiceForm((f) => (f ? { ...f, customImage: '' } : f));

  const galleryList = Array.isArray(galleryImages) ? galleryImages : [];
  const onGalleryImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const idx = galleryEditIndex;
    setGalleryEditIndex(null);
    e.target.value = '';
    try {
      const dataUrl = await compressAndReadAsDataUrl(file);
      if (typeof idx === 'number' && idx >= 0 && idx < galleryList.length) {
        setGalleryImages((prev) => prev.map((item, i) => (i === idx ? { ...item, url: dataUrl } : item)));
      } else {
        setGalleryImages((prev) => [...prev, { id: Date.now(), url: dataUrl }]);
      }
    } catch (_) {}
  };
  const removeGalleryImage = (index) => setGalleryImages((prev) => prev.filter((_, i) => i !== index));
  const triggerGalleryFile = (index) => { setGalleryEditIndex(index); galleryFileRef.current?.click(); };
  const triggerGalleryAdd = () => { setGalleryEditIndex(null); galleryFileRef.current?.click(); };

  const addVirtualEvent = () => setVirtualEventForm({ id: null, title: '', image: '' });
  const editVirtualEvent = (item) => setVirtualEventForm({ ...item, image: item.image || '' });
  const cancelVirtualEventForm = () => setVirtualEventForm(null);
  const saveVirtualEvent = () => {
    if (!virtualEventForm?.title.trim()) return;
    const payload = { title: virtualEventForm.title, image: virtualEventForm.image || '' };
    if (virtualEventForm.id) {
      setVirtualEventsItems((prev) => prev.map((x) => (x.id === virtualEventForm.id ? { ...x, ...payload } : x)));
    } else {
      setVirtualEventsItems((prev) => [...prev, { id: Date.now(), ...payload }]);
    }
    setVirtualEventForm(null);
  };
  const deleteVirtualEvent = (id) => setVirtualEventsItems((prev) => prev.filter((x) => x.id !== id));
  const onVirtualEventImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAndReadAsDataUrl(file);
      setVirtualEventForm((f) => (f ? { ...f, image: dataUrl } : f));
    } catch (_) {}
    e.target.value = '';
  };
  const removeVirtualEventImage = () => setVirtualEventForm((f) => (f ? { ...f, image: '' } : f));
  const triggerVirtualEventFile = () => virtualEventFileRef.current?.click();

  const addArticle = () => setArticleForm({ id: null, title: '', category: '', date: '', snippet: '', image: '', content: '' });
  const editArticle = (a) => setArticleForm({ ...a, image: a.image || '', content: a.content || '' });
  const cancelArticleForm = () => setArticleForm(null);
  const saveArticle = () => {
    if (!articleForm.title.trim()) return;
    const payload = { title: articleForm.title, category: articleForm.category, date: articleForm.date, snippet: articleForm.snippet, image: articleForm.image, content: articleForm.content || '' };
    if (articleForm.id) {
      setArticles((prev) => prev.map((x) => (x.id === articleForm.id ? { ...x, ...payload } : x)));
    } else {
      setArticles((prev) => [...prev, { id: Date.now(), ...payload }]);
    }
    setArticleForm(null);
  };
  const deleteArticle = (id) => setArticles((prev) => prev.filter((x) => x.id !== id));
  const onArticleImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAndReadAsDataUrl(file);
      setArticleForm((f) => (f ? { ...f, image: dataUrl } : f));
    } catch (_) {}
    e.target.value = '';
  };
  const removeArticleImage = () => setArticleForm((f) => (f ? { ...f, image: '' } : f));

  return (
    <div className={styles.layout} dir="rtl">
      <aside className={styles.sidebar}>
        <h2 className={styles.sidebarTitle}>لوحة الإدارة</h2>
        <nav className={styles.tabs}>
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              className={`${styles.tab} ${activeTab === id ? styles.tabActive : ''}`}
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        <Link to="/" className={styles.homeLink}>الرئيسية</Link>
        <button type="button" className={styles.logoutBtn} onClick={handleLogout}>
          تسجيل الخروج
        </button>
      </aside>

      <main className={styles.main}>
        {activeTab === 'bookings' && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>إدارة الحجوزات</h3>
            {!bookingForm ? (
              <>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>الاسم</th>
                        <th>البريد</th>
                        <th>التاريخ</th>
                        <th>الموضوع</th>
                        <th>الحالة</th>
                        <th>إجراءات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {bookings.map((b) => (
                        <tr key={b.id}>
                          <td>{b.name}</td>
                          <td>{b.email}</td>
                          <td>{b.date}</td>
                          <td>{b.subject}</td>
                          <td>
                            <select
                              className={styles.select}
                              value={b.status}
                              onChange={(e) => updateBookingStatus(b.id, e.target.value)}
                            >
                              {STATUS_OPTIONS.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <div className={styles.actions}>
                              <button type="button" className={styles.secondaryBtn} onClick={() => editBooking(b)}>تعديل</button>
                              <button type="button" className={styles.dangerBtn} onClick={() => deleteBooking(b.id)}>حذف</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {bookings.length === 0 && <p className={styles.empty}>لا توجد حجوزات.</p>}
              </>
            ) : (
              <div className={styles.formCard}>
                <h4>تعديل الحجز</h4>
                <label className={styles.field}>
                  <span>الاسم</span>
                  <input
                    type="text"
                    value={bookingForm.name}
                    onChange={(e) => setBookingForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="الاسم"
                  />
                </label>
                <label className={styles.field}>
                  <span>البريد</span>
                  <input
                    type="email"
                    value={bookingForm.email}
                    onChange={(e) => setBookingForm((f) => ({ ...f, email: e.target.value }))}
                    placeholder="البريد الإلكتروني"
                  />
                </label>
                <label className={styles.field}>
                  <span>التاريخ</span>
                  <input
                    type="text"
                    value={bookingForm.date}
                    onChange={(e) => setBookingForm((f) => ({ ...f, date: e.target.value }))}
                    placeholder="التاريخ"
                  />
                </label>
                <label className={styles.field}>
                  <span>الموضوع</span>
                  <input
                    type="text"
                    value={bookingForm.subject}
                    onChange={(e) => setBookingForm((f) => ({ ...f, subject: e.target.value }))}
                    placeholder="الموضوع"
                  />
                </label>
                <label className={styles.field}>
                  <span>الحالة</span>
                  <select
                    className={styles.select}
                    value={bookingForm.status}
                    onChange={(e) => setBookingForm((f) => ({ ...f, status: e.target.value }))}
                  >
                    {STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </label>
                <div className={styles.formActions}>
                  <button type="button" className={styles.submitBtn} onClick={saveBooking}>حفظ</button>
                  <button type="button" className={styles.secondaryBtn} onClick={cancelBookingForm}>إلغاء</button>
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === 'services' && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>إدارة الفعاليات والخدمات (ماذا نقدم؟)</h3>
            <p className={styles.sectionHint}>الخدمات الثلاث، معرض الأعمال، وعرض الفعاليات — اختر لتعديل الاسم والنص والصورة.</p>
            {!serviceForm ? (
              <>
                <ul className={styles.list}>
                  {services.map((s) => (
                    <li key={s.id} className={styles.listItem}>
                      <div className={styles.listItemContent}>
                        {s.customImage && <img src={s.customImage} alt="" className={styles.listThumb} />}
                        <div>
                          <strong>{s.title}</strong>
                          <span className={styles.meta}>{s.desc.slice(0, 50)}…</span>
                        </div>
                      </div>
                      <div className={styles.actions}>
                        <button type="button" className={styles.secondaryBtn} onClick={() => editService(s)}>تعديل</button>
                      </div>
                    </li>
                  ))}
                </ul>

                <h4 className={styles.subSectionTitle}>معرض الأعمال (أعمال التصوير والتوثيق)</h4>
                <p className={styles.sectionHint}>إضافة صور أو تغييرها أو حذفها. تظهر تحت زر «عرض الأعمال».</p>
                <input ref={galleryFileRef} type="file" accept="image/*" onChange={onGalleryImageChange} className={styles.hiddenInput} aria-hidden />
                <div className={styles.galleryAdminGrid}>
                  {galleryList.map((item, idx) => (
                    <div key={item.id || idx} className={styles.galleryAdminItem}>
                      {(item.url || item) && <img src={typeof item === 'string' ? item : item.url} alt="" className={styles.galleryAdminThumb} />}
                      <div className={styles.galleryAdminActions}>
                        <button type="button" className={styles.secondaryBtn} onClick={() => triggerGalleryFile(idx)}>تغيير</button>
                        <button type="button" className={styles.dangerBtn} onClick={() => removeGalleryImage(idx)}>حذف</button>
                      </div>
                    </div>
                  ))}
                </div>
                <button type="button" className={styles.secondaryBtn} onClick={triggerGalleryAdd} style={{ marginTop: '0.5rem' }}>
                  إضافة صورة
                </button>

                <h4 className={styles.subSectionTitle}>عرض الفعاليات (محتوى زر «عرض الفعاليات»)</h4>
                <p className={styles.sectionHint}>إضافة فعاليات أو تعديلها أو حذفها. تظهر عند النقر على «عرض الفعاليات» في البطاقة الأولى.</p>
                {!virtualEventForm ? (
                  <>
                    <button type="button" className={styles.addBtn} onClick={addVirtualEvent} style={{ marginBottom: '1rem' }}>إضافة فعالية</button>
                    <ul className={styles.list}>
                      {(virtualEventsItems || []).map((item) => (
                        <li key={item.id} className={styles.listItem}>
                          <div className={styles.listItemContent}>
                            {item.image && <img src={item.image} alt="" className={styles.listThumb} />}
                            <div>
                              <strong>{item.title}</strong>
                            </div>
                          </div>
                          <div className={styles.actions}>
                            <button type="button" className={styles.secondaryBtn} onClick={() => editVirtualEvent(item)}>تعديل</button>
                            <button type="button" className={styles.dangerBtn} onClick={() => deleteVirtualEvent(item.id)}>حذف</button>
                          </div>
                        </li>
                      ))}
                    </ul>
                    {(virtualEventsItems || []).length === 0 && <p className={styles.empty}>لا توجد فعاليات. أضف من الزر أعلاه.</p>}
                  </>
                ) : (
                  <div className={styles.formCard}>
                    <h4>{virtualEventForm.id ? 'تعديل فعالية' : 'إضافة فعالية'}</h4>
                    <label className={styles.field}>
                      <span>العنوان</span>
                      <input type="text" value={virtualEventForm.title} onChange={(e) => setVirtualEventForm((f) => ({ ...f, title: e.target.value }))} placeholder="عنوان الفعالية" />
                    </label>
                    <div className={styles.field}>
                      <span>الصورة</span>
                      <input ref={virtualEventFileRef} type="file" accept="image/*" onChange={onVirtualEventImageChange} className={styles.hiddenInput} aria-hidden />
                    {virtualEventForm.image ? (
                        <div className={styles.imageRow}>
                          <img src={virtualEventForm.image} alt="" className={styles.previewImg} />
                          <div className={styles.imageActions}>
                            <button type="button" className={styles.secondaryBtn} onClick={triggerVirtualEventFile}>تغيير الصورة</button>
                            <button type="button" className={styles.dangerBtn} onClick={removeVirtualEventImage}>إزالة الصورة</button>
                          </div>
                        </div>
                      ) : (
                        <button type="button" className={styles.secondaryBtn} onClick={triggerVirtualEventFile}>اختر صورة</button>
                      )}
                    </div>
                    <div className={styles.formActions}>
                      <button type="button" className={styles.submitBtn} onClick={saveVirtualEvent}>حفظ</button>
                      <button type="button" className={styles.secondaryBtn} onClick={cancelVirtualEventForm}>إلغاء</button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className={styles.formCard}>
                <h4>تعديل الخدمة: {serviceForm.title || 'بدون عنوان'}</h4>
                <label className={styles.field}>
                  <span>اسم الفعالية / الخدمة</span>
                  <input
                    type="text"
                    value={serviceForm.title}
                    onChange={(e) => setServiceForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="عنوان الخدمة"
                  />
                </label>
                <label className={styles.field}>
                  <span>النص تحت العنوان</span>
                  <textarea
                    value={serviceForm.desc}
                    onChange={(e) => setServiceForm((f) => ({ ...f, desc: e.target.value }))}
                    placeholder="وصف الخدمة"
                    rows={3}
                  />
                </label>
                <div className={styles.field}>
                  <span>الصورة</span>
                  {serviceForm.customImage ? (
                    <div className={styles.imageRow}>
                      <img src={serviceForm.customImage} alt="" className={styles.previewImg} />
                      <div className={styles.imageActions}>
                        <input
                          ref={serviceFileRef}
                          type="file"
                          accept="image/*"
                          onChange={onServiceImageChange}
                          className={styles.hiddenInput}
                          aria-label="تغيير الصورة"
                        />
                        <button type="button" className={styles.secondaryBtn} onClick={triggerServiceFile}>تغيير الصورة</button>
                        <button type="button" className={styles.dangerBtn} onClick={removeServiceImage}>إزالة الصورة</button>
                      </div>
                    </div>
                  ) : (
                    <input type="file" accept="image/*" onChange={onServiceImageChange} />
                  )}
                </div>
                <div className={styles.formActions}>
                  <button type="button" className={styles.submitBtn} onClick={saveService}>حفظ</button>
                  <button type="button" className={styles.secondaryBtn} onClick={cancelServiceForm}>إلغاء</button>
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === 'blog' && (
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>إدارة المدونة</h3>
            {!articleForm ? (
              <>
                <button type="button" className={styles.addBtn} onClick={addArticle}>إضافة مقال</button>
                <ul className={styles.list}>
                  {articles.map((a) => (
                    <li key={a.id} className={styles.listItem}>
                      <div className={styles.listItemContent}>
                        {a.image && <img src={a.image} alt="" className={styles.listThumb} />}
                        <div>
                          <strong>{a.title}</strong>
                          <span className={styles.meta}>{a.category} · {a.date}</span>
                        </div>
                      </div>
                      <div className={styles.actions}>
                        <button type="button" className={styles.secondaryBtn} onClick={() => editArticle(a)}>تعديل</button>
                        <button type="button" className={styles.dangerBtn} onClick={() => deleteArticle(a.id)}>حذف</button>
                      </div>
                    </li>
                  ))}
                </ul>
                {articles.length === 0 && <p className={styles.empty}>لا توجد مقالات.</p>}
              </>
            ) : (
              <div className={styles.formCard}>
                <h4>{articleForm.id ? 'تعديل مقال' : 'إضافة مقال'}</h4>
                <label className={styles.field}>
                  <span>العنوان</span>
                  <input
                    type="text"
                    value={articleForm.title}
                    onChange={(e) => setArticleForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="عنوان المقال"
                  />
                </label>
                <label className={styles.field}>
                  <span>التصنيف</span>
                  <input
                    type="text"
                    value={articleForm.category}
                    onChange={(e) => setArticleForm((f) => ({ ...f, category: e.target.value }))}
                    placeholder="مثال: نصائح"
                  />
                </label>
                <label className={styles.field}>
                  <span>التاريخ</span>
                  <input
                    type="text"
                    value={articleForm.date}
                    onChange={(e) => setArticleForm((f) => ({ ...f, date: e.target.value }))}
                    placeholder="مثال: ٢٠٢٤"
                  />
                </label>
                <label className={styles.field}>
                  <span>المقتطف</span>
                  <textarea
                    value={articleForm.snippet}
                    onChange={(e) => setArticleForm((f) => ({ ...f, snippet: e.target.value }))}
                    placeholder="نبذة قصيرة تظهر في البطاقة"
                    rows={3}
                  />
                </label>
                <label className={styles.field}>
                  <span>المحتوى (نص المقال الكامل)</span>
                  <textarea
                    value={articleForm.content || ''}
                    onChange={(e) => setArticleForm((f) => ({ ...f, content: e.target.value }))}
                    placeholder="نص المقال الكامل يظهر في صفحة المدونة"
                    rows={8}
                  />
                </label>
                <div className={styles.field}>
                  <span>الصورة</span>
                  {articleForm.image ? (
                    <div className={styles.imageRow}>
                      <img src={articleForm.image} alt="" className={styles.previewImg} />
                      <div className={styles.imageActions}>
                        <input
                          ref={articleFileRef}
                          type="file"
                          accept="image/*"
                          onChange={onArticleImageChange}
                          className={styles.hiddenInput}
                          aria-label="تغيير الصورة"
                        />
                        <button type="button" className={styles.secondaryBtn} onClick={triggerArticleFile}>تغيير الصورة</button>
                        <button type="button" className={styles.dangerBtn} onClick={removeArticleImage}>إزالة الصورة</button>
                      </div>
                    </div>
                  ) : (
                    <input type="file" accept="image/*" onChange={onArticleImageChange} />
                  )}
                </div>
                <div className={styles.formActions}>
                  <button type="button" className={styles.submitBtn} onClick={saveArticle}>حفظ</button>
                  <button type="button" className={styles.secondaryBtn} onClick={cancelArticleForm}>إلغاء</button>
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

export default AdminDashboard;
