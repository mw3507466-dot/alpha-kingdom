import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

const tabs = [
  { id: 'accounts', icon: '💳', title: 'الحسابات', desc: 'حسابات الأعضاء والإدارة والاحتياطي والمشاريع والجوائز والديون.' },
  { id: 'services', icon: '💸', title: 'الخدمات', desc: 'التحويلات وصرف المستحقات والاسترداد وكشوف الحساب.' },
  { id: 'loans', icon: '🤝', title: 'القروض', desc: 'طلبات القروض والأقساط والكفيل ومتابعة السداد.' },
  { id: 'invest', icon: '📈', title: 'الاستثمار', desc: 'تمويل المشاريع وتوزيع الأرباح وتسجيل الخسائر.' },
  { id: 'rewards', icon: '🏅', title: 'المكافآت', desc: 'نقاط الولاء وحسابات VIP ومكافآت الالتزام.' },
  { id: 'reports', icon: '📋', title: 'التقارير', desc: 'كشوف الحساب وسجلات التحويلات والقروض والأرباح.' },
] as const;

const accounts = [
  ['👤', 'حساب شخصي', 'للأعضاء: رصيد وتحويلات وكشف حساب.'],
  ['🛡️', 'حساب الإدارة', 'مصروفات وإيرادات إدارة المملكة.'],
  ['🚨', 'حساب احتياطي', 'للطوارئ والتعويضات العاجلة.'],
  ['🏗️', 'حساب المشاريع', 'رأس مال المشاريع والاستثمارات.'],
  ['🏆', 'حساب الجوائز', 'جوائز المسابقات والمكافآت.'],
  ['📒', 'حساب الديون', 'القروض والأقساط والتسويات.'],
];
const services = ['فتح وإغلاق الحسابات','تحويل بين الأعضاء','تحويلات جماعية','صرف المستحقات والتعويضات','استرداد المبالغ','تجميد حساب عند الضرورة','إصدار كشف حساب'];
const reports = ['كشف حساب لكل عضو','سجل القروض والديون','سجل التحويلات المالية','سجل الإيرادات والمصروفات','تقرير الأرباح والخسائر','تقرير المشاريع والاستثمارات','تقرير النشاط المالي'];
const banks = [
  ['🏛️','البنك المركزي','الإشراف على النظام المالي العام'],
  ['🏦','البنك التجاري','الحسابات والتحويلات والخدمات'],
  ['📈','بنك الاستثمار','تمويل المشاريع والاستثمارات'],
  ['🐖','بنك الادخار','حفظ الأموال وتنمية المدخرات'],
  ['🌱','بنك التنمية','دعم الأعضاء والمشاريع'],
  ['🤝','بنك التمويل','القروض والديون'],
  ['🏆','بنك الجوائز','المكافآت والمسابقات'],
];

export default function Bank() {
  const [tab, setTab] = useState<(typeof tabs)[number]['id']>('accounts');
  const [amount, setAmount] = useState(1000);
  const [months, setMonths] = useState(4);
  const [capital, setCapital] = useState(10000);
  const [rate, setRate] = useState(10);
  const installment = useMemo(() => Math.ceil(amount / Math.max(1, months)), [amount, months]);
  const profit = Math.round(capital * rate / 100);
  const active = tabs.find((t) => t.id === tab)!;

  return (
    <div className="space-y-4 max-w-5xl" dir="rtl">
      <section className="card text-center space-y-3 overflow-hidden">
        <div className="text-6xl">🏦</div>
        <h1 className="text-3xl md:text-4xl font-bold brand">بنك ألفا</h1>
        <p className="muted">الأنظمة المالية للنقابات — حسابات، تحويلات، قروض، استثمار، مكافآت وتقارير في مكان واحد.</p>
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="card"><b className="text-xl">6</b><br /><span className="muted">أنواع حسابات</span></div>
          <div className="card"><b className="text-xl">7</b><br /><span className="muted">خدمات مالية</span></div>
          <div className="card"><b className="text-xl">7</b><br /><span className="muted">بنوك متخصصة</span></div>
        </div>
        <p className="muted text-sm">دي واجهة تنظيم وحاسبات توضيحية؛ تنفيذ التحويلات والقروض الحقيقي محتاج ربط قاعدة بيانات البنك.</p>
      </section>

      <nav className="grid grid-cols-3 md:grid-cols-6 gap-2" aria-label="أقسام البنك">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`btn ${tab === t.id ? 'btn-gold' : ''}`} aria-pressed={tab === t.id}>
            <span className="text-xl block">{t.icon}</span>{t.title}
          </button>
        ))}
      </nav>

      <section className="card space-y-4">
        <div><h2 className="text-2xl font-bold">{active.icon} {active.title}</h2><p className="muted">{active.desc}</p></div>

        {tab === 'accounts' && <div className="grid md:grid-cols-2 gap-3">{accounts.map(([icon, title, desc]) => (
          <article className="card space-y-2" key={title}><div className="text-3xl">{icon}</div><h3 className="font-bold text-lg">{title}</h3><p className="muted">{desc}</p></article>
        ))}</div>}

        {tab === 'services' && <>
          <div className="grid md:grid-cols-2 gap-3">{services.map((s) => <div className="card" key={s}>💠 {s}</div>)}</div>
          <div className="flex flex-wrap gap-2"><Link className="btn btn-gold" to="/wallet">محفظتي والتحويلات</Link><Link className="btn" to="/shop">المتجر</Link></div>
        </>}

        {tab === 'loans' && <div className="space-y-4">
          <div className="grid md:grid-cols-2 gap-3">
            <label className="card">قيمة القرض
              <input className="input w-full mt-2" type="number" min="1" value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))} />
            </label>
            <label className="card">مدة السداد بالأقساط
              <input className="input w-full mt-2" type="number" min="1" max="24" value={months} onChange={(e) => setMonths(Math.min(24, Math.max(1, Number(e.target.value))))} />
            </label>
          </div>
          <div className="card text-center"><span className="muted">القسط التوضيحي</span><div className="text-3xl font-bold brand">{installment.toLocaleString('ar-EG')}</div><span className="muted">كل قسط × {months}</span></div>
          <ul className="grid md:grid-cols-2 gap-2">{['تسجيل الديون المستحقة','تمديد مدة السداد','تسوية الديون','متابعة التأخر عن السداد','إمكانية وجود كفيل'].map((x) => <li className="card" key={x}>❖ {x}</li>)}</ul>
        </div>}

        {tab === 'invest' && <div className="space-y-4">
          <div className="grid md:grid-cols-2 gap-3">
            <label className="card">رأس مال المشروع<input className="input w-full mt-2" type="number" min="0" value={capital} onChange={(e) => setCapital(Math.max(0, Number(e.target.value)))} /></label>
            <label className="card">نسبة الربح ٪<input className="input w-full mt-2" type="number" min="0" max="100" value={rate} onChange={(e) => setRate(Math.min(100, Math.max(0, Number(e.target.value))))} /></label>
          </div>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="card"><span className="muted">الربح التوضيحي</span><div className="text-2xl font-bold brand">{profit.toLocaleString('ar-EG')}</div></div>
            <div className="card"><span className="muted">الإجمالي بعد الربح</span><div className="text-2xl font-bold brand">{(capital + profit).toLocaleString('ar-EG')}</div></div>
          </div>
          <p className="muted">النظام يشمل توزيع الأرباح على المشاركين، تسجيل الخسائر، وتسوية الحسابات عند انتهاء المشروع.</p>
        </div>}

        {tab === 'rewards' && <div className="grid md:grid-cols-2 gap-3">
          {[['👑','حسابات VIP'],['⭐','نقاط الولاء'],['💎','مكافآت كبار المودعين'],['✅','مكافآت الالتزام المالي'],['🎁','عروض وخصومات مصرفية'],['🎉','مكافآت المناسبات والإنجازات']].map(([icon, title]) => (
            <article className="card text-center space-y-2" key={title}><div className="text-4xl">{icon}</div><h3 className="font-bold">{title}</h3></article>
          ))}
        </div>}

        {tab === 'reports' && <div className="grid md:grid-cols-2 gap-3">{reports.map((r) => <div className="card" key={r}>📄 {r}</div>)}</div>}
      </section>

      <section className="card space-y-3">
        <h2 className="text-2xl font-bold">🏛️ أنواع البنوك داخل النقابة</h2>
        <div className="grid md:grid-cols-2 gap-3">{banks.map(([icon, title, desc]) => (
          <article className="card" key={title}><b>{icon} {title}</b><p className="muted">{desc}</p></article>
        ))}</div>
      </section>

      <section className="grid md:grid-cols-2 gap-3">
        <article className="card space-y-2"><h2 className="text-xl font-bold">📌 مصادر دخل البنك</h2><p className="muted">تبرعات الأعضاء، رسوم الخدمات، عوائد الفعاليات والمسابقات، مساهمات النقابات المتحالفة، المشاريع الافتراضية والاشتراكات.</p></article>
        <article className="card space-y-2"><h2 className="text-xl font-bold">⚖️ الرقابة والمحاسبة</h2><p className="muted">منع التلاعب بالأرصدة والتحويل دون إذن، مراجعة العمليات، تقارير دورية، شكاوى وتحقيق في العمليات المشبوهة.</p></article>
      </section>

      <p className="card text-center font-semibold">🏦 النظام المالي الناجح يعتمد على الشفافية والتنظيم وحفظ حقوق جميع الأعضاء</p>
    </div>
  );
}
