// وحدة كتابة ومراجعة الأكواد بجميع اللغات
// جميع العمليات تمر عبر نموذج المحادثة مع تعليمات نظام متخصصة (وضع code)
import { esc } from './util.js';

export const CODE_LANGUAGES = [
  { id: 'cdl_js', label: 'JavaScript / Node.js' },
  { id: 'cdl_ts', label: 'TypeScript' },
  { id: 'cdl_py', label: 'Python' },
  { id: 'cdl_c', label: 'C' },
  { id: 'cdl_cpp', label: 'C++' },
  { id: 'cdl_csharp', label: 'C#' },
  { id: 'cdl_html', label: 'HTML / CSS' },
  { id: 'cdl_react', label: 'React / Next.js' },
  { id: 'cdl_sql', label: 'SQL' },
  { id: 'cdl_bash', label: 'Bash / Shell' },
  { id: 'cdl_go', label: 'Go' },
  { id: 'cdl_rust', label: 'Rust' },
  { id: 'cdl_php', label: 'PHP' },
  { id: 'cdl_dart', label: 'Dart / Flutter' },
  { id: 'cdl_java', label: 'Java' },
  { id: 'cdl_kotlin', label: 'Kotlin' },
  { id: 'cdl_swift', label: 'Swift' },
  { id: 'cdl_ruby', label: 'Ruby' },
  { id: 'cdl_lua', label: 'Lua' },
  { id: 'cdl_r', label: 'R' }
];

export const CODE_TASKS = [
  { id: 'cdt_write', label: '✍️ كتابة كود جديد', prompt: 'اكتب كوداً كاملاً وجاهزاً للتشغيل يحقق المطلب التالي، داخل كتلة ``` مع شرح مبسط للخطوات بعدها. المطلب' },
  { id: 'cdt_explain', label: '📖 شرح كود', prompt: 'اشرح الكود التالي شرحاً واضحاً ومبسطاً سطراً بسطر مع ذكر وظيفته العامة. الكود:\n' },
  { id: 'cdt_fix', label: '🐛 تصحيح خطأ', prompt: 'اكتشف الأخطاء في الكود التالي وصححها، ثم أعد الكود المصحح كاملاً داخل كتلة ``` مع شرح ما تم إصلاحه. الكود:\n' },
  { id: 'cdt_optimize', label: '⚡ تحسين أداء', prompt: 'حسّن الكود التالي من حيث الأداء والجودة والتنظيم، ثم أعد النسخة المحسنة كاملة داخل كتلة ``` مع قائمة التحسينات. الكود:\n' },
  { id: 'cdt_convert', label: '🔄 تحويل بين لغات', prompt: 'حوّل الكود التالي إلى اللغة المطلوبة (اذكرها في رسالتك) مع الحفاظ على نفس الوظيفة، وأعد الكود داخل كتلة ```. الكود:\n' },
  { id: 'cdt_review', label: '🔍 مراجعة كود', prompt: 'راجع الكود التالي واذكر الملاحظات الأمنية والأدائية والتنظيمية مع اقتراحات عملية. الكود:\n' },
  { id: 'cdt_test', label: '🧪 كتابة اختبارات', prompt: 'اكتب اختبارات وحدة شاملة للكود التالي داخل كتلة ``` مع توضيح بيئة التشغيل المطلوبة. الكود:\n' },
  { id: 'cdt_docs', label: '📝 توثيق كود', prompt: 'أضف تعليقات وتوثيقاً احترافياً للكود التالي وأعد النسخة الموثقة كاملة. الكود:\n' }
];

// بناء رسالة النظام لوضع الأكواد حسب اللغة المختارة (تُخزن في حالة المستخدم)
export function buildCodeMessage(taskPrompt, language, userText) {
  const langPart = language ? ' (اللغة: ' + language + ')' : '';
  return taskPrompt + langPart + ':\n' + userText;
}

// تنسيق رد الأكواد: كشف تلقائي لوجود كتل أكواد + تهريب HTML
// (حتى لا يكسر محتوى الكود الذي يحتوي < أو & تحليل رسالة HTML)
export function formatCodeReply(content) {
  let text = content;
  if (!text.includes('```')) {
    text = '```\n' + text + '\n```';
  }
  return esc(text);
}
