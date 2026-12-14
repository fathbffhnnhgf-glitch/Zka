import assert from 'node:assert/strict';
import { CATEGORIES, LANGUAGES, TOOLS, categoryKeyboard, languageKeyboard } from './menus.js';
import { splitTelegramText } from './text.js';
import { DECORATION_LANGUAGES, DECORATION_PAGE_SIZE, decorationLanguageKeyboard, decorateText, decorationOptionsKeyboard, DECORATION_SECTIONS, decorationSectionsKeyboard, buildDecorationPrompt } from './text-decoration.js';

assert.equal(CATEGORIES.design, undefined);
assert.equal(CATEGORIES.localdesign, undefined);
assert.ok(CATEGORIES.decorate && CATEGORIES.phrases);
assert.equal(DECORATION_SECTIONS.length, 10);
assert.equal(decorationSectionsKeyboard().inline_keyboard.flat().filter((b) => b.callback_data.startsWith('decsec:')).length, 10);
for (const [id] of DECORATION_SECTIONS) assert.match(buildDecorationPrompt(id, 'حب'), /أخرج النتيجة النهائية فقط/);

assert.equal(TOOLS.length, Object.keys(CATEGORIES).length);
assert.ok(categoryKeyboard().inline_keyboard.flat().some((b) => b.callback_data === 'cat:phrases'));
assert.ok(!categoryKeyboard().inline_keyboard.flat().some((b) => /design|image/i.test(b.callback_data)));
assert.ok(LANGUAGES.length >= 15 && languageKeyboard().inline_keyboard.length > 0);
assert.ok(DECORATION_LANGUAGES.length >= 60);
assert.equal(decorationOptionsKeyboard().inline_keyboard.flat().filter((b) => b.callback_data.startsWith('decorpick:')).length, 30);
for (const sample of ['النجاح', 'Hello', 'مرحبا 123']) {
  const variants = decorateText(sample, 'ar');
  assert.equal(variants.length, 30);
  assert.equal(new Set(variants.map((v) => v.value)).size, 30);
  assert.ok(variants.every((v) => v.value !== sample));
}
const shown = [];
for (let page = 0; page < Math.ceil(DECORATION_LANGUAGES.length / DECORATION_PAGE_SIZE); page += 1) shown.push(...decorationLanguageKeyboard(page).inline_keyboard.flat().filter((b) => b.callback_data.startsWith('declang:')));
assert.equal(shown.length, DECORATION_LANGUAGES.length);
const long = 'إجابة طويلة 😀\n'.repeat(1000);
assert.equal(splitTelegramText(long, 3900).join(''), long);
console.log('✅ الأقسام خالية من تصميم الصور وتحتوي على العبارات المنوعة');
console.log('✅ 30 نمط زخرفة حرفية تعمل مع نصوص متعددة');
console.log('✅ جميع فحوصات المشروع نجحت');
