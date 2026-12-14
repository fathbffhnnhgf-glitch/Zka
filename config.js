// إعدادات البوت المركزية - تُقرأ من متغيرات البيئة مع قيم افتراضية آمنة
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// تحميل ملف .env يدوياً (إن وجد) دون الحاجة لحزمة خارجية
// يدعم لوحات الاستضافة مثل KataBump/Pterodactyl حيث يوضع ملف .env بجانب مجلد src
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.join(__dirname, '.env');
try {
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const line of lines) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const eq = t.indexOf('=');
      if (eq === -1) continue;
      const key = t.slice(0, eq).trim();
      let val = t.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (key && !(key in process.env)) process.env[key] = val;
    }
    console.log('📄 تم تحميل إعدادات ملف .env بنجاح');
  }
} catch (e) {
  console.error('[config] تعذّرت قراءة ملف .env:', e.message);
}

function envList(name, fallback) {
  const raw = process.env[name];
  if (!raw || !raw.trim()) return fallback;
  return raw.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
}

// بناء قائمة مزودي الذكاء الاصطناعي (سلسلة بدائل عند الفشل)
function buildProviders() {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (geminiKey) {
    return [{
      name: 'Google Gemini',
      type: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: geminiKey,
      model: process.env.GEMINI_TEXT_MODEL || 'gemini-2.5-flash'
    }];
  }
  const jsonRaw = process.env.AI_PROVIDERS;
  if (jsonRaw && jsonRaw.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(jsonRaw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (e) {
      console.error('[config] AI_PROVIDERS ليس JSON صالحاً:', e.message);
    }
  }
  const keys = envList('AI_API_KEYS', process.env.AI_API_KEY ? [process.env.AI_API_KEY] : []);
  const baseUrl = process.env.AI_BASE_URL || 'https://api.openai.com/v1';
  const model = process.env.AI_MODEL || 'gpt-4o-mini';
  const providers = [];
  for (let i = 0; i < keys.length; i++) {
    providers.push({
      name: 'provider-' + (i + 1),
      baseUrl: baseUrl,
      apiKey: keys[i],
      model: model
    });
  }
  return providers;
}

const config = {
  botToken: (process.env.BOT_TOKEN || '').trim(),
  devIds: envList('DEV_IDS', []).map(Number),
  dbFile: process.env.DB_FILE || './db.json',
  // مهلة الطلب الواحد بالمللي ثانية
  requestTimeout: Number(process.env.AI_TIMEOUT || 120) * 1000,
  // حجم الرد النصي الافتراضي لتمكين الإجابات والبرامج الطويلة
  maxTokens: Math.max(256, Math.min(32768, Number(process.env.AI_MAX_TOKENS || 8192))),
  // عدد محاولات إعادة المحاولة لكل مزود قبل الانتقال للتالي
  maxRetries: Number(process.env.AI_RETRIES || 2),
  // عدد مزودات النسخ الاحتياطي في سلسلة الفشل
  providers: buildProviders(),
  memory: {
    defaultLimit: Number(process.env.MEMORY_LIMIT || 20)
  },
  limits: {
    defaultDaily: Number(process.env.DAILY_LIMIT || 50)
  },
  appName: 'مساعد Telegram للمحادثة وزخرفة النصوص والعبارات'
};

export default config;
