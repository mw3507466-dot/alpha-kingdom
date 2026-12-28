import { OFFICIAL_GUILDS, guildDisplayName, GUILD_FLAGS } from './guilds';
import { HIERARCHY } from './roles';

// Kingdom assistant: answers from the site's own data, no outside services.
export function assistantAnswer(question: string, lang: string): string {
  const q = question.toLowerCase();
  const ar = lang === 'ar';
  const has = (...words: string[]) => words.some((w) => q.includes(w));

  if (has('مبرمج', 'programmer')) {
    return ar
      ? 'المبرمجين في القايمة اللي فوق، دوس «المبرمجين» هتفتح صفحة بطاقاتهم وأرقام ويوزرات واتساب بتاعتهم. هم مش قسم من أقسام المملكة الستة.'
      : 'The programmers are in the top menu: tap Programmers to open their cards with WhatsApp numbers and usernames. They are not one of the six kingdom branches.';
  }
  if (has('سؤال اليوم', 'سؤال المملكة', 'daily question')) {
    return ar
      ? 'سؤال المملكة اليومي في لوحة التحكم: 4 اختيارات وتختار إجابة واحدة بس. النتيجة بتظهر تاني يوم، والإجابة الصح بتاخد 50 نقطة، وكل يوم صح ورا بعض بيكبر سلسلة الصح بتاعتك.'
      : "The daily kingdom question is on the dashboard: 4 choices, one answer only. The result shows the next day, a correct answer earns 50 points, and consecutive correct days grow your streak.";
  }
  if (has('بلاغ', 'إبلاغ', 'ابلاغ', 'report')) {
    return ar
      ? 'الإبلاغ للأدمن بس، من بروفايل العضو أو صفحة البلاغات. اللي اتبلغ عنه بيعرف السبب وعدد البلاغات من غير ما يعرف مين بلّغ. لو انت عضو عادي وعندك مشكلة، كلم الدعم الفني.'
      : 'Reporting is for admins only, from a member profile or the Reports page. The reported member sees the reason and the count, never who reported them. Regular members should contact Support instead.';
  }
  if (has('يوزر', 'اسم المستخدم', 'تغيير الاسم', 'username')) {
    return ar
      ? 'تغيير اليوزر من الإعدادات مرة كل 10 أيام، والدخول بيبقى باليوزر الحالي بس. الاسم القديم بيتحجز لك يوم واحد تقدر ترجع له فيه، وبعدها يتفتح لغيرك.'
      : 'You can change your username in Settings once every 10 days, and you log in with the current username only. Your old name is held for you for one day so you can switch back, then it opens up for others.';
  }
  if (has('عضو جديد', 'بداية', 'ابدأ', 'ابدا', 'onboarding', 'new member')) {
    return ar
      ? 'العضو الجديد بيبدأ بـ200 عملة، وفيه 3 خطوات كل واحدة بـ100: حط صورتك ونبذة عنك، العب أول لعبة، وجاوب سؤال اليوم.'
      : 'New members start with 200 coins, plus 3 steps worth 100 each: add your photo and bio, play your first game, and answer the daily question.';
  }
  if (has('مرتب', 'راتب', 'salary')) {
    return ar
      ? 'المرتبات نقاط افتراضية بيحددها ويصرفها المؤسس أو نائب المؤسس والمبرمجين بس، وكل عضو مرتب كل 10 أيام على الأقل بين كل صرفة والتانية. مرتبك بيبان في لوحة التحكم لو متعين لك مرتب.'
      : 'Salaries are virtual points set and paid only by the president, the founder, or the vice founder, at most once every 10 days per member. Your salary shows on the dashboard if one is set for you.';
  }
  if (
    has(
      'قسم',
      'أقسام',
      'اقسام',
      'فروع',
      'فرع',
      'branch',
      'guild',
      'zero',
      'king',
      'fire',
      'eclipse',
      'stellar',
      'nova',
    )
  ) {
    const names = OFFICIAL_GUILDS.map((g) => `${GUILD_FLAGS} ${guildDisplayName(g.name)}`).join(
      '\n',
    );
    return ar
      ? `أقسام المملكة الستة:\n${names}\nادخل أي قسم من صفحة الأقسام عشان تشوف أعضاءه وأدمنه وأرقامه.`
      : `The six kingdom branches:\n${names}\nOpen any branch from the Guilds page to see its members, admins and numbers.`;
  }
  if (
    has(
      'رتب',
      'مؤسس',
      'إمبراطور',
      'امبراطور',
      'مؤسس',
      'أدمن',
      'ادمن',
      'rank',
      'founder',
      'emperor',
      'admin',
    )
  ) {
    const seats = HIERARCHY.map((h, i) => `${i + 1}. ${h.icon} ${ar ? h.name_ar : h.name_en}`).join(
      '\n',
    );
    return ar
      ? `الهيكل الإداري:\n${seats}\nوكل فرع فيه أكتر من أدمن، والمؤسس هو اللي يعيّن شاغلي المناصب. تفاصيل الرتب في صفحة الرتب.`
      : `The hierarchy:\n${seats}\nEvery branch has several admins, and the president appoints who holds each seat. Rank details are on the Ranks page.`;
  }
  if (
    has('ألعاب', 'العاب', 'لعبة', 'نقاط', 'فلوس', 'game', 'points', 'money')
  ) {
    return ar
      ? 'ألعاب صفحة الألعاب 🎰: بلاك جاك وتخمين وسلوت وعجلة حظ، وكمان ألعاب مهارة مكسبها على قد أدائك بحد يومي. كله بنقاط افتراضية بس، وفيه مهام وإنجازات ومتجر ألقاب.'
      : 'The Games page has blackjack, guess, slots and wheel, plus skill games: penalty kicks, target hunt, memory cards, reaction and dodge. Virtual points only, and skill rewards follow your performance with a daily cap.';
  }
  if (has('لقب', 'title')) {
    return ar
      ? 'الألقاب بتتمنح من الإدارة أو تشتري تغيير اللقب من المتجر بالنقاط.'
      : 'Titles are granted by admins, or you can buy a title change in the shop with points.';
  }
  if (has('قانون', 'قواعد', 'إنذار', 'انذار', 'طرد', 'rule', 'warn', 'kick', 'ban')) {
    return ar
      ? 'القواعد في صفحة القواعد. الأدمن يدي إنذار ويطلب الطرد، والمؤسس يوافق أو يرفض. الطرد النهائي للقيادة العليا بس.'
      : 'Rules are on the Rules page. Admins warn and request kicks; the top leadership approves or rejects. Permanent kicks are top-seat only.';
  }
  if (has('واتساب', 'جروب', 'انضم', 'whatsapp', 'join', 'group')) {
    return ar
      ? 'روابط انضمام الأقسام، لو الإدارة حطتها، هتلاقيها في صفحة كل قسم. وجهات الدعم الفني في صفحة الدعم وكل بطاقة فيها زرار واتساب. الموقع نفسه ميديرش جروبات واتساب ولا يقدر يضيفك لجروب.'
      : 'If the admins have added branch join links, they show on the branch page and in Support. The site does not manage WhatsApp groups and cannot add you to one; it only shows links the admins put there.';
  }
  if (has('سجل', 'حساب', 'دخول', 'register', 'login', 'account', 'email', 'بريد')) {
    return ar
      ? 'التسجيل باليوزر وكلمة السر بس، البريد الإلكتروني واختيار القسم اختياريين. اكتب اسمك زي ما هو في الجروب، بالرموز والإيموجي عادي.'
      : 'Register with just a username and password; email and branch are optional. Write your group name as-is, decorations included.';
  }
  if (has('سلام', 'مرحب', 'هلا', 'hello') || /\bhi\b/.test(q)) {
    return ar
      ? 'أهلًا بيك في مملكة ألفا 👑 اسألني عن الأقسام أو الرتب أو الألعاب أو القوانين.'
      : 'Welcome to Alpha Kingdom 👑 Ask me about branches, ranks, games or rules.';
  }
  return ar
    ? 'أقدر أجاوبك عن الأقسام الستة والمبرمجين، الرتب، الألعاب، سؤال اليوم، المرتبات، تغيير اليوزر، الإبلاغ، بداية العضو الجديد، والقوانين. جرّب تسأل عن واحدة منهم.'
    : 'I can answer about the six branches and the programmers, ranks, games, the daily question, salaries, username changes, reporting, new-member steps, and rules. Try one of those.';
}
