import { OFFICIAL_GUILDS, guildDisplayName, GUILD_FLAGS } from './guilds';
import { HIERARCHY } from './roles';

// Kingdom assistant: answers from the site's own data, no outside services.
export function assistantAnswer(question: string, lang: string): string {
  const q = question.toLowerCase();
  const ar = lang === 'ar';
  const has = (...words: string[]) => words.some((w) => q.includes(w));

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
      'رئيس',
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
      ? `الهيكل الإداري:\n${seats}\nوكل فرع فيه أكتر من أدمن، والمبرمج هو اللي يعيّن شاغلي المناصب. تفاصيل الرتب في صفحة الرتب.`
      : `The hierarchy:\n${seats}\nEvery branch has several admins, and the programmer appoints who holds each seat. Rank details are on the Ranks page.`;
  }
  if (
    has('ألعاب', 'العاب', 'لعبة', 'كازينو', 'نقاط', 'فلوس', 'game', 'casino', 'points', 'money')
  ) {
    return ar
      ? 'الكازينو في صفحة الألعاب 🎰: بلاك جاك ونرد وتخمين وسلوت وعجلة حظ، وكمان ألعاب مهارة مكسبها على قد أدائك بحد يومي. كله بنقاط افتراضية بس، وفيه مهام وإنجازات ومتجر ألقاب.'
      : 'The Games page has a casino 🎰 (blackjack, dice, guess, slots and wheel) plus skill games: penalty kicks, target hunt, memory cards, reaction and dodge. Virtual points only, and skill rewards follow your performance with a daily cap.';
  }
  if (has('راتب', 'لقب', 'salary', 'title')) {
    return ar
      ? 'الرواتب نقاط افتراضية بيحددها المبرمج لو فعّلها لعضو، ومش مضمونة ولا بتتصرف لوحدها. الألقاب بتتمنح من الإدارة أو تشتريها من المتجر بالنقاط.'
      : 'Salaries are virtual points the programmer sets for a member when he enables them; they are not guaranteed and never pay out on their own. Titles are granted by admins or bought in the shop with points.';
  }
  if (has('قانون', 'قواعد', 'إنذار', 'انذار', 'طرد', 'rule', 'warn', 'kick', 'ban')) {
    return ar
      ? 'القواعد في صفحة القواعد. الأدمن يدي إنذار ويطلب الطرد، والمبرمج يوافق أو يرفض. الطرد النهائي للقيادة العليا بس.'
      : 'Rules are on the Rules page. Admins warn and request kicks; the top leadership approves or rejects. Permanent kicks are top-seat only.';
  }
  if (has('واتساب', 'جروب', 'انضم', 'whatsapp', 'join', 'group')) {
    return ar
      ? 'لو الإدارة حطت روابط انضمام للأقسام هتلاقيها في صفحة كل قسم وفي الدعم الفني. الموقع نفسه ميديرش جروبات واتساب ولا يقدر يضيفك لجروب، هو بيعرض الروابط اللي الإدارة حطتها بس.'
      : 'If the admins have added branch join links, they show on the branch page and in Support. The site does not manage WhatsApp groups and cannot add you to one; it only shows links the admins put there.';
  }
  if (has('سجل', 'حساب', 'دخول', 'register', 'login', 'account', 'email', 'بريد')) {
    return ar
      ? 'التسجيل بالاسم وكلمة السر بس، البريد الإلكتروني اختياري. اختار قسمك واكتب اسمك زي ما هو في الجروب، بالرموز والإيموجي عادي.'
      : 'Register with just a name and password; email is optional. Pick your branch and write your group name as-is, decorations included.';
  }
  if (has('سلام', 'مرحب', 'هلا', 'hello', 'hi')) {
    return ar
      ? 'أهلًا بيك في مملكة ألفا 👑 اسألني عن الأقسام أو الرتب أو الألعاب أو القوانين.'
      : 'Welcome to Alpha Kingdom 👑 Ask me about branches, ranks, games or rules.';
  }
  return ar
    ? 'أقدر أجاوبك عن الأقسام الستة، الهيكل الإداري والرتب، الألعاب والنقاط، الألقاب، والقوانين. جرّب تسأل عن واحدة منهم.'
    : 'I can answer about the six branches, hierarchy and ranks, games and points, titles, and rules. Try one of those.';
}
