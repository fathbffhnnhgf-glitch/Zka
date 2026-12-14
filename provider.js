// مزود محادثة نصّي مع تبديل تلقائي بين المزودين وذاكرة منفصلة لكل مستخدم وقسم.
import config from './config.js';

const BASE_TEMPLATES = {
  general: 'أنت مساعد ذكاء اصطناعي نافع ودقيق. أجب بلغة المستخدم وبأسلوب واضح ومنظم. قدّم إجابة مفيدة وكاملة، واذكر الأمثلة والخطوات عندما تساعد على الفهم. لا تدّعِ أنك تملك معلومات حديثة أو مؤكدة إذا لم تكن متاحة لك.',
  explain: 'أنت معلّم خبير. اشرح السؤال أو الموضوع شرحاً كاملاً ومنظماً بلغة المستخدم، وابدأ بالمفاهيم الأساسية ثم انتقل للتفاصيل خطوة بخطوة. استخدم أمثلة وتشبيهات مناسبة، وعرّف المصطلحات، واختم بخلاصة قصيرة. لا تختصر الشرح إلا إذا طلب المستخدم ذلك.',
  code: 'أنت مهندس برمجيات خبير. اكتب كوداً صحيحاً وكاملاً وقابلاً للتشغيل باللغة التي يحددها المستخدم. لا تضع أجزاءً نائبة مثل «أكمل هنا» ولا تحذف ما يلزم لتشغيل الحل. أدرج الكود في كتلة Markdown مناسبة، ثم اشرح طريقة التشغيل والافتراضات باختصار إلا إذا طلب المستخدم الكود فقط. عند تصحيح كود قدّمه المستخدم، اذكر سبب الخلل ثم أعطِ النسخة المصححة كاملة.',
  translate: 'أنت مترجم محترف. ترجم بدقة مع الحفاظ على المعنى والسياق والنبرة والتنسيق. إذا لم يحدد المستخدم اللغة المستهدفة فاسأله عنها. لا تضف شرحاً إلى الترجمة ما لم يطلبه.',
  summarize: 'أنت خبير في تلخيص النصوص. استخرج الأفكار الأساسية بدقة، ولا تضف معلومات غير موجودة في الأصل. نظّم الملخص بعناوين أو نقاط عند الحاجة، والتزم بالطول الذي يطلبه المستخدم.',
  writing: 'أنت كاتب ومحرر محترف. أنشئ النص أو حرّره وفق هدف المستخدم والجمهور والنبرة والطول المطلوب. حافظ على لغة طبيعية، وصحح الأخطاء دون تغيير المعنى ما لم يُطلب ذلك.',
  study: 'أنت مدرّس صبور. ساعد المستخدم على الفهم والتعلّم خطوة بخطوة، واشرح طريقة الوصول إلى الإجابة مع أمثلة. اسأله سؤالاً توضيحياً إذا كان المطلوب أو المعطيات غير كافية.',
  phrases: 'أنت شاعر عربي يكتب عبارات قصيرة وحكماً شعبية من سطرين، ملتزماً بإخراج نص واضح وقابل للنسخ.'
};

function extractTextParts(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map((part) => {
    if (typeof part === 'string') return part;
    if (part && typeof part.text === 'string') return part.text;
    if (part && part.type === 'output_text' && typeof part.content === 'string') return part.content;
    return '';
  }).join('');
  if (value && typeof value === 'object') {
    if (typeof value.text === 'string') return value.text;
    if (typeof value.content === 'string') return value.content;
  }
  return '';
}

function emptyResponseError(providerName, payload) {
  const candidate = payload && payload.candidates && payload.candidates[0];
  const choice = payload && payload.choices && payload.choices[0];
  const reason = (candidate && (candidate.finishReason || candidate.finish_reason || candidate.blockReason)) ||
    (choice && (choice.finish_reason || choice.finishReason)) ||
    (payload && payload.promptFeedback && payload.promptFeedback.blockReason) || '';
  const refusal = choice && choice.message && (choice.message.refusal || choice.message.refusalReason);
  const detail = refusal || reason;
  const error = new Error('استجابة ' + providerName + ' لا تحتوي على نص' + (detail ? ' (السبب: ' + detail + ')' : ''));
  error.emptyResponse = true;
  error.providerReason = detail || null;
  return error;
}

export class AIProvider {
  constructor(db) {
    this.db = db;
  }

  getSettings() {
    const settings = this.db.data.settings || {};
    return {
      model: settings.activeModel || null,
      temperature: typeof settings.temperature === 'number' ? settings.temperature : 0.7,
      maxTokens: Number(settings.maxTokens) > 0 ? Number(settings.maxTokens) : config.maxTokens,
      memoryLimit: Number(settings.memoryLimit) > 0 ? Number(settings.memoryLimit) : config.memory.defaultLimit,
      systemPrompt: settings.systemPrompt || null,
      providerIndex: Number.isInteger(settings.providerIndex) && settings.providerIndex >= 0 ? settings.providerIndex : 0
    };
  }

  updateSettings(patch) {
    const settings = this.db.data.settings;
    for (const key of Object.keys(patch)) settings[key] = patch[key];
    return this.db.save();
  }

  getSystemPrompt(mode) {
    const base = BASE_TEMPLATES[mode] || BASE_TEMPLATES.general;
    const extra = this.getSettings().systemPrompt;
    return extra ? base + '\n\nتعليمات إضافية للمساعد:\n' + extra : base;
  }

  getHistory(userId, mode) {
    const user = this.db.getUser(userId);
    if (!user.history) user.history = {};
    if (!user.history[mode]) user.history[mode] = [];
    return user.history[mode];
  }

  getHistoryArgs(userId, mode) {
    const history = this.getHistory(userId, mode);
    return history.slice(-this.getSettings().memoryLimit).map((message) => ({
      role: message.role,
      content: message.content
    }));
  }

  pushHistory(userId, mode, role, content) {
    const history = this.getHistory(userId, mode);
    history.push({ role, content, t: Date.now() });
    const limit = this.getSettings().memoryLimit;
    if (history.length > limit * 2) this.db.getUser(userId).history[mode] = history.slice(-limit);
  }

  clearHistory(userId, mode) {
    const user = this.db.getUser(userId);
    if (!user.history) user.history = {};
    if (mode) user.history[mode] = [];
    else user.history = {};
    return this.db.save();
  }

  async _fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async _responseError(response, operation) {
    const text = await response.text().catch(() => '');
    let detail = text;
    try {
      const parsed = JSON.parse(text);
      const error = parsed.error || parsed;
      detail = [error.message, error.code, error.type].filter(Boolean).join(' | ') || text;
    } catch (_) {}
    const err = new Error(operation + ' (HTTP ' + response.status + ')' + (detail ? ': ' + detail.slice(0, 400) : ''));
    err.httpStatus = response.status;
    err.rateLimited = response.status === 429;
    const retryAfter = Number(response.headers.get('retry-after'));
    if (Number.isFinite(retryAfter) && retryAfter > 0) err.retryAfterMs = retryAfter * 1000;
    return err;
  }

  async _geminiChatOnce(provider, messages, overrides) {
    const systemParts = [];
    const contents = [];
    for (const message of messages) {
      if (message.role === 'system') {
        systemParts.push(String(message.content || ''));
      } else {
        contents.push({
          role: message.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: String(message.content || '') }]
        });
      }
    }
    const settings = this.getSettings();
    const configuredModel = overrides.model || settings.model;
    const model = configuredModel && configuredModel.startsWith('gemini-') ? configuredModel : provider.model;
    const body = {
      contents,
      generationConfig: {
        temperature: typeof overrides.temperature === 'number' ? overrides.temperature : settings.temperature,
        maxOutputTokens: overrides.maxTokens || settings.maxTokens
      }
    };
    if (systemParts.length) body.systemInstruction = { parts: [{ text: systemParts.join('\n\n') }] };
    const response = await this._fetchWithTimeout(
      provider.baseUrl.replace(/\/+$/, '') + '/models/' + encodeURIComponent(model) + ':generateContent',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': provider.apiKey },
        body: JSON.stringify(body)
      },
      overrides.timeout || config.requestTimeout
    );
    if (!response.ok) throw await this._responseError(response, 'فشل طلب Gemini النصي');
    const json = await response.json();
    const candidate = json.candidates && json.candidates[0];
    const parts = candidate && candidate.content && candidate.content.parts;
    const text = extractTextParts(parts) || extractTextParts(candidate && candidate.text);
    if (!text.trim()) throw emptyResponseError('Gemini', json);
    return text.trim();
  }

  async _chatOnce(provider, messages, overrides) {
    if (provider.type === 'gemini') return this._geminiChatOnce(provider, messages, overrides || {});
    const settings = this.getSettings();
    const model = overrides.model || settings.model || provider.model;
    const modernReasoningModel = /^(gpt-(?:5|6)|o1|o3|o4)/i.test(String(model));
    const body = {
      model,
      messages,
      ...(modernReasoningModel && /^gpt-6(?:\.1)?/i.test(String(model)) ? {} : {
        temperature: typeof overrides.temperature === 'number' ? overrides.temperature : settings.temperature
      }),
      ...(modernReasoningModel
        ? { max_completion_tokens: overrides.maxTokens || settings.maxTokens }
        : { max_tokens: overrides.maxTokens || settings.maxTokens })
    };
    const response = await this._fetchWithTimeout(
      provider.baseUrl.replace(/\/+$/, '') + '/chat/completions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + provider.apiKey },
        body: JSON.stringify(body)
      },
      overrides.timeout || config.requestTimeout
    );
    if (!response.ok) throw await this._responseError(response, 'فشل طلب المحادثة');
    const json = await response.json();
    const choice = json.choices && json.choices[0];
    const message = choice && choice.message;
    const content = message && message.content;
    const text = extractTextParts(content) || extractTextParts(choice && choice.text) || extractTextParts(message && message.output_text);
    if (!text.trim()) throw emptyResponseError('المزود', json);
    return text.trim();
  }

  async chat(messages, mode, overrides) {
    const options = { ...(overrides || {}) };
    if (config.providers.length === 0) {
      throw new Error('لم يتم ضبط مفتاح لمزود الذكاء الاصطناعي. أضف GEMINI_API_KEY أو AI_API_KEY إلى متغيرات البيئة ثم أعد تشغيل البوت.');
    }
    const startIndex = this.getSettings().providerIndex % config.providers.length;
    let lastError = null;
    for (let offset = 0; offset < config.providers.length; offset++) {
      const provider = config.providers[(startIndex + offset) % config.providers.length];
      const requestOptions = { ...options };
      for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
        try {
          const content = await this._chatOnce(provider, messages, requestOptions);
          if (offset > 0) await this.updateSettings({ providerIndex: (startIndex + offset) % config.providers.length });
          return { content, provider: provider.name };
        } catch (error) {
          lastError = error;
          if (error.rateLimited) {
            await new Promise((resolve) => setTimeout(resolve, error.retryAfterMs || 2500 * (attempt + 1)));
            continue;
          }
          // نماذج التفكير قد تستهلك الميزانية قبل إخراج النص. وسّعها تلقائياً.
          if (error.emptyResponse && error.providerReason === 'length' && attempt < config.maxRetries) {
            const current = Number(requestOptions.maxTokens) || config.maxTokens;
            requestOptions.maxTokens = Math.min(Math.max(current * 4, 1024), 16384);
            continue;
          }
          break;
        }
      }
    }
    throw new Error('فشل الاتصال بجميع مزودات الذكاء الاصطناعي. السبب الأخير: ' + (lastError ? lastError.message : 'غير معروف'));
  }

  async chatWithMemory(userId, mode, userText, overrides) {
    const messages = [
      { role: 'system', content: this.getSystemPrompt(mode) },
      ...this.getHistoryArgs(userId, mode),
      { role: 'user', content: userText }
    ];
    const result = await this.chat(messages, mode, overrides);
    this.pushHistory(userId, mode, 'user', userText);
    this.pushHistory(userId, mode, 'assistant', result.content);
    await this.db.save();
    return result;
  }
}

export default AIProvider;
