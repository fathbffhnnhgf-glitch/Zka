// قوائم بوت Telegram للمحادثة وزخرفة النصوص والعبارات
export const CATEGORIES = {
  general: { id: 'general', mode: 'general', label: '💬 سؤال وجواب عام', description: 'اسأل عن أي موضوع أو اطلب مساعدة عامة' },
  explain: { id: 'explain', mode: 'explain', label: '📚 شرح مفصل', description: 'شرح كامل خطوة بخطوة مع أمثلة' },
  code: { id: 'code', mode: 'code', label: '💻 كتابة وشرح الأكواد', description: 'إنشاء كود كامل أو شرحه أو تصحيحه' },
  translate: { id: 'translate', mode: 'translate', label: '🌍 ترجمة النصوص', description: 'ترجمة دقيقة بين اللغات' },
  summarize: { id: 'summarize', mode: 'summarize', label: '📝 تلخيص النصوص', description: 'تلخيص النصوص والمقالات والنقاط' },
  writing: { id: 'writing', mode: 'writing', label: '✍️ كتابة وصياغة', description: 'مقالات ورسائل وإعادة صياغة وتحرير' },
  decorate: { id: 'decorate', mode: 'decorate', label: '✨ زخرفة النصوص', description: 'زخرفة كل حرف بأشكال Unicode مختلفة قابلة للنسخ' },
  phrases: { id: 'phrases', mode: 'phrases', label: '🪶 عبارات منوعة', description: 'توليد عبارة قصيرة مزخرفة من سطرين بالذكاء الاصطناعي دون تكرار' }
};

export const CATEGORY_IDS = Object.keys(CATEGORIES);

export const LANGUAGES = [
  ['python', 'Python'], ['javascript', 'JavaScript'], ['typescript', 'TypeScript'], ['java', 'Java'],
  ['c', 'C'], ['cpp', 'C++'], ['csharp', 'C#'], ['go', 'Go'], ['rust', 'Rust'], ['php', 'PHP'],
  ['htmlcss', 'HTML/CSS'], ['sql', 'SQL'], ['bash', 'Bash'], ['kotlin', 'Kotlin'], ['swift', 'Swift'],
  ['dart', 'Dart / Flutter'], ['ruby', 'Ruby'], ['ask', 'سأحدد اللغة في طلبي']
];

export function categoryKeyboard() {
  const entries = Object.values(CATEGORIES);
  const rows = [];
  for (let i = 0; i < entries.length; i += 2) rows.push(entries.slice(i, i + 2).map((category) => ({ text: category.label, callback_data: 'cat:' + category.id })));
  return { inline_keyboard: rows };
}

export function languageKeyboard() {
  const rows = [];
  for (let i = 0; i < LANGUAGES.length; i += 2) rows.push(LANGUAGES.slice(i, i + 2).map(([id, label]) => ({ text: label, callback_data: 'lang:' + id })));
  rows.push([{ text: '↩️ رجوع للأقسام', callback_data: 'menu' }]);
  return { inline_keyboard: rows };
}

export function buildCategoryPrompt(categoryId, language, text) {
  const request = String(text || '').trim();
  if (categoryId === 'code') {
    const languageInstruction = language ? 'لغة البرمجة المطلوبة: ' + language + '.' : 'استخدم اللغة التي يحددها المستخدم، واسأله عنها إن كانت ضرورية ولم يحددها.';
    return languageInstruction + '\nاكتب حلاً كاملاً وصحيحاً وقابلاً للتشغيل، ولا تختصر الأجزاء المطلوبة. أضف شرح الاستخدام باختصار.\nطلب المستخدم:\n' + request;
  }
  if (categoryId === 'explain') return 'اشرح الموضوع شرحاً كاملاً ومنظماً باللغة التي يستخدمها المستخدم، مع أمثلة وخلاصة.\nالموضوع أو السؤال:\n' + request;
  if (categoryId === 'summarize') return 'لخّص النص التالي بدقة مع الحفاظ على الأفكار الأساسية وعدم إضافة معلومات.\nالنص أو الموضوع:\n' + request;
  if (categoryId === 'translate') return 'ترجم النص التالي إلى اللغة التي يحددها المستخدم، وحافظ على المعنى والتنسيق.\nالنص واللغة المطلوبة:\n' + request;
  if (categoryId === 'writing') return 'نفّذ طلب الكتابة أو التحرير التالي بجودة عالية وبأسلوب طبيعي مناسب للجمهور.\nالطلب:\n' + request;
  return request;
}

// أدوات الأقسام التي تعرضها لوحة المطور، بعد إزالة أدوات الصور نهائياً.
export const TOOLS = Object.values(CATEGORIES).map((category) => [category.label, category.id]);
export const TOOLS_PER_PAGE = 5;
