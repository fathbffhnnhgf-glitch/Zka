import assert from 'node:assert/strict';
import { decorateText } from './text-decoration.js';
import { generateUniquePhrase, parseTwoLines } from './phrases.js';

assert.equal(decorateText('النجاح', 'ar').length, 30);
assert.equal(new Set(decorateText('النجاح', 'ar').map((x) => x.value)).size, 30);
assert.deepEqual(parseTwoLines('السطر الأول\nالسطر الثاني'), ['السطر الأول', 'السطر الثاني']);
const user = { history: {}, generatedPhrases: [] };
const db = { data: { settings: {} }, getUser: () => user, async save() {} };
let calls = 0;
const ai = { async chat() { calls += 1; return { content: calls === 1 ? 'صغار الجمايل في عيون الكبار كبار\nوكبار الجمايل في الرديين مجحودة' : 'الجود طبعٍ ما يضيع مع الأيام\nوالطيب يبقى لو تغيرت الوجوه' }; } };
const one = await generateUniquePhrase(ai, db, 1);
const two = await generateUniquePhrase(ai, db, 1);
assert.notEqual(one.original, two.original);
assert.equal(user.generatedPhrases.length, 2);
assert.ok(one.original.includes('\n'));
assert.ok(!one.original.includes('〔') && !one.original.includes('⌜') && !one.original.includes('✨'));
console.log('PASS: الحروف مزخرفة فعلياً وتوليد العبارات يحفظ عدم التكرار');
