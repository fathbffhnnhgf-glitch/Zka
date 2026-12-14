export const DECORATION_LANGUAGES = [
  ['ar', 'العربية'], ['en', 'English'], ['fr', 'Français'], ['es', 'Español'], ['de', 'Deutsch'], ['it', 'Italiano'], ['pt', 'Português'], ['nl', 'Nederlands'], ['ru', 'Русский'], ['uk', 'Українська'], ['pl', 'Polski'], ['cs', 'Čeština'], ['el', 'Ελληνικά'], ['tr', 'Türkçe'], ['fa', 'فارسی'], ['ur', 'اردو'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['pa', 'ਪੰਜਾਬੀ'], ['gu', 'ગુજરાતી'], ['ta', 'தமிழ்'], ['te', 'తెలుగు'], ['mr', 'मराठी'], ['ne', 'नेपाली'], ['zh-hans', '中文（简体）'], ['zh-hant', '中文（繁體）'], ['ja', '日本語'], ['ko', '한국어'], ['vi', 'Tiếng Việt'], ['th', 'ไทย'], ['id', 'Bahasa Indonesia'], ['ms', 'Bahasa Melayu'], ['sw', 'Kiswahili'], ['he', 'עברית'], ['ku', 'Kurdî'], ['ps', 'پښتو'], ['az', 'Azərbaycanca'], ['kk', 'Қазақша'], ['uz', 'Oʻzbekcha'], ['hy', 'Հայերեն'], ['ka', 'ქართული'], ['am', 'አማርኛ'], ['so', 'Soomaali'], ['ha', 'Hausa'], ['yo', 'Yorùbá'], ['zu', 'isiZulu'], ['sv', 'Svenska'], ['no', 'Norsk'], ['da', 'Dansk'], ['fi', 'Suomi'], ['ro', 'Română'], ['hu', 'Magyar'], ['bg', 'Български'], ['sr', 'Српски'], ['hr', 'Hrvatski'], ['bs', 'Bosanski'], ['sq', 'Shqip'], ['fil', 'Filipino'], ['km', 'ភាសាខ្មែរ'], ['lo', 'ລາວ'], ['my', 'မြန်မာ'], ['si', 'සිංහල'], ['mn', 'Монгол'], ['other', 'لغة أخرى / أي لغة']
];
export const DECORATION_PAGE_SIZE = 12;
export function decorationLanguageKeyboard(page = 0) {
  const count = Math.ceil(DECORATION_LANGUAGES.length / DECORATION_PAGE_SIZE);
  const safe = Math.max(0, Math.min(count - 1, Number(page) || 0));
  const rows = [];
  const items = DECORATION_LANGUAGES.slice(safe * DECORATION_PAGE_SIZE, (safe + 1) * DECORATION_PAGE_SIZE);
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2).map(([id, label]) => ({ text: label, callback_data: 'declang:' + id })));
  const nav = [];
  if (safe) nav.push({ text: '⬅️ السابق', callback_data: 'declangpage:' + (safe - 1) });
  if (safe < count - 1) nav.push({ text: 'التالي ➡️', callback_data: 'declangpage:' + (safe + 1) });
  if (nav.length) rows.push(nav);
  rows.push([{ text: '↩️ رجوع للأقسام', callback_data: 'menu' }]);
  return { inline_keyboard: rows };
}
const LATIN = {
  full: (c) => /[A-Za-z0-9]/.test(c) ? String.fromCodePoint(c.charCodeAt(0) + 0xfee0) : c,
  circled: (c) => /[A-Z]/.test(c) ? String.fromCodePoint(0x24b6 + c.charCodeAt(0) - 65) : /[a-z]/.test(c) ? String.fromCodePoint(0x24d0 + c.charCodeAt(0) - 97) : /[1-9]/.test(c) ? String.fromCodePoint(0x2460 + Number(c) - 1) : c,
  bold: (c) => /[A-Z]/.test(c) ? String.fromCodePoint(0x1d400 + c.charCodeAt(0) - 65) : /[a-z]/.test(c) ? String.fromCodePoint(0x1d41a + c.charCodeAt(0) - 97) : c,
  italic: (c) => /[A-Z]/.test(c) ? String.fromCodePoint(0x1d434 + c.charCodeAt(0) - 65) : /[a-z]/.test(c) ? String.fromCodePoint(0x1d44e + c.charCodeAt(0) - 97) : c,
  fraktur: (c) => /[A-Z]/.test(c) ? String.fromCodePoint(0x1d504 + c.charCodeAt(0) - 65) : /[a-z]/.test(c) ? String.fromCodePoint(0x1d51e + c.charCodeAt(0) - 97) : c
};
const ARABIC_FORMS = [
  { ا: 'ﺍ', ب: 'ﺏ', ت: 'ﺕ', ث: 'ﺙ', ج: 'ﺝ', ح: 'ﺡ', خ: 'ﺥ', د: 'ﺩ', ذ: 'ﺫ', ر: 'ﺭ', ز: 'ﺯ', س: 'ﺱ', ش: 'ﺵ', ص: 'ﺹ', ض: 'ﺽ', ط: 'ﻁ', ظ: 'ﻅ', ع: 'ﻉ', غ: 'ﻍ', ف: 'ﻑ', ق: 'ﻕ', ك: 'ﻙ', ل: 'ﻝ', م: 'ﻡ', ن: 'ﻥ', ه: 'ﻩ', و: 'ﻭ', ي: 'ﻱ', ة: 'ﺓ', ى: 'ﻯ' },
  { ا: 'ﺎ', ب: 'ﺐ', ت: 'ﺖ', ث: 'ﺚ', ج: 'ﺞ', ح: 'ﺢ', خ: 'ﺦ', د: 'ﺪ', ذ: 'ﺬ', ر: 'ﺮ', ز: 'ﺰ', س: 'ﺴ', ش: 'ﺸ', ص: 'ﺼ', ض: 'ﻀ', ط: 'ﻄ', ظ: 'ﻈ', ع: 'ﻌ', غ: 'ﻐ', ف: 'ﻔ', ق: 'ﻘ', ك: 'ﻜ', ل: 'ﻠ', م: 'ﻤ', ن: 'ﻨ', ه: 'ﻬ', و: 'ﻮ', ي: 'ﻴ', ة: 'ﺔ', ى: 'ﻰ' }
];
const styles = [
  ['حروف كاملة العرض', 'full', '〔', '〕'], ['حروف دائرية', 'circled', '『', '』'], ['حروف عريضة', 'bold', '〘', '〙'], ['حروف مائلة', 'italic', '╭', '╮'], ['حروف فخمة', 'fraktur', '❮', '❯'], ['حروف عربية أصلية', 0, '⌜', '⌝'], ['حروف عربية ممتدة', 1, '╰', '╯'],
  ['حروف مع نقاط علوية', '\\u0307', '✧', '✧'], ['حروف مع خط سفلي', '\\u0332', '⟦', '⟧'], ['حروف بخط مزدوج', '\\u0333', '═', '═'], ['حروف مشطوبة', '\\u0336', '〘', '〙'], ['حروف بتمويج', '\\u0303', '〰', '〰'], ['حروف بحلقة', '\\u030a', '◌', '◌'], ['حروف بتاج', '\\u030c', '♛', '♛'], ['حروف بنقطتين', '\\u0308', '❖', '❖'], ['حروف بنقاط سفلية', '\\u0323', '﹒', '﹒'], ['حروف بلمعة', '\\u030b', '✦', '✦'], ['علوي وسفلي', '\\u0305\\u0332', '╭', '╮'], ['نقاط وتسطير', '\\u0307\\u0332', '✧', '✧'], ['تمويج مزدوج', '\\u0303\\u0331', '≈', '≈'], ['لمعة مزدوجة', '\\u0308\\u0333', '✺', '✺'], ['قوس ونقطة', '\\u0302\\u0323', '❀', '❀'], ['خطاف علوي', '\\u0309', '❧', '❧'], ['إطار دائري للحروف', '\\u20dd', '◉', '◉'], ['إطار ماسي للحروف', '\\u20df', '◇', '◇'], ['شرطة علوية', '\\u0304', '˙', '˙'], ['خط مائل للحروف', '\\u0338', '╱', '╲'], ['حروف متباعدة', 'space', '‹', '›'], ['حروف ملكية', '\\u030c\\u0323', '♕', '♕'], ['زخرفة متوازنة', '\\u0305\\u0331', '⌁', '⌁']
];
function graphemes(text) { return typeof Intl.Segmenter === 'function' ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (x) => x.segment) : Array.from(text); }
function transform(segment, style) {
  const key = style[1];
  if (!/[\p{L}\p{N}]/u.test(segment)) return segment;
  if (key === 0 || key === 1) return ARABIC_FORMS[key][segment] || segment;
  if (typeof key === 'string' && LATIN[key]) {
    const mapped = LATIN[key](segment);
    if (mapped !== segment) return mapped;
    const fallback = { full: '\u0305', circled: '\u20dd', bold: '\u0332', italic: '\u0338', fraktur: '\u030c' }[key] || '\u0307';
    return segment + fallback;
  }
  if (key === 'space') return segment + ' ';
  if (typeof key === 'string' && key.startsWith('\\u')) return segment + key.split('\\u').slice(1).map((hex) => String.fromCodePoint(parseInt(hex, 16))).join('');
  return segment;
}
export function decorateText(text, language = 'other') {
  const source = String(text ?? '');
  const parts = graphemes(source);
  if (!source.trim()) throw new Error('أرسل نصاً يحتوي على حروف أو أرقام.');
  if (!parts.some((part) => /[\p{L}\p{N}]/u.test(part))) throw new Error('النص المرسل لا يحتوي على حروف أو أرقام.');
  if (parts.length > 160) throw new Error('الحد الأقصى للنص هو 160 حرفاً تقريباً حتى تظهر الأنماط الثلاثون كاملة.');
  const languageLabel = (DECORATION_LANGUAGES.find(([id]) => id === language) || ['', 'لغة أخرى / أي لغة'])[1];
  return styles.map((style, index) => ({ id: index + 1, label: style[0], language: languageLabel, value: style[2] + parts.map((part) => transform(part, style)).join('') + style[3] }));
}
export function decorationOptionsKeyboard() {
  const rows = [];
  for (let start = 1; start <= styles.length; start += 5) rows.push(styles.slice(start - 1, start + 4).map((_, i) => ({ text: String(start + i).padStart(2, '0'), callback_data: 'decorpick:' + (start + i) })));
  rows.push([{ text: '✍️ زخرفة نص آخر', callback_data: 'cat:decorate' }, { text: '↩️ تغيير القسم', callback_data: 'menu' }]);
  return { inline_keyboard: rows };
}


export const DECORATION_SECTIONS = [
  ['english', 'English ❤️🪄', 'اكتب النص الإنجليزي الذي تريد زخرفته.'],
  ['arabic', 'زخرفة عربية 🪄💖', 'اكتب النص العربي الذي تريد زخرفته.'],
  ['shortcuts', 'اختصارات كيبورد 📝🪄', 'اكتب اسم التطبيق أو المجال، وسأولد اختصارات كيبورد مفيدة ومرتبة.'],
  ['names', 'أسماء جاهزة 🥰', 'اكتب نوع الأسماء أو المناسبة، وسأولد أسماء جاهزة مزخرفة.'],
  ['bios', 'صنع بايو جاهزه 📕🔪', 'اكتب المجال أو الشخصية، وسأولد بايوهات جاهزة قصيرة ومزخرفة.'],
  ['groups', 'وصفات كروبات وقنوات 🛍️', 'اكتب موضوع القروب أو القناة، وسأولد وصفاً جذاباً جاهزاً.'],
  ['snippets', 'نبذات جاهزه - 🦄', 'اكتب الموضوع أو الأسلوب، وسأولد نبذات قصيرة جاهزة.'],
  ['symbols', 'رموز للزخرفه 🧸🎈', 'اكتب الكلمة أو اختر موضوعاً، وسأولد رموزاً وفواصل زخرفية مناسبة.'],
  ['months', 'شهور السنه مرتبه. 💜', 'سأرسل أسماء الشهور مرتبة بصياغة مزخرفة وجاهزة للنسخ.'],
  ['image-text', 'كتابة على الصور • 💙', 'اكتب المناسبة أو الفكرة، وسأولد نصاً قصيراً مناسباً للكتابة على صورة.']
];

export function decorationSectionsKeyboard() {
  const rows = [
    [DECORATION_SECTIONS[0], DECORATION_SECTIONS[1]],
    [DECORATION_SECTIONS[2], DECORATION_SECTIONS[3]],
    [DECORATION_SECTIONS[4]],
    [DECORATION_SECTIONS[5]],
    [DECORATION_SECTIONS[6], DECORATION_SECTIONS[7]],
    [DECORATION_SECTIONS[8]],
    [DECORATION_SECTIONS[9]]
  ].map((row) => row.map(([id, label]) => ({ text: label, callback_data: 'decsec:' + id })));
  rows.push([{ text: '↩️ تغيير القسم', callback_data: 'menu' }]);
  return { inline_keyboard: rows };
}

export function getDecorationSection(id) {
  return DECORATION_SECTIONS.find(([sectionId]) => sectionId === id) || null;
}

export function buildDecorationPrompt(sectionId, input) {
  const section = getDecorationSection(sectionId);
  if (!section) throw new Error('قسم الزخرفة غير متاح.');
  const request = String(input || '').trim();
  const common = 'أنت مولد محتوى عربي/إنجليزي للنسخ في Telegram. أخرج النتيجة النهائية فقط دون مقدمات أو عناوين أو شرح أو علامات اقتباس أو Markdown. استخدم رموز Unicode قابلة للنسخ، ولا تذكر أنك ذكاء اصطناعي.';
  const instructions = {
    english: 'زخرف النص الإنجليزي التالي بحروف وأشكال متنوعة، وحافظ على معناه. أخرج عدة خيارات قصيرة.',
    arabic: 'زخرف النص العربي التالي بحروف ورموز Unicode متنوعة وقابلة للنسخ، وحافظ على معناه. أخرج عدة خيارات قصيرة.',
    shortcuts: 'أنشئ قائمة اختصارات كيبورد مفيدة ومرتبة للمجال المطلوب، مع اسم الاختصار ووظيفته.',
    names: 'أنشئ 12 اسماً جاهزاً ومميزاً ومزخرفاً مناسباً للموضوع المطلوب.',
    bios: 'أنشئ 8 بايوهات قصيرة جاهزة ومزخرفة، مناسبة للموضوع المطلوب.',
    groups: 'أنشئ 5 أوصاف جذابة قصيرة ومزخرفة لقروب أو قناة، مناسبة للموضوع المطلوب.',
    snippets: 'أنشئ 8 نبذات قصيرة جاهزة ومزخرفة مناسبة للموضوع المطلوب.',
    symbols: 'أنشئ مجموعة رموز وفواصل وزخارف Unicode مناسبة للموضوع، كل خيار في سطر قابل للنسخ.',
    months: 'اكتب شهور السنة الاثني عشر مرتبة، بصياغة مزخرفة واضحة وقابلة للنسخ، دون أي شرح.',
    'image-text': 'أنشئ 8 عبارات قصيرة مزخرفة تصلح للكتابة على الصور، مناسبة للمناسبة أو الموضوع المطلوب.'
  }[sectionId];
  return common + '\nالمطلوب: ' + instructions + '\nمدخل المستخدم: ' + (request || 'أنشئ خيارات عامة جميلة ومتنوعة.');
}
