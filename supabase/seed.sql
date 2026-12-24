-- Sample Help Center content (safe to run once after migrations). Edit/replace via the admin Help Center UI.
insert into public.help_articles (category_id, question_ar, question_en, answer_ar, answer_en, keywords, is_published, is_popular)
select c.id,
  'كيف أحول عملة افتراضية إلى عضو آخر؟','How do I transfer virtual currency to another member?',
  'افتح صفحة المحفظة، أدخل اسم المستخدم للمستلم والمبلغ، ثم أكّد التحويل. العملة افتراضية ولا قيمة نقدية لها.',
  'Open the Wallet page, enter the recipient''s username and the amount, then confirm. The currency is virtual and has no real-money value.',
  'تحويل ارسال رصيد محفظة transfer send balance wallet', true, true
from public.help_categories c where c.slug = 'currency'
  and not exists (select 1 from public.help_articles a where a.question_en = 'How do I transfer virtual currency to another member?');
insert into public.help_articles (category_id, question_ar, question_en, answer_ar, answer_en, keywords, is_published, is_popular)
select c.id,
  'كيف أطلب ترقية في الرتبة؟','How do I request a rank promotion?',
  'من صفحة طلبات الرتب اختر الرتبة التالية واكتب سبب الطلب. تتم المراجعة يدوياً ولا تحدث الترقية تلقائياً.',
  'From the Rank Requests page choose the next rank and explain your reason. Requests are reviewed manually; promotions are never automatic.',
  'ترقية رتبه طلب promotion rank request', true, true
from public.help_categories c where c.slug = 'ranks'
  and not exists (select 1 from public.help_articles a where a.question_en = 'How do I request a rank promotion?');
