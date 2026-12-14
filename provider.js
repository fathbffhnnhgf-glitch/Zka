// طبقة مزوّد الذكاء الاصطناعي الموحّدة
// - سلسلة مزودين متوافقين مع OpenAI مع تبديل تلقائي عند الفشل
// - مهلة زمنية AbortController + إعادة محاولة على 429 مع backoff
// - ذاكرة محادثة لكل مستخدم معزولة لكل وضع/أداة
import config from './config.js';

const BASE_TEMPLATES = {
  general: 'أنت مساعد ذكي شامل ومفيد، تجيب بالعربية بشكل واضح ومنظم إلا إذا طلب المستخدم لغة أخرى.',
  images: 'أنت خبير في تصميم الصور وfotografia الفنية. تساعد المستخدم في صياغة أوصاف احترافية لتوليد الصور وتقديم أفكار بصرية مبتكرة.',
  edit: 'أنت خبير في تعديل الصور وتحليلها بصرياً. تساعد المستخدم في وصف التعديلات المطلوبة على الصور بدقة.',
  code: 'أنت مهندس برمجيات خبير في جميع لغات البرمجة (JavaScript/TypeScript، Python، C/C++/C#، HTML/CSS/React، SQL، Bash، Go، Rust، PHP، Dart وغيرها). تكتب الأكواد كاملة داخل كتل ``` مع شرح مبسط للخطوات، وتكتشف الأخطاء وتصححها، وتقترح تحسينات.',
  translate: 'أنت مترجم محترف. ترجم بين جميع اللغات بدقة مع الحفاظ على المعنى والسياق والأسلوب.'
};

export class AIProvider {
  constructor(db) {
    this.db = db;
  }

  // الإعدادات الفعّالة: قاعدة بيانات > إعدادات عامة > افتراضي
  getSettings() {
    const s = this.db.data.settings;
    return {
      model: s.activeModel || null, // null = نموذج المزود الافتراضي
      temperature: typeof s.temperature === 'number' ? s.temperature : 0.7,
      maxTokens: s.maxTokens || 2048,
      memoryLimit: s.memoryLimit || config.memory.defaultLimit,
      systemPrompt: s.systemPrompt || null, // null = القالب حسب الوضع
      providerIndex: s.providerIndex || 0,
      imagesEnabled: s.imagesEnabled !== false,
      codeEnabled: s.codeEnabled !== false
    };
  }

  updateSettings(patch) {
    const s = this.db.data.settings;
    for (const k of Object.keys(patch)) s[k] = patch[k];
    return this.db.save();
  }

  getProvider(i) {
    const idx = typeof i === 'number' ? i : 0;
    if (config.providers.length === 0) return null;
    return config.providers[idx % config.providers.length];
  }

  getSystemPrompt(mode) {
    const custom = this.getSettings().systemPrompt;
    if (custom && mode !== 'translate') return custom;
    return BASE_TEMPLATES[mode] || BASE_TEMPLATES.general;
  }

  // ---------- ذاكرة المحادثة (معزولة لكل مستخدم + لكل وضع/أداة) ----------
  getHistory(userId, mode) {
    const u = this.db.getUser(userId);
    if (!u.history) u.history = {};
    if (!u.history[mode]) u.history[mode] = [];
    return u.history[mode];
  }

  getHistoryArgs(userId, mode) {
    const limit = this.getSettings().memoryLimit;
    const hist = this.getHistory(userId, mode);
    return hist.slice(-limit).map((m) => ({ role: m.role, content: m.content }));
  }

  pushHistory(userId, mode, role, content) {
    const hist = this.getHistory(userId, mode);
    hist.push({ role: role, content: content, t: Date.now() });
    const limit = this.getSettings().memoryLimit;
    if (hist.length > limit * 2) this.db.getUser(userId).history[mode] = hist.slice(-limit);
  }

  clearHistory(userId, mode) {
    const u = this.db.getUser(userId);
    if (!u.history) u.history = {};
    if (mode) {
      u.history[mode] = [];
    } else {
      u.history = {};
    }
    return this.db.save();
  }

  clearAllHistory(userId) {
    return this.clearHistory(userId, null);
  }

  // ---------- الاتصال بالمزود ----------
  async _fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async _chatOnce(provider, messages, overrides) {
    const st = this.getSettings();
    const body = {
      model: overrides.model || st.model || provider.model,
      messages: messages,
      temperature: typeof overrides.temperature === 'number' ? overrides.temperature : st.temperature,
      max_tokens: overrides.maxTokens || st.maxTokens
    };
    const res = await this._fetchWithTimeout(
      provider.baseUrl.replace(/\/+$/, '') + '/chat/completions',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + provider.apiKey
        },
        body: JSON.stringify(body)
      },
      overrides.timeout || config.requestTimeout
    );
    if (res.status === 429) {
      const err = new Error('rate-limit');
      err.rateLimited = true;
      throw err;
    }
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error('HTTP ' + res.status + ': ' + text.slice(0, 200));
      err.httpStatus = res.status;
      throw err;
    }
    const json = await res.json();
    const content = json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    if (!content) throw new Error('استجابة المزود لا تحتوي على نص');
    return content;
  }

  // استدعاء ذكي مع سلسلة بدائل + إعادة محاولة على 429
  async chat(messages, mode, overrides) {
    const ov = overrides || {};
    if (config.providers.length === 0) {
      throw new Error('لم يتم ضبط مفاتيح مزود الذكاء الاصطناعي. أرسل للمطور تواصل لضبط الإعدادات.');
    }
    const startIdx = this.getSettings().providerIndex % config.providers.length;
    let lastErr = null;
    for (let p = 0; p < config.providers.length; p++) {
      const provider = config.providers[(startIdx + p) % config.providers.length];
      for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
        try {
          const content = await this._chatOnce(provider, messages, ov);
          // تثبيت المزود الناجح كمزود مبدئي
          if (p > 0) this.updateSettings({ providerIndex: (startIdx + p) % config.providers.length });
          return { content: content, provider: provider.name };
        } catch (err) {
          lastErr = err;
          if (err.rateLimited) {
            const waitMs = 2500 * (attempt + 1);
            await new Promise((r) => setTimeout(r, waitMs));
            continue; // أعد المحاولة على نفس المزود عند 429
          }
          break; // انتقل للمزود التالي عند أي خطأ آخر
        }
      }
    }
    throw new Error('فشل الاتصال بجميع مزودات الذكاء الاصطناعي. السبب الأخير: ' + (lastErr ? lastErr.message : 'غير معروف'));
  }

  // محادثة كاملة مع الذاكرة: يستخدم في المحادثة العامة والترجمة وغيرها
  async chatWithMemory(userId, mode, userText, overrides) {
    const messages = [
      { role: 'system', content: this.getSystemPrompt(mode) },
      ...this.getHistoryArgs(userId, mode),
      { role: 'user', content: userText }
    ];
    const result = await this.chat(messages, mode, overrides);
    this.pushHistory(userId, mode, 'user', userText);
    this.pushHistory(userId, mode, 'assistant', result.content);
    this.db.save();
    return result;
  }

  // فحص الاتصال بالمزود (من لوحة المطور)
  async healthCheck() {
    if (config.providers.length === 0) {
      return { ok: false, detail: 'لا توجد مفاتيح API مضبوطة في متغيرات البيئة' };
    }
    try {
      const result = await this.chat([{ role: 'user', content: 'أجب بكلمة: جاهز' }], 'general', { maxTokens: 20, temperature: 0 });
      return { ok: true, detail: 'المزود النشط: ' + result.provider };
    } catch (e) {
      return { ok: false, detail: e.message };
    }
  }

  // ---------- توليد الصور ----------
  async generateImage(provider, prompt, size) {
    const st = this.getSettings();
    const body = { model: provider.imageModel, prompt: prompt, n: 1, size: size || '1024x1024' };
    const res = await this._fetchWithTimeout(
      provider.baseUrl.replace(/\/+$/, '') + '/images/generations',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + provider.apiKey },
        body: JSON.stringify(body)
      },
      config.requestTimeout * 2
    );
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error('فشل توليد الصورة (HTTP ' + res.status + '): ' + text.slice(0, 200));
    }
    const json = await res.json();
    const item = json.data && json.data[0];
    if (!item) throw new Error('لا توجد بيانات صورة في الاستجابة');
    if (item.b64_json) return { type: 'b64', data: item.b64_json };
    if (item.url) return { type: 'url', data: item.url };
    throw new Error('استجابة صورة غير معروفة');
  }

  // ---------- تعديل الصور ----------
  async editImage(provider, imageBuffer, prompt, size) {
    const form = new FormData();
    form.append('model', provider.imageModel);
    form.append('prompt', prompt);
    form.append('n', '1');
    if (size) form.append('size', size);
    form.append('image', new Blob([imageBuffer]), 'image.png');
    const res = await this._fetchWithTimeout(
      provider.baseUrl.replace(/\/+$/, '') + '/images/edits',
      { method: 'POST', headers: { Authorization: 'Bearer ' + provider.apiKey }, body: form },
      config.requestTimeout * 2
    );
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error('فشل تعديل الصورة (HTTP ' + res.status + '): ' + text.slice(0, 200));
    }
    const json = await res.json();
    const item = json.data && json.data[0];
    if (!item) throw new Error('لا توجد بيانات صورة في الاستجابة');
    if (item.b64_json) return { type: 'b64', data: item.b64_json };
    if (item.url) return { type: 'url', data: item.url };
    throw new Error('استجابة صورة غير معروفة');
  }
}

export default AIProvider;
