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
      ? `الهيكل الإداري:\n${seats}\nوكل فرع فيه أكتر من أدمن. الرتب العليا ليها تاج خاص وراتب مضاعف، وتفاصيلها في صفحة الرتب.`
      : `The hierarchy:\n${seats}\nEvery branch has several admins. Top seats get a special crown and multiplied salary; see the Ranks page.`;
  }
  if (
    has('ألعاب', 'العاب', 'لعبة', 'كازينو', 'نقاط', 'فلوس', 'game', 'casino', 'points', 'money')
  ) {
    return ar
      ? 'الكازينو في صفحة الألعاب 🎰: بلاك جاك ونرد وتخمين وسلوت وعجلة حظ، برهان نقاط افتراضية بس. وكمان فيه مهام وإنجازات ومتجر ألقاب بالنقاط.'
      : 'The Games page has a casino 🎰 (blackjack, dice, guess, slots and wheel) plus skill games: penalty kicks, target hunt, memory cards, reaction and dodge. Virtual points only, and skill rewards follow your performance with a daily cap.';
  }
  if (has('راتب', 'لقب', 'salary', 'title')) {
    return ar
      ? 'الرواتب أسبوعية وبيعينها الرئيس، والمؤسس بياخد ٣ أضعاف والإمبراطور الضعف. الألقاب بتتمنح من الإدارة أو تشتريها من المتجر بالنقاط.'
      : 'Salaries are weekly, set by the president; founder gets triple, emperor double. Titles are granted by admins or bought in the shop with points.';
  }
  if (has('قانون', 'قواعد', 'إنذار', 'انذار', 'طرد', 'rule', 'warn', 'kick', 'ban')) {
    return ar
      ? 'القواعد في صفحة القواعد. الأدمن يدي إنذار ويطلب الطرد، والرئيس يوافق أو يرفض. الطرد النهائي للقيادة العليا بس.'
      : 'Rules are on the Rules page. Admins warn and request kicks; the top leadership approves or rejects. Permanent kicks are top-seat only.';
  }
  if (has('واتساب', 'جروب', 'انضم', 'whatsapp', 'join', 'group')) {
    return ar
      ? 'روابط انضمام الأقسام على واتساب موجودة في صفحة كل قسم وفي الدعم الفني. الموقع نفسه ميديرش جروبات واتساب، هو بيعرض الروابط بس.'
      : 'WhatsApp join links for each branch are on the branch page and Support. The site only shows the links; it does not manage WhatsApp groups.';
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
    ? 'أقدر أجاوبك عن الأقسام الستة، الهيكل الإداري والرتب، الألعاب والنقاط، الرواتب والألقاب، القوانين، وروابط واتساب. جرّب تسأل عن واحدة منهم.'
    : 'I can answer about the six branches, hierarchy and ranks, games and points, salaries and titles, rules, and WhatsApp links. Try one of those.';
}
