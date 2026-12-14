// ملف التشغيل الرئيسي — يربط كل الوحدات ويعمل البوت
import { Bot, InlineKeyboard, InputFile } from 'grammy';
import config from './config.js';
import JsonDB from './db.js';
import AIProvider from './provider.js';
import { TOOLS, TOOLS_PER_PAGE, mainMenu, toolMenu, languageMenu, defaultToolState } from './menus.js';
import { STYLE_PRESETS, SIZE_PRESETS, EDIT_PRESETS, generateImage, editImage, toInputFile, enhancePrompt } from './images.js';
import { CODE_LANGUAGES, CODE_TASKS, buildCodeMessage, formatCodeReply } from './code.js';
import { esc, chunk, firstInt, todayKey } from './util.js';
import {
  adminPanel, adminStartTextMenu, adminBroadcastMenu, adminStatsMenu, adminChannelsMenu,
  adminProviderMenu, adminToolsMenu, adminUsersMenu, adminServerMenu
} from './admin.js';

const db = new JsonDB(config.dbFile);
const ai = new AIProvider(db);

// فحص صارم للتوكن قبل إنشاء كائن البوت (يمنع انهيار grammy برسالة Empty token! غامضة)
if (!config.botToken) {
  console.error('');
  console.error('=================================================');
  console.error('  ❌ خطأ: توكن البوت BOT_TOKEN غير مضبوط!');
  console.error('=================================================');
  console.error('');
  console.error('الحلول الممكنة (اختر واحدة):');
  console.error('');
  console.error('1) أنشئ ملفاً باسم .env بجانب ملف index.js وضع فيه سطراً مثل:');
  console.error('     BOT_TOKEN=123456789:ABCdefGHIتوكنك_من_BotFather');
  console.error('     DEV_IDS=معرفك_الرقمي');
  console.error('     AI_API_KEY=مفتاح_المزود');
  console.error('');
  console.error('2) أو من لوحة الاستضافة (KataBump/Pterodactyl):');
  console.error('     افتح تبويب Startup ثم Variables وأضف متغيراً:');
  console.error('     الاسم: BOT_TOKEN  القيمة: التوكن، ثم أعد تشغيل السيرفر.');
  console.error('');
  console.error('3) أو شغّل مباشرة من الطرفية:');
  console.error('     BOT_TOKEN="التوكن" node index.js');
  console.error('');
  console.error('احصل على التوكن من بوت BotFather في تليجرام عبر الأمر /mybots');
  process.exit(1);
}
if (config.devIds.length === 0) {
  console.warn('⚠️ تنبيه: لم يتم ضبط DEV_IDS — لن يتمكن أحد من فتح لوحة تحكم المطور.');
}
if (config.providers.length === 0) {
  console.warn('⚠️ تنبيه: لم يتم ضبط AI_API_KEY — ميزات الذكاء الاصطناعي لن تعمل حتى ضبط المفتاح.');
}

const bot = new Bot(config.botToken);

// افتراضياً: كل الرسائل والتعديلات تُفسَّر كـ HTML
// (يمنع ظهور وسوم مثل <b> كنص خام داخل المحادثة)
bot.api.config.use(function (prev, method, payload, signal) {
  if ((method === 'sendMessage' || method === 'editMessageText' || method === 'replyWithPhoto' || method === 'editMessageCaption') && payload.parse_mode === undefined) {
    payload.parse_mode = 'HTML';
  }
  return prev(method, payload, signal);
});

const DEFAULT_START_TEXT = '👋 أهلاً بك {name} في ' + config.appName + '!\n\n🤖 مساعدك الذكي المتكامل: محادثة، تصميم صور، تعديل صور، وأكواد بجميع اللغات.\n👇 اختر أداة من الأزرار بالأسفل';

// ---------- أدوات مساعدة عامة ----------
function isDev(ctx) {
  return config.devIds.includes(ctx.from && ctx.from.id);
}

async function isMember(ctx, handle) {
  try {
    const member = await ctx.api.getChatMember(handle, ctx.from.id);
    return ['member', 'administrator', 'creator'].includes(member.status);
  } catch (e) {
    return true; // إذا فشل الفحص (مثلاً قناة خاصة) نسمح بالمرور
  }
}

async function checkGates(ctx) {
  const u = db.getUser(ctx.from.id);
  if (u.banned) {
    await ctx.reply('🚫 <b>أنت محظور من استخدام هذا البوت.</b>');
    return false;
  }
  if (db.data.settings.maintenance && !isDev(ctx)) {
    await ctx.reply('🛠️ <b>البوت تحت الصيانة حالياً.</b>\nيرجى المحاولة لاحقاً.');
    return false;
  }
  const st = db.data.settings;
  if (st.forceSub !== false && db.getChannels().length > 0 && !isDev(ctx)) {
    for (const ch of db.getChannels()) {
      if (!(await isMember(ctx, ch))) {
        const kb = new InlineKeyboard().url('📢 انضم الآن', 'https://t.me/' + ch.replace('@', ''));
        await ctx.reply('📢 <b>يجب الاشتراك في القناة أولاً لاستخدام البوت.</b>', { reply_markup: kb });
        return false;
      }
    }
  }
  return true;
}

function checkDailyLimit(ctx) {
  const u = db.getUser(ctx.from.id);
  const today = todayKey();
  const used = (u.dailyUsage && u.dailyUsage[today]) || 0;
  const limit = u.dailyLimit !== null && u.dailyLimit !== undefined ? u.dailyLimit : config.limits.defaultDaily;
  if (limit > 0 && used >= limit) {
    return { ok: false, msg: '⚠️ <b>وصلت الحد اليومي للاستخدام</b> (' + limit + ' طلب).\nعد للغد أو تواصل مع المطور.' };
  }
  u.dailyUsage = u.dailyUsage || {};
  u.dailyUsage[today] = used + 1;
  db.save();
  return { ok: true };
}

function toolState(ctx) {
  const u = db.getUser(ctx.from.id);
  if (!u.toolState) u.toolState = defaultToolState();
  return u.toolState;
}

function saveDb() { return db.save(); }

function toolEnabled(n) {
  const disabled = db.data.settings.disabledTools || {};
  return !disabled[n];
}

async function startMain(ctx) {
  const name = ctx.from.first_name || ctx.from.username || 'صديقي';
  const st = db.data.settings;
  const menu = mainMenu(db, 0, name, st.startText || DEFAULT_START_TEXT);
  await ctx.reply(menu.text, { reply_markup: { inline_keyboard: menu.keyboard } });
}

// ---------- /start ----------
bot.command('start', async (ctx) => {
  db.touchUser(ctx.from);
  db.save();
  if (!(await checkGates(ctx))) return;
  await startMain(ctx);
});

// ---------- أوامر سريعة ----------
bot.command('menu', async (ctx) => { if (await checkGates(ctx)) await startMain(ctx); });
bot.command('clear', async (ctx) => {
  await ai.clearAllHistory(ctx.from.id);
  await ctx.reply('🧹 تم مسح كل ذاكرة المحادثة الخاصة بك.');
});
bot.command('myid', async (ctx) => {
  await ctx.reply('🆔 معرفك: <code>' + ctx.from.id + '</code>');
});
bot.command('panel', async (ctx) => {
  if (!isDev(ctx)) return;
  const p = adminPanel(db, 0);
  await ctx.reply(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
});
bot.command('stats', async (ctx) => {
  if (!isDev(ctx)) return;
  const p = adminStatsMenu(db);
  await ctx.reply(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
});

// ---------- معالجة نصوص المستخدم (رسائل عادية) ----------
bot.on('message:text', async (ctx) => {
  db.touchUser(ctx.from);
  const state = db.getState('ctx_' + ctx.from.id);

  // حالات المطور
  if (isDev(ctx) && state) {
    const handled = await handleDevTextInput(ctx, state);
    if (handled) return;
  }

  // حالة إرسال صورة للتعديل
  const ts = toolState(ctx);
  if (ts.editPhoto) {
    await handleEditWithPrompt(ctx, ts, ctx.message.text);
    return;
  }

  if (!(await checkGates(ctx))) return;
  const lim = checkDailyLimit(ctx);
  if (!lim.ok) { await ctx.reply(lim.msg); return; }

  // رسالة نصية عامة: توجّه لأداة المحادثة حسب آخر أداة مختارة أو المحادثة العامة
  const mode = ts.mode || 'g';
  try {
    const waitMsg = await ctx.reply('⏳ <b>جاري المعالجة …</b>');
    const toolN = ts.tool;
    const label = toolN !== null && toolN !== undefined && TOOLS[toolN] ? TOOLS[toolN][0] : 'المساعد الذكي';
    const result = await ai.chatWithMemory(ctx.from.id, mode, ctx.message.text);
    db.bumpStat('ai');
    const u = db.getUser(ctx.from.id);
    if (mode === 'c') u.stats.codes = (u.stats.codes || 0) + 1;
    db.save();
    const text = '🧩 <b>' + esc(label) + '</b>\n\n' + formatCodeReply(result.content);
    await ctx.api.editMessageText(ctx.chat.id, waitMsg.message_id, text.slice(0, 4096), { parse_mode: 'HTML' });
  } catch (e) {
    db.logError('text', e.message);
    db.save();
    await ctx.reply('❌ <b>حدث خطأ:</b>\n' + esc(e.message));
  }
});

// ---------- استقبال الصور للتعديل ----------
bot.on('message:photo', async (ctx) => {
  db.touchUser(ctx.from);
  if (!(await checkGates(ctx))) return;
  const st = ai.getSettings();
  if (!st.imagesEnabled) { await ctx.reply('🚫 ميزة الصور معطلة حالياً.'); return; }
  const ts = toolState(ctx);
  const photo = ctx.message.photo[ctx.message.photo.length - 1];
  const file = await ctx.api.getFile(photo.file_id);
  const url = 'https://api.telegram.org/file/bot' + config.botToken + '/' + file.file_path;
  const res = await fetch(url);
  const buf = Buffer.from(await res.arrayBuffer());
  ts.editPhoto = photo.file_id;
  ts.editBuf = buf.toString('base64');
  saveDb();
  const rows = [];
  for (let i = 0; i < EDIT_PRESETS.length; i += 2) {
    rows.push(EDIT_PRESETS.slice(i, i + 2).map(function (p) {
      return { text: p.label, callback_data: 'ep:' + i };
    }));
  }
  rows.push([{ text: '📝 كتابة وصف تعديل مخصص', callback_data: 't:15:go' }]);
  await ctx.reply('🖼️ <b>تم استلام الصورة!</b>\n\nاختر عملية تعديل جاهزة، أو اضغط «وصف مخصص» واكتب التعديل المطلوب نصياً:', { reply_markup: { inline_keyboard: rows } });
});

// ---------- تنفيذ التعديل ----------
async function handleEditWithPrompt(ctx, ts, prompt) {
  const waitMsg = await ctx.reply('🖼️⏳ <b>جاري تعديل الصورة …</b>');
  try {
    const buf = Buffer.from(ts.editBuf, 'base64');
    const result = await editImage(ai, buf, prompt);
    db.bumpStat('edits');
    const u = db.getUser(ctx.from.id);
    u.stats.edits = (u.stats.edits || 0) + 1;
    db.save();
    await ctx.api.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(function () {});
    await ctx.replyWithPhoto(toInputFile(result.image), { caption: '✅ تم التعديل بنجاح 🎨' });
  } catch (e) {
    db.logError('edit', e.message);
    db.save();
    await ctx.reply('❌ <b>فشل التعديل:</b>\n' + esc(e.message));
  }
  ts.editPhoto = null;
  ts.editBuf = null;
  saveDb();
}

// ---------- معالج الأزرار (callback queries) ----------
bot.on('callback_query:data', async (ctx) => {
  const data = ctx.callbackQuery.data;
  db.touchUser(ctx.from);
  const cb = data.split(':');
  const head = cb[0];

  try { await ctx.answerCallbackQuery(); } catch (e) { /* تجاهل */ }

  // ---------- القائمة الرئيسية ----------
  if (head === 'm') {
    const page = parseInt(cb[1], 10) || 0;
    const name = ctx.from.first_name || ctx.from.username || 'صديقي';
    const menu = mainMenu(db, page, name, db.data.settings.startText || DEFAULT_START_TEXT);
    await ctx.editMessageText(menu.text, { reply_markup: { inline_keyboard: menu.keyboard } });
    return;
  }

  // ---------- فتح قائمة أداة ----------
  if (head === 't' && cb.length === 2) {
    const n = parseInt(cb[1], 10);
    if (!TOOLS[n] || !toolEnabled(n)) { await ctx.reply('🚫 هذا القسم معطل حالياً.'); return; }
    const ts = toolState(ctx);
    ts.tool = n;
    ts.mode = TOOLS[n][1];
    saveDb();
    const menu = toolMenu(db, n, 0);
    await ctx.editMessageText(menu.text, { reply_markup: { inline_keyboard: menu.keyboard } });
    return;
  }

  // ---------- بدء الاستخدام / الأمثلة ----------
  if (head === 't' && cb[2] === 'go') {
    const n = parseInt(cb[1], 10);
    await ctx.reply('✍️ <b>أرسل طلبك الآن نصياً</b> وسيتم تنفيذه عبر قسم: <b>' + esc(TOOLS[n][0]) + '</b>');
    return;
  }
  if (head === 't' && cb[2] === 'ex') {
    const n = parseInt(cb[1], 10);
    const exIdx = parseInt(cb[3], 10) || 0;
    const example = TOOLS[n][2][exIdx];
    await runSmartRequest(ctx, n, example);
    return;
  }

  // ---------- اختيار نمط فني / أبعاد ----------
  if (head === 'st') {
    const n = parseInt(cb[1], 10);
    const ts = toolState(ctx);
    ts.style = cb[2];
    saveDb();
    await ctx.reply('🎨 تم اختيار النمط: <b>' + esc(STYLE_PRESETS[cb[2]].label) + '</b>\nأرسل الآن وصف الصورة نصياً.');
    return;
  }
  if (head === 'sz') {
    const n = parseInt(cb[1], 10);
    const ts = toolState(ctx);
    ts.size = cb[2];
    saveDb();
    await ctx.reply('📐 تم اختيار الأبعاد: <b>' + esc(SIZE_PRESETS[cb[2]].label) + '</b>\nأرسل الآن وصف الصورة نصياً.');
    return;
  }

  // ---------- أزرار الأكواد ----------
  if (head === 'ct') {
    const n = parseInt(cb[1], 10);
    const taskIdx = parseInt(cb[2], 10);
    const ts = toolState(ctx);
    ts.task = taskIdx;
    saveDb();
    await ctx.reply('💻 <b>المهمة: ' + esc(CODE_TASKS[taskIdx].label) + '</b>\n\nأرسل الآن المطلب أو الكود نصياً' + (ts.lang ? ' (اللغة الحالية: ' + esc(ts.lang) + ')' : '') + '.');
    return;
  }
  if (head === 'cl') {
    const n = parseInt(cb[1], 10);
    const menu = languageMenu(n);
    await ctx.editMessageText(menu.text, { reply_markup: { inline_keyboard: menu.keyboard } });
    return;
  }
  if (head === 'clp') {
    const n = parseInt(cb[1], 10);
    const li = parseInt(cb[2], 10);
    const ts = toolState(ctx);
    ts.lang = CODE_LANGUAGES[li].label;
    saveDb();
    await ctx.reply('🗂️ تم اختيار اللغة: <b>' + esc(ts.lang) + '</b>\nأرسل الآن مطلبك البرمجي.');
    return;
  }

  // ---------- أزرار تعديل الصور الجاهزة ----------
  if (head === 'ep') {
    const idx = parseInt(cb[1], 10);
    const preset = EDIT_PRESETS[idx];
    const ts = toolState(ctx);
    if (!ts.editBuf) { await ctx.reply('📷 أرسل صورة أولاً ثم اختر التعديل.'); return; }
    await handleEditWithPrompt(ctx, ts, preset.prompt);
    return;
  }

  // ---------- مسح السياق ----------
  if (head === 'clr') {
    const n = parseInt(cb[1], 10);
    const mode = TOOLS[n] ? TOOLS[n][1] : 'g';
    await ai.clearHistory(ctx.from.id, mode);
    await ctx.reply('🧹 تم مسح سياق هذا القسم.');
    return;
  }
  if (head === 'clrall') {
    await ai.clearAllHistory(ctx.from.id);
    await ctx.reply('🧹 تم مسح كل الذاكرة.');
    return;
  }

  // ---------- عن البوت / noop ----------
  if (head === 'about') {
    await ctx.editMessageText('ℹ️ <b>' + esc(config.appName) + '</b>\n\n🤖 بوت ذكاء اصطناعي متكامل:\n• ' + TOOLS.length + ' أداة تفاعلية\n• تصميم وتعديل الصور\n• أكواد بجميع اللغات\n• محادثة ذكية بذاكرة\n\nصُنع بحب 💙');
    return;
  }
  if (head === 'noop') return;

  // ---------- لوحة المطور ----------
  if (head === 'a') {
    if (!isDev(ctx)) { await ctx.reply('⛔ هذا القسم للمطور فقط.'); return; }
    await handleAdminCallback(ctx, cb);
    return;
  }
  if (head === 'apanel') {
    if (!isDev(ctx)) { await ctx.reply('⛔ هذا القسم للمطور فقط.'); return; }
    const p = adminPanel(db, 0);
    await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
    return;
  }
  if (head === 'atools') {
    if (!isDev(ctx)) { await ctx.reply('⛔ هذا القسم للمطور فقط.'); return; }
    const page = parseInt(cb[1], 10) || 0;
    const p = adminToolsMenu(db, page);
    await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
    return;
  }
});

// ---------- تنفيذ الطلب الذكي العام (نص / صورة / كود) ----------
async function runSmartRequest(ctx, toolN, userText) {
  if (!(await checkGates(ctx))) return;
  const lim = checkDailyLimit(ctx);
  if (!lim.ok) { await ctx.reply(lim.msg); return; }
  const tool = TOOLS[toolN];
  const mode = tool[1];
  const waitMsg = await ctx.reply('⏳ <b>جاري المعالجة …</b>');
  try {
    if (mode === 'i') {
      // توليد صورة
      const ts = toolState(ctx);
      const styleKey = ts.style;
      const sizeKey = ts.size;
      let prompt;
      try {
        prompt = await enhancePrompt(ai, userText, styleKey);
      } catch (e) {
        prompt = userText + (styleKey && STYLE_PRESETS[styleKey] ? ', ' + STYLE_PRESETS[styleKey].suffix : '');
      }
      const size = sizeKey && SIZE_PRESETS[sizeKey] ? SIZE_PRESETS[sizeKey].size : '1024x1024';
      const result = await generateImage(ai, prompt, size);
      db.bumpStat('images');
      const u = db.getUser(ctx.from.id);
      u.stats.images = (u.stats.images || 0) + 1;
      db.save();
      await ctx.api.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(function () {});
      await ctx.replyWithPhoto(toInputFile(result.image), { caption: '🎨 <b>' + esc(tool[0]) + '</b>\n📝 ' + esc(userText), parse_mode: 'HTML' });
      return;
    }
    if (mode === 'e') {
      await ctx.api.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(function () {});
      await ctx.reply('📷 <b>هذا القسم للتعديل على الصور.</b>\nأرسل صورة أولاً ثم اختر عملية التعديل، أو اكتب وصف التعديل بعد إرسال الصورة.');
      return;
    }
    // محادثة / ترجمة / أكواد
    let finalText = userText;
    if (mode === 'c') {
      const ts = toolState(ctx);
      finalText = buildCodeMessage(CODE_TASKS[ts.task || 0].prompt, ts.lang, userText);
    }
    const result = await ai.chatWithMemory(ctx.from.id, mode, finalText);
    db.bumpStat('ai');
    if (mode === 'c') db.bumpStat('codes');
    const u = db.getUser(ctx.from.id);
    if (mode === 'c') u.stats.codes = (u.stats.codes || 0) + 1;
    db.save();
    const text = '🧩 <b>' + esc(tool[0]) + '</b>\n\n' + formatCodeReply(result.content);
    await ctx.api.editMessageText(ctx.chat.id, waitMsg.message_id, text.slice(0, 4096), { parse_mode: 'HTML' }).catch(async function () {
      await ctx.reply(text.slice(0, 4096), { parse_mode: 'HTML' });
    });
  } catch (e) {
    db.logError('smart', e.message);
    db.save();
    await ctx.reply('❌ <b>حدث خطأ:</b>\n' + esc(e.message));
  }
}

// ---------- معالجة أزرار لوحة المطور ----------
async function handleAdminCallback(ctx, cb) {
  const action = cb[1];
  const st = db.data.settings;

  switch (action) {
    case 'astart': {
      const p = adminStartTextMenu(db);
      await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
      return;
    }
    case 'startedit': {
      db.setState('await_' + ctx.from.id, 'starttext');
      db.save();
      await ctx.reply('✏️ أرسل النص الجديد لرسالة /start (استخدم {name} لاسم المستخدم):');
      return;
    }
    case 'startreset': {
      st.startText = DEFAULT_START_TEXT;
      db.save();
      await ctx.reply('♻️ تم استعادة النص الافتراضي.');
      return;
    }
    case 'abc': {
      const p = adminBroadcastMenu(db);
      await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
      return;
    }
    case 'bcstart': {
      db.setState('await_' + ctx.from.id, 'broadcast');
      db.save();
      await ctx.reply('📣 أرسل الآن رسالة الإذاعة (نص / صورة / ملف):');
      return;
    }
    case 'astats': {
      const p = adminStatsMenu(db);
      await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
      return;
    }
    case 'achan': {
      const p = adminChannelsMenu(db);
      await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
      return;
    }
    case 'chadd': {
      db.setState('await_' + ctx.from.id, 'chadd');
      db.save();
      await ctx.reply('➕ أرسل معرف القناة (@username أو -100 ID):');
      return;
    }
    case 'chdel': {
      const handle = decodeURIComponent(cb[2]);
      db.removeChannel(handle);
      db.save();
      await ctx.reply('🗑️ تم حذف: ' + esc(handle));
      const p = adminChannelsMenu(db);
      await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
      return;
    }
    case 'chtest': {
      const handle = decodeURIComponent(cb[2]);
      try {
        const chat = await ctx.api.getChat(handle);
        await ctx.reply('✅ البوت يرى القناة: <b>' + esc(chat.title || handle) + '</b>\nتأكد من رفع البوت مشرفاً فيها.');
      } catch (e) {
        await ctx.reply('❌ لا يستطيع البوت الوصول للقناة: ' + esc(e.message));
      }
      return;
    }
    case 'chtoggle': {
      st.forceSub = st.forceSub === false ? true : false;
      db.save();
      await ctx.reply(st.forceSub !== false ? '🟢 تم تفعيل الاشتراك الإجباري' : '🔴 تم تعطيل الاشتراك الإجباري');
      const p = adminChannelsMenu(db);
      await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
      return;
    }
    case 'aprov': {
      const p = adminProviderMenu(db);
      await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
      return;
    }
    case 'provcheck': {
      await ctx.reply('🩺 جاري الفحص …');
      const r = await ai.healthCheck();
      await ctx.reply(r.ok ? '️ الاتصال سليم. ' + esc(r.detail) : '❌ فشل الاتصال: ' + esc(r.detail));
      return;
    }
    case 'provtemp': {
      const values = [0.3, 0.5, 0.7, 0.9, 1.2];
      const rows = chunk(values.map(function (v) {
        return { text: '🌡️ ' + v, callback_data: 'a:tempset:' + v };
      }), 3);
      rows.push([{ text: '↩️ رجوع', callback_data: 'a:aprov' }]);
      await ctx.editMessageText('🎯 اختر درجة الإبداع (Temperature):', { reply_markup: { inline_keyboard: rows } });
      return;
    }
    case 'tempset': {
      ai.updateSettings({ temperature: parseFloat(cb[2]) });
      await ctx.reply('✅ تم ضبط الحرارة إلى ' + cb[2]);
      return;
    }
    case 'provmax': {
      const values = [512, 1024, 2048, 4096];
      const rows = chunk(values.map(function (v) {
        return { text: '📏 ' + v, callback_data: 'a:maxset:' + v };
      }), 2);
      rows.push([{ text: '↩️ رجوع', callback_data: 'a:aprov' }]);
      await ctx.editMessageText('📏 اختر الحد الأقصى للتوكنات:', { reply_markup: { inline_keyboard: rows } });
      return;
    }
    case 'maxset': {
      ai.updateSettings({ maxTokens: parseInt(cb[2], 10) });
      await ctx.reply('✅ تم ضبط التوكنات إلى ' + cb[2]);
      return;
    }
    case 'provmem': {
      const values = [5, 10, 20, 40, 60];
      const rows = chunk(values.map(function (v) {
        return { text: '🧠 ' + v + ' رسالة', callback_data: 'a:memset:' + v };
      }), 3);
      rows.push([{ text: '↩️ رجوع', callback_data: 'a:aprov' }]);
      await ctx.editMessageText('🧠 اختر عدد الرسائل المحفوظة في ذاكرة كل مستخدم:', { reply_markup: { inline_keyboard: rows } });
      return;
    }
    case 'memset': {
      ai.updateSettings({ memoryLimit: parseInt(cb[2], 10) });
      await ctx.reply('✅ تم ضبط الذاكرة إلى ' + cb[2] + ' رسالة');
      return;
    }
    case 'provsyse': {
      db.setState('await_' + ctx.from.id, 'sysprompt');
      db.save();
      await ctx.reply('📝 أرسل تعليمات النظام الجديدة (System Prompt):');
      return;
    }
    case 'provsysr': {
      ai.updateSettings({ systemPrompt: null });
      await ctx.reply('♻️ تمت استعادة تعليمات النظام الافتراضية.');
      return;
    }
    case 'provmodel': {
      db.setState('await_' + ctx.from.id, 'modelname');
      db.save();
      await ctx.reply('🧮 أرسل اسم النموذج (مثال: gpt-4o-mini) أو «افتراضي» لإلغاء التخصيص:');
      return;
    }
    case 'provsel': {
      const idx = parseInt(cb[2], 10) || 0;
      ai.updateSettings({ providerIndex: idx });
      await ctx.reply('✅ تم اختيار المزود: ' + esc(config.providers[idx] ? config.providers[idx].name : ''));
      const p = adminProviderMenu(db);
      await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
      return;
    }
    case 'imgtoggle': {
      ai.updateSettings({ imagesEnabled: st.imagesEnabled === false });
      await ctx.reply(st.imagesEnabled !== false ? '🎨 تم تفعيل أدوات الصور' : '🚫 تم تعطيل أدوات الصور');
      return;
    }
    case 'codetoggle': {
      ai.updateSettings({ codeEnabled: st.codeEnabled === false });
      await ctx.reply(st.codeEnabled !== false ? '💻 تم تفعيل أدوات الأكواد' : '🚫 تم تعطيل أدوات الأكواد');
      return;
    }
    case 'atools': {
      const p = adminToolsMenu(db, 0);
      await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
      return;
    }
    case 'ttoggle': {
      const n = parseInt(cb[2], 10);
      st.disabledTools = st.disabledTools || {};
      if (st.disabledTools[n]) delete st.disabledTools[n]; else st.disabledTools[n] = true;
      db.save();
      const page = Math.floor(n / 5);
      const p = adminToolsMenu(db, page);
      await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
      return;
    }
    case 'tedit': {
      const n = parseInt(cb[2], 10);
      db.setState('await_' + ctx.from.id, 'tooltext_' + n);
      db.save();
      await ctx.reply('✏️ أرسل النص الجديد للقسم #' + (n + 1) + ':');
      return;
    }
    case 'trename': {
      const n = parseInt(cb[2], 10);
      st.toolTexts = st.toolTexts || {};
      delete st.toolTexts[n];
      db.save();
      await ctx.reply('♻️ تمت استعادة النص الأصلي للقسم #' + (n + 1));
      return;
    }
    case 'ausers': {
      const p = adminUsersMenu(db);
      await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
      return;
    }
    case 'ufind': {
      db.setState('await_' + ctx.from.id, 'ufind');
      db.save();
      await ctx.reply('🔍 أرسل معرف المستخدم (ID):');
      return;
    }
    case 'uban': {
      db.setState('await_' + ctx.from.id, 'uban');
      db.save();
      await ctx.reply('🚫 أرسل معرف المستخدم لحظره:');
      return;
    }
    case 'uunban': {
      db.setState('await_' + ctx.from.id, 'uunban');
      db.save();
      await ctx.reply('✅ أرسل معرف المستخدم لفك حظره:');
      return;
    }
    case 'ulist': {
      const banned = db.findBanned();
      if (banned.length === 0) { await ctx.reply('لا يوجد محظورون ✅'); return; }
      await ctx.reply('📋 المحظورون:\n' + banned.map(function (u) { return '• <code>' + u.id + '</code>'; }).join('\n'));
      return;
    }
    case 'ulimit': {
      db.setState('await_' + ctx.from.id, 'ulimit');
      db.save();
      await ctx.reply('🔢 أرسل: ID المستخدم ثم الحد اليومي (مثال: 123456789 100) أو الحد 0 للغير محدود:');
      return;
    }
    case 'udm': {
      db.setState('await_' + ctx.from.id, 'udm');
      db.save();
      await ctx.reply('✉️ أرسل: ID المستخدم ثم مسافة ثم نص الرسالة:');
      return;
    }
    case 'uwipe': {
      db.setState('await_' + ctx.from.id, 'uwipe');
      db.save();
      await ctx.reply('🧹 أرسل معرف المستخدم لمسح ذاكرته:');
      return;
    }
    case 'aserv': {
      const p = adminServerMenu(db);
      await ctx.editMessageText(p.text, { reply_markup: { inline_keyboard: p.keyboard } });
      return;
    }
    case 'maint': {
      st.maintenance = !st.maintenance;
      db.save();
      await ctx.reply(st.maintenance ? '🟠 تم تفعيل وضع الصيانة' : '🟢 تم إيقاف وضع الصيانة');
      return;
    }
    case 'logs': {
      const logs = db.getLogs(15);
      if (logs.length === 0) { await ctx.reply('📜 لا توجد أخطاء مسجلة ✅'); return; }
      await ctx.reply('📜 <b>آخر الأخطاء:</b>\n' + logs.map(function (l) { return '• [' + l.t.slice(0, 16) + '] (' + esc(l.src) + ') ' + esc(l.msg.slice(0, 120)); }).join('\n'));
      return;
    }
    case 'logsclear': {
      db.clearLogs();
      db.save();
      await ctx.reply('🧹 تم مسح السجل.');
      return;
    }
    case 'backup': {
      const json = db.exportAll();
      await ctx.replyWithDocument(new InputFile(Buffer.from(json, 'utf8'), 'backup-' + Date.now() + '.json'), { caption: '💾 نسخة احتياطية كاملة' });
      return;
    }
    case 'restore': {
      db.setState('await_' + ctx.from.id, 'restore');
      db.save();
      await ctx.reply('📥 أرسل الآن ملف JSON للنسخة الاحتياطية (كملف مستند):');
      return;
    }
    case 'reload': {
      await ctx.reply('🔄 تمت إعادة تحميل الإعدادات من قاعدة البيانات.');
      return;
    }
    default: {
      await ctx.reply('❓ أمر غير معروف: ' + esc(data));
    }
  }
}

// ---------- معالجة نصوص المطور الحساسة ----------
async function handleDevTextInput(ctx, state) {
  const st = db.data.settings;
  const text = ctx.message.text;

  if (state === 'starttext') {
    st.startText = text;
    db.clearState('await_' + ctx.from.id);
    db.save();
    await ctx.reply('✅ تم حفظ رسالة /start الجديدة:\n\n' + esc(text));
    return true;
  }
  if (state === 'broadcast') {
    db.clearState('await_' + ctx.from.id);
    db.save();
    await doBroadcast(ctx, ctx.message);
    return true;
  }
  if (state === 'chadd') {
    db.addChannel(text.trim());
    db.clearState('await_' + ctx.from.id);
    db.save();
    await ctx.reply('✅ تمت إضافة: <code>' + esc(text.trim()) + '</code>');
    return true;
  }
  if (state === 'sysprompt') {
    ai.updateSettings({ systemPrompt: text });
    db.clearState('await_' + ctx.from.id);
    await ctx.reply('✅ تم حفظ تعليمات النظام.');
    return true;
  }
  if (state === 'modelname') {
    ai.updateSettings({ activeModel: text.trim() === 'افتراضي' ? null : text.trim() });
    db.clearState('await_' + ctx.from.id);
    await ctx.reply('✅ تم ضبط النموذج: ' + esc(text.trim()));
    return true;
  }
  if (state === 'tooltext_' + '') { /* غير مستخدم */ }
  if (state && state.indexOf('tooltext_') === 0) {
    const n = parseInt(state.replace('tooltext_', ''), 10);
    st.toolTexts = st.toolTexts || {};
    st.toolTexts[n] = text;
    db.clearState('await_' + ctx.from.id);
    db.save();
    await ctx.reply('✅ تم تحديث نص القسم #' + (n + 1));
    return true;
  }
  if (state === 'ufind') {
    db.clearState('await_' + ctx.from.id);
    db.save();
    const id = firstInt(text);
    const u = id !== null ? db.data.users[id] : null;
    if (!u) { await ctx.reply('❌ المستخدم غير موجود.'); return true; }
    await ctx.reply('👤 <b>بيانات المستخدم</b>\n• ID: <code>' + u.id + '</code>\n• الاسم: ' + esc(u.firstName || '-') + '\n• اليوزر: @' + esc(u.username || '-') + '\n• محظور: ' + (u.banned ? 'نعم' : 'لا') + '\n• الطلبون اليوم: ' + ((u.dailyUsage && u.dailyUsage[todayKey()]) || 0) + '\n• انضم: ' + esc(u.joinedAt ? u.joinedAt.slice(0, 10) : '-'));
    return true;
  }
  if (state === 'uban' || state === 'uunban') {
    db.clearState('await_' + ctx.from.id);
    db.save();
    const id = firstInt(text);
    if (id === null || !db.data.users[id]) { await ctx.reply('❌ المستخدم غير موجود.'); return true; }
    db.data.users[id].banned = state === 'uban';
    db.save();
    await ctx.reply(state === 'uban' ? '🚫 تم حظر المستخدم.' : '✅ تم فك الحظر.');
    return true;
  }
  if (state === 'ulimit') {
    db.clearState('await_' + ctx.from.id);
    db.save();
    const parts = text.trim().split(/\s+/);
    const id = firstInt(parts[0]);
    const lim = firstInt(parts.slice(1).join(' '));
    if (id === null || lim === null || !db.data.users[id]) { await ctx.reply('❌ صيغة غير صحيحة أو مستخدم غير موجود.'); return true; }
    db.data.users[id].dailyLimit = lim;
    db.save();
    await ctx.reply('✅ تم ضبط الحد اليومي للمستخدم ' + id + ' إلى ' + (lim === 0 ? 'غير محدود' : lim));
    return true;
  }
  if (state === 'udm') {
    db.clearState('await_' + ctx.from.id);
    db.save();
    const sp = text.indexOf(' ');
    const idStr = sp > 0 ? text.slice(0, sp) : text;
    const msg = sp > 0 ? text.slice(sp + 1) : '';
    const id = firstInt(idStr);
    if (id === null || !db.data.users[id] || !msg) { await ctx.reply('❌ صيغة غير صحيحة.'); return true; }
    try {
      await ctx.api.sendMessage(id, '✉️ <b>رسالة من المطور:</b>\n\n' + esc(msg), { parse_mode: 'HTML' });
      await ctx.reply('✅ تم الإرسال.');
    } catch (e) {
      await ctx.reply('❌ فشل الإرسال: ' + esc(e.message));
    }
    return true;
  }
  if (state === 'uwipe') {
    db.clearState('await_' + ctx.from.id);
    db.save();
    const id = firstInt(text);
    if (id === null || !db.data.users[id]) { await ctx.reply('❌ المستخدم غير موجود.'); return true; }
    db.data.users[id].history = {};
    db.save();
    await ctx.reply('🧹 تم مسح ذاكرة المستخدم.');
    return true;
  }
  return false;
}

// ---------- الإذاعة ----------
async function doBroadcast(ctx, message) {
  const ids = db.getAllUserIds();
  const statusMsg = await ctx.reply('📣 <b>جاري الإذاعة إلى ' + ids.length + ' مستخدم …</b>');
  let ok = 0, fail = 0;
  for (const id of ids) {
    try {
      await ctx.api.copyMessage(Number(id), ctx.chat.id, message.message_id);
      ok++;
    } catch (e) {
      fail++;
    }
    // تجنب قيود معدل تليجرام
    await new Promise(function (r) { setTimeout(r, 60); });
  }
  db.bumpStat('broadcasts');
  db.save();
  await ctx.api.editMessageText(ctx.chat.id, statusMsg.message_id, '📣 <b>تقرير الإذاعة:</b>\n\n✅ وصلت إلى: <b>' + ok + '</b>\n❌ فشل الإرسال: <b>' + fail + '</b>', { parse_mode: 'HTML' });
}

// ---------- استقبال مستندات المطور (استعادة النسخة) ----------
bot.on('message:document', async (ctx) => {
  const state = db.getState('await_' + ctx.from.id);
  if (state === 'restore' && isDev(ctx)) {
    try {
      const doc = ctx.message.document;
      if (!doc.file_name || !doc.file_name.endsWith('.json')) {
        await ctx.reply('❌ يجب إرسال ملف JSON.');
        return;
      }
      const file = await ctx.api.getFile(doc.file_id);
      const res = await fetch('https://api.telegram.org/file/bot' + config.botToken + '/' + file.file_path);
      const jsonText = await res.text();
      await db.importAll(jsonText);
      db.clearState('await_' + ctx.from.id);
      db.save();
      await ctx.reply('✅ تمت استعادة النسخة الاحتياطية بنجاح.');
    } catch (e) {
      await ctx.reply('❌ فشل الاستعادة: ' + esc(e.message));
    }
    return;
  }
  await ctx.reply('📄 تم استلام ملف. حالياً أدعم استقبال ملفات JSON للاستعادة من المطور فقط.');
});

// ---------- معالج الأخطاء العام ----------
bot.catch(function (err) {
  console.error('[bot error]', err.error ? err.error.message : err.message);
  try {
    db.logError('bot', err.error ? err.error.message : err.message);
    db.save();
  } catch (e) { /* تجاهل */ }
});

// ---------- التشغيل ----------
async function main() {
  if (!config.botToken) {
    console.error('❌ يجب ضبط BOT_TOKEN في متغيرات البيئة. مثال: BOT_TOKEN=123:abc npm start');
    process.exit(1);
  }
  if (config.providers.length === 0) {
    console.error('⚠️ تحذير: لم يتم ضبط AI_API_KEY — ميزات الذكاء الاصطناعي لن تعمل حتى ضبط المفتاح.');
  }
  // استعادة النص الافتراضي إن لم يوجد
  if (!db.data.settings.startText) db.data.settings.startText = DEFAULT_START_TEXT;
  await db.save();
  console.log('✅ ' + config.appName + ' يعمل الآن …');
  console.log('   عدد الأدوات: ' + TOOLS.length + ' | المطورون: ' + config.devIds.join(', '));
  await bot.start();
}

main().catch(function (e) {
  console.error('❌ فشل تشغيل البوت:', e);
  process.exit(1);
});
