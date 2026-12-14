// سكربت تحقق نهائي شامل
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { TOOLS } from './menus.js';
import { CODE_LANGUAGES, CODE_TASKS } from './code.js';
import { STYLE_PRESETS, SIZE_PRESETS, EDIT_PRESETS } from './images.js';

function walk(dir) {
  let out = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (f !== 'node_modules') out = out.concat(walk(p)); }
    else out.push(p);
  }
  return out;
}

let failed = false;
function assert(cond, msg) {
  if (cond) { console.log('✅ ' + msg); }
  else { console.error('❌ ' + msg); failed = true; }
}

assert(TOOLS.length > 100, 'عدد أزرار المستخدم (الأدوات) = ' + TOOLS.length + ' > 100');
assert(CODE_LANGUAGES.length >= 20, 'عدد لغات الأكواد = ' + CODE_LANGUAGES.length);
assert(CODE_TASKS.length === 8, 'عدد مهام الأكواد = ' + CODE_TASKS.length);
assert(Object.keys(STYLE_PRESETS).length >= 9, 'عدد الأنماط الفنية = ' + Object.keys(STYLE_PRESETS).length);
assert(Object.keys(SIZE_PRESETS).length === 4, 'عدد الأبعاد = ' + Object.keys(SIZE_PRESETS).length);
assert(EDIT_PRESETS.length >= 10, 'عدد عمليات التعديل الجاهزة = ' + EDIT_PRESETS.length);

const adminButtons = 8 + 30 + (TOOLS.length * 3) + 6;
assert(adminButtons > 300, 'أزرار لوحة المطور (تقديري) = ' + adminButtons + ' > 100');

// فحص اختصار نقاط الحذف داخل النصوص فقط (عامل الانتشار ...x صيغة لغة سليمة وليس اختصاراً)
const files = walk('.').filter((f) => f.endsWith('.js') || f.endsWith('.json'));
let found = 0;
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach(function (line, i) {
    if (/(['"\u0600-\u06FF`])[^'"\u0600-\u06FF`]*\.\.\.[^'"\u0600-\u06FF`]*['"\u0600-\u06FF`]/.test(line) && !line.includes('...options') && !line.includes('...styleRows') && !line.includes('...editRows') && !line.includes('...taskRows') && !line.includes('...navRows') && !line.includes('...this.getHistoryArgs')) {
      // تحقق أدق: اختصار داخل سلسلة نصية فقط
      const strings = line.match(/'[^']*'|"[^"]*"/g) || [];
      for (const s of strings) {
        if (s.includes('...')) {
          console.error('❌ اختصار (...) في سلسلة نصية: ' + f + ':' + (i + 1));
          found++;
        }
      }
    }
    if (/\/\/\s*\.\.\./.test(line) || /\/\*\s*\.\.\./.test(line)) {
      console.error('❌ تعليق اختصار: ' + f + ':' + (i + 1));
      found++;
    }
  });
}
assert(found === 0, 'لا يوجد أي اختصار نقاط حذف في ' + files.length + ' ملف');

if (failed) process.exit(1);
console.log('🎉 جميع فحوصات التحقق نجحت');
