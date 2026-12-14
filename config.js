// إعدادات البوت المركزية - تُقرأ من متغيرات البيئة مع قيم افتراضية آمنة
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// تحميل ملف .env يدوياً (إن وجد) دون الحاجة لحزمة خارجية
// يدعم لوحات الاستضافة مثل KataBump/Pterodactyl حيث يوضع ملف .env بجانب ملف index.js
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

// المفتاح الافتراضي (Groq) — يُستبدل تلقائياً بـ GROQ_API_KEY أو AI_API_KEY عند ضبطهما
const DEFAULT_KEY = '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';

// تنظيف المفتاح من أي محارف غير ASCII (يمنع خطأ ByteString في ترويسة Authorization)
function cleanKey(k) {
  const clean = String(k).replace(/[^\x20-\x7E]/g, '').trim();
  if (clean !== k) console.warn('⚠️ تم تنظيف مفتاح API من محارف غير لاتينية (كان سيسبب خطأ ByteString)');
  return clean;
}

// بناء قائمة مزودي الذكاء الاصطناعي (سلسلة بدائل عند الفشل)
function buildProviders() {
  const jsonRaw = process.env.AI_PROVIDERS;
  if (jsonRaw && jsonRaw.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(jsonRaw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (e) {
      console.error('[config] AI_PROVIDERS ليس JSON صالحاً:', e.message);
    }
  }
  const rawKeys = envList('AI_API_KEYS', envList('AI_API_KEY', envList('GROQ_API_KEY', [DEFAULT_KEY])));
  const keys = rawKeys.map(cleanKey).filter(function (k) { return k.length > 0; });
  const baseUrl = (process.env.AI_BASE_URL || 'https://api.groq.com/openai/v1').trim();
  const model = (process.env.AI_MODEL || 'openai/gpt-oss-120b').trim();
  const imageModel = (process.env.AI_IMAGE_MODEL || 'gpt-image-1').trim();
  const providers = [];
  for (let i = 0; i < keys.length; i++) {
    providers.push({
      name: 'groq-' + (i + 1),
      baseUrl: baseUrl,
      apiKey: keys[i],
      model: model,
      imageModel: imageModel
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
  // عدد محاولات إعادة المحاولة لكل مزود قبل الانتقال للتالي
  maxRetries: Number(process.env.AI_RETRIES || 2),
  // سلسلة مزودات الذكاء الاصطناعي
  providers: buildProviders(),
  memory: {
    defaultLimit: Number(process.env.MEMORY_LIMIT || 20)
  },
  limits: {
    defaultDaily: Number(process.env.DAILY_LIMIT || 50)
  },
  appName: 'بوت الذكاء الاصطناعي الشامل'
};

export default config;
