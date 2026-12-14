import crypto from 'node:crypto';

function normalize(value) {
  return String(value || '').toLowerCase().replace(/[\u064B-\u065F\u0670ـ\u200B\u200C\u200D]/g, '').replace(/[إأآ]/g, 'ا').replace(/\s+/g, ' ').trim();
}

function hash(value) { return crypto.createHash('sha256').update(normalize(value)).digest('hex'); }

function parseTwoLines(raw) {
  const lines = String(raw || '').split(/\r?\n/).map((line) => line.replace(/^\s*(?:[-*•\d.)]+\s*)/, '').replace(/^[[({«”"']+|[\])}»”"']+$/g, '').trim()).filter(Boolean);
  if (lines.length < 2) return null;
  const pair = lines.slice(0, 2);
  if (pair.some((line) => line.length < 3 || line.length > 110)) return null;
  return pair;
}

export async function generateUniquePhrase(ai, db, userId, topic = '') {
  const user = db.getUser(userId);
  user.generatedPhrases = Array.isArray(user.generatedPhrases) ? user.generatedPhrases : [];
  const used = new Set(user.generatedPhrases.map((item) => item.hash || hash(item.text || item)));
  const recent = user.generatedPhrases.slice(-60).map((item) => item.text || item).join('\n---\n');
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const result = await ai.chat([
      { role: 'system', content: 'أنت كاتب عربي رفيع الأسلوب. اكتب عبارات قصيرة فخمة ومرتبة من سطرين فقط. كل سطر جملة عربية مكتملة، متوازنة ومؤثرة وقابلة للمشاركة. استخدم لغة عربية جميلة أو حكمة شعبية راقية، بلا رموز أو إيموجي أو زخارف Unicode أو ترقيم أو شرح أو علامات اقتباس. اجعل كل عبارة جديدة وغير مكررة، وبأسلوب قريب من: صغار الجمايل في عيون الكبار كبار / وكبار الجمايل في الرديين مجحودة.' },
      { role: 'user', content: 'اكتب عبارة جديدة من سطرين' + (topic ? ' عن هذا الموضوع: ' + String(topic).slice(0, 180) : '') + '. هذه العبارات السابقة الممنوع تكرار معناها أو ألفاظها قدر الإمكان:\n' + (recent || 'لا توجد عبارات سابقة.') }
    ], 'phrases', { maxTokens: 1600, temperature: 1.05 });
    const lines = parseTwoLines(result.content);
    if (!lines) continue;
    const original = lines.join('\n');
    const key = hash(original);
    if (used.has(key)) continue;
    user.generatedPhrases.push({ hash: key, text: original, createdAt: new Date().toISOString() });
    if (user.generatedPhrases.length > 500) user.generatedPhrases = user.generatedPhrases.slice(-500);
    await db.save();
    return { original };
  }
  throw new Error('لم أتمكن من توليد عبارة جديدة غير مكررة الآن. حاول مرة أخرى.');
}

export { normalize, hash, parseTwoLines };
