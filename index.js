// بوت Telegram: محادثة نصية وزخرفة حروف وعبارات مولدة بالذكاء الاصطناعي.
import { Bot, InputFile } from 'grammy';
import config from './config.js';
import JsonDB from './db.js';
import AIProvider from './provider.js';
import {
  CATEGORIES,
  LANGUAGES,
  categoryKeyboard,
  languageKeyboard,
  buildCategoryPrompt
} from './menus.js';
import { splitTelegramText } from './text.js';
import {
  DECORATION_LANGUAGES, decorationLanguageKeyboard, decorateText, decorationOptionsKeyboard, decorationSectionsKeyboard, getDecorationSection, buildDecorationPrompt
} from './text-decoration.js';
import { generateUniquePhrase } from './phrases.js';
import {
  adminPanel, adminStartTextMenu, adminBroadcastMenu, adminStatsMenu,
  adminChannelsMenu, adminProviderMenu, adminToolsMenu, adminUsersMenu, adminServerMenu
} from './admin.js';

const db = new JsonDB(config.dbFile);
const ai = new AIProvider(db);
const bot = new Bot(config.botToken || '');

function activeKey(userId) {
  return 'active-category:' + userId;
}

function getActive(userId) {
  const key = activeKey(userId);
  const saved = db.getState(key);
  if (saved && ['decorate', 'phrases'].includes(saved.category) && saved.expiresAt && saved.expiresAt < Date.now()) {
    db.clearState(key);
    return null;
  }
  if (saved && typeof saved === 'object' && CATEGORIES[saved.category]) return saved;
  if (typeof saved === 'string' && CATEGORIES[saved]) return { category: saved, language: null };
  return null;
}

async function showMenu(ctx, edit = false) {
  const name = ctx.from && ctx.from.first_name ? ctx.from.first_name : 'صديقي';
  const text = 'أهلاً ' + name + '، اختر قسماً أو أرسل سؤالك مباشرة.\n\n• زخرفة النصوص: كل حرف يتغير إلى شكل Unicode مزخرف قابل للنسخ.\n• عبارات منوعة: عبارة قصيرة من سطرين، مزخرفة ومولدة بالذكاء الاصطناعي دون تكرار.\n• يمكنك استخدام الذكاء الاصطناعي أيضاً للمحادثة والكتابة والترجمة والشرح.';
  const options = { reply_markup: categoryKeyboard() };
  if (edit && ctx.callbackQuery && ctx.callbackQuery.message) await ctx.editMessageText(text, options);
  else await ctx.reply(text, options);
}

function selectedKeyboard() {
  return { inline_keyboard: [[{ text: '↩️ تغيير القسم', callback_data: 'menu' }]] };
}


async function showDecorationMenu(ctx, edit = false) {
  const text = '🪄 اختر نوع المحتوى الذي تريد توليده بالذكاء الاصطناعي، ثم أرسل طلبك ليصلك النص جاهزاً للنسخ.';
  const options = { reply_markup: decorationSectionsKeyboard() };
  if (edit) await ctx.editMessageText(text, options);
  else await ctx.reply(text, options);
}

async function showDecorationLanguages(ctx, page = 0, edit = false) {
  const text = '✨ اختر لغة النص من القائمة، ثم أرسل النص لتحصل على 30 زخرفة للحروف نفسها مع رموز مميزة. اضغط رقم النمط لإرسال نسخته وحدها ونسخها.';
  const options = { reply_markup: decorationLanguageKeyboard(page) };
  if (edit) await ctx.editMessageText(text, options);
  else await ctx.reply(text, options);
}




async function sendDecorations(ctx, variants) {
  await ctx.reply('هذه 30 زخرفة للحروف. اختر رقم النمط من الأزرار ليُرسل لك وحده وتتمكن من نسخه بسهولة.');
  for (let offset = 0; offset < variants.length; offset += 5) {
    const group = variants.slice(offset, offset + 5);
    const lines = group.map((variant) => String(variant.id).padStart(2, '0') + ' · ' + variant.label + ': ' + variant.value);
    const options = offset + 5 >= variants.length ? { reply_markup: decorationOptionsKeyboard() } : undefined;
    await ctx.reply(lines.join('\n'), options);
    if (offset + 5 < variants.length) await new Promise((resolve) => setTimeout(resolve, 1050));
  }
}

function isDeveloper(userId) {
  return config.devIds.includes(Number(userId));
}

async function checkAccess(ctx) {
  const user = db.getUser(ctx.from.id);
  if (user.banned) {
    await ctx.reply('لا يمكنك استخدام هذا البوت حالياً.');
    return false;
  }
  const settings = db.data.settings || {};
  if (settings.maintenance && !isDeveloper(ctx.from.id)) {
    await ctx.reply('البوت تحت الصيانة حالياً. يرجى المحاولة لاحقاً.');
    return false;
  }
  const channels = db.getChannels();
  if (settings.forceSub !== false && channels.length && !isDeveloper(ctx.from.id)) {
    for (const channel of channels) {
      try {
        const member = await ctx.api.getChatMember(channel, ctx.from.id);
        const joined = ['member', 'administrator', 'creator'].includes(member.status) || (member.status === 'restricted' && member.is_member);
        if (!joined) {
          const buttons = channels.filter((item) => !String(item).startsWith('-')).map((item) => [{
            text: 'الانضمام إلى ' + String(item),
            url: 'https://t.me/' + String(item).replace(/^@/, '')
          }]);
          await ctx.reply('للمتابعة، اشترك في القناة المطلوبة ثم أرسل رسالتك مرة أخرى.' + (buttons.length ? '' : '\nالقناة: ' + channel), {
            reply_markup: buttons.length ? { inline_keyboard: buttons } : undefined
          });
          return false;
        }
      } catch (_) {
        // عند تعذر فحص القناة لا نمنع المستخدم احتياطياً.
      }
    }
  }
  return true;
}

async function consumeDailyUsage(ctx) {
  const user = db.getUser(ctx.from.id);
  const today = new Date().toISOString().slice(0, 10);
  const used = Number(user.dailyUsage && user.dailyUsage[today]) || 0;
  const limit = user.dailyLimit === null || user.dailyLimit === undefined
    ? config.limits.defaultDaily
    : Number(user.dailyLimit);
  if (limit > 0 && used >= limit) {
    await ctx.reply('وصلت إلى الحد اليومي وهو ' + limit + ' طلباً. حاول مجدداً غداً.');
    return false;
  }
  user.dailyUsage = user.dailyUsage || {};
  user.dailyUsage[today] = used + 1;
  await db.save();
  return true;
}

function adminActionKey(userId) {
  return 'admin-action:' + userId;
}

function getAdminAction(userId) {
  const action = db.getState(adminActionKey(userId));
  return action && typeof action === 'object' ? action : null;
}

function adminView(db, section = 'panel', page = 0) {
  if (section === 'start') return adminStartTextMenu(db);
  if (section === 'broadcast') return adminBroadcastMenu(db);
  if (section === 'stats') return adminStatsMenu(db);
  if (section === 'channels') return adminChannelsMenu(db);
  if (section === 'provider') return adminProviderMenu(db);
  if (section === 'tools') return adminToolsMenu(db, page);
  if (section === 'users') return adminUsersMenu(db);
  if (section === 'server') return adminServerMenu(db);
  return adminPanel(db, page);
}

async function showAdminView(ctx, section = 'panel', edit = false, page = 0) {
  if (!isDeveloper(ctx.from.id)) {
    await ctx.reply('هذا الأمر مخصص للمطور فقط. أضف رقم حسابك إلى DEV_IDS في ملف .env ثم أعد تشغيل البوت.');
    return false;
  }
  const view = adminView(db, section, page);
  const options = { reply_markup: { inline_keyboard: view.keyboard }, parse_mode: 'HTML' };
  if (edit && ctx.callbackQuery && ctx.callbackQuery.message) await ctx.editMessageText(view.text, options);
  else await ctx.reply(view.text, options);
  return true;
}

bot.command('admin', async (ctx) => {
  await showAdminView(ctx);
});

bot.command('panel', async (ctx) => {
  await showAdminView(ctx);
});

bot.command('start', async (ctx) => {
  db.touchUser(ctx.from);
  await db.save();
  if (!(await checkAccess(ctx))) return;
  await showMenu(ctx);
});

bot.command('menu', async (ctx) => {
  if (!(await checkAccess(ctx))) return;
  await showMenu(ctx);
});


bot.command('phrases', async (ctx) => {
  if (!(await checkAccess(ctx))) return;
  db.setState(activeKey(ctx.from.id), { category: 'phrases', expiresAt: Date.now() + 60 * 60 * 1000 });
  await db.save();
  await ctx.reply('🪶 أرسل أي كلمة أو موضوع اختياري، أو أرسل «ابدأ» لأولد لك عبارة قصيرة مزخرفة من سطرين.', { reply_markup: selectedKeyboard() });
});

bot.command('decorate', async (ctx) => {
  if (!(await checkAccess(ctx))) return;
  db.setState(activeKey(ctx.from.id), { category: 'decorate', step: 'menu', expiresAt: Date.now() + 60 * 60 * 1000 });
  await db.save();
  await showDecorationMenu(ctx);
});

bot.command('help', async (ctx) => {
  await ctx.reply('طريقة الاستخدام:\n1. اختر «زخرفة النصوص»، حدد اللغة، ثم أرسل النص لتحصل على 30 زخرفة حقيقية للحروف نفسها.\n2. اختر «عبارات منوعة» أو استخدم /phrases لتوليد عبارة قصيرة مزخرفة من سطرين دون تكرار.\n3. استخدم الأقسام الأخرى للمحادثة والشرح والترجمة والكتابة.\n\nالأوامر:\n/start أو /menu — عرض الأقسام\n/phrases — عبارات منوعة\n/decorate — زخرفة النصوص\n/help — طريقة الاستخدام\n/clear — مسح ذاكرة القسم الحالي\n/cancel — إلغاء اختيار القسم');
});

bot.command('clear', async (ctx) => {
  const active = getActive(ctx.from.id);
  if (active && CATEGORIES[active.category]) {
    await ai.clearHistory(ctx.from.id, CATEGORIES[active.category].mode);
    await ctx.reply('تم مسح ذاكرة قسم «' + CATEGORIES[active.category].label + '».');
  } else {
    await ai.clearHistory(ctx.from.id);
    await ctx.reply('تم مسح سجل المحادثة.');
  }
});

bot.command('cancel', async (ctx) => {
  db.clearState(activeKey(ctx.from.id));
  if (isDeveloper(ctx.from.id)) db.clearState(adminActionKey(ctx.from.id));
  await db.save();
  await ctx.reply('ألغيت اختيار القسم. يمكنك إرسال رسالة للمحادثة العامة أو اختيار قسم من القائمة.', {
    reply_markup: categoryKeyboard()
  });
});

bot.on('callback_query:data', async (ctx) => {
  const data = ctx.callbackQuery.data || '';
  await ctx.answerCallbackQuery();

  if (data === 'apanel') {
    await showAdminView(ctx, 'panel', true);
    return;
  }

  if (data.startsWith('atools:')) {
    await showAdminView(ctx, 'tools', true, Number(data.slice('atools:'.length)) || 0);
    return;
  }

  if (data === 'a:chtoggle') {
    if (!isDeveloper(ctx.from.id)) { await ctx.reply('هذا الخيار للمطور فقط.'); return; }
    db.data.settings.forceSub = db.data.settings.forceSub === false;
    await db.save();
    await showAdminView(ctx, 'channels', true);
    return;
  }

  if (data === 'a:chadd') {
    if (!isDeveloper(ctx.from.id)) { await ctx.reply('هذا الخيار للمطور فقط.'); return; }
    db.setState(adminActionKey(ctx.from.id), { type: 'add-channel' });
    await db.save();
    await ctx.reply('أرسل الآن معرف القناة أو المجموعة، مثل @mychannel أو -1001234567890.\nيجب أن يكون البوت مشرفاً في القناة حتى يستطيع فحص الاشتراك.');
    return;
  }

  if (data.startsWith('a:chdel:')) {
    if (!isDeveloper(ctx.from.id)) { await ctx.reply('هذا الخيار للمطور فقط.'); return; }
    const channel = decodeURIComponent(data.slice('a:chdel:'.length));
    db.removeChannel(channel);
    await db.save();
    await showAdminView(ctx, 'channels', true);
    return;
  }

  if (data.startsWith('a:chtest:')) {
    if (!isDeveloper(ctx.from.id)) { await ctx.reply('هذا الخيار للمطور فقط.'); return; }
    const channel = decodeURIComponent(data.slice('a:chtest:'.length));
    try {
      const chat = await ctx.api.getChat(channel);
      await ctx.reply('✅ القناة صالحة: ' + (chat.title || chat.username || channel) + '\nتأكد من إضافة البوت كمشرف فيها.');
    } catch (error) {
      await ctx.reply('❌ تعذر الوصول إلى القناة. تأكد من المعرف ومن أن البوت موجود فيها كمشرف.');
    }
    return;
  }

  if (data === 'a:bcstart') {
    if (!isDeveloper(ctx.from.id)) { await ctx.reply('هذا الخيار للمطور فقط.'); return; }
    db.setState(adminActionKey(ctx.from.id), { type: 'broadcast' });
    await db.save();
    await ctx.reply('أرسل الآن رسالة الإذاعة النصية، وستصل إلى جميع المستخدمين المسجلين في البوت. أرسل /cancel لإلغاء العملية.');
    return;
  }

  if (data.startsWith('a:')) {
    const adminSections = {
      astart: 'start', abc: 'broadcast', astats: 'stats', achan: 'channels',
      aprov: 'provider', atools: 'tools', ausers: 'users', aserv: 'server'
    };
    const section = adminSections[data.slice(2)];
    if (section) {
      await showAdminView(ctx, section, true);
      return;
    }
  }

  if (data === 'menu') {
    await showMenu(ctx, true);
    return;
  }

  if (data.startsWith('cat:')) {
    const categoryId = data.slice(4);
    if (!CATEGORIES[categoryId]) {
      await ctx.reply('هذا القسم غير متاح. استخدم /menu لاختيار قسم.');
      return;
    }
    if (categoryId === 'code') {
      await ctx.editMessageText(
        '💻 اختر لغة البرمجة. وإذا لم تجدها، اختر «سأحدد اللغة في طلبي» واكتب اسمها مع طلبك.',
        { reply_markup: languageKeyboard() }
      );
      return;
    }
    if (categoryId === 'phrases') {
      db.setState(activeKey(ctx.from.id), { category: 'phrases', expiresAt: Date.now() + 60 * 60 * 1000 });
      await db.save();
      await ctx.editMessageText('🪶 تم اختيار «عبارات منوعة». أرسل أي موضوع اختياري، وسأولد عبارة قصيرة مزخرفة من سطرين بلا تكرار.', { reply_markup: selectedKeyboard() });
      return;
    }
    if (categoryId === 'decorate') {
      db.setState(activeKey(ctx.from.id), { category: 'decorate', step: 'menu', expiresAt: Date.now() + 60 * 60 * 1000 });
      await db.save();
      await showDecorationMenu(ctx, true);
      return;
    }
    db.setState(activeKey(ctx.from.id), { category: categoryId, language: null });
    await db.save();
    await ctx.editMessageText(
      '✅ تم اختيار «' + CATEGORIES[categoryId].label + '».\n' + CATEGORIES[categoryId].description + '.\n\nأرسل طلبك الآن، ويمكنك تغيير القسم من الزر أدناه.',
      { reply_markup: selectedKeyboard() }
    );
    return;
  }

  if (data.startsWith('lang:')) {
    const languageId = data.slice(5);
    const language = LANGUAGES.find(([id]) => id === languageId);
    if (!language) {
      await ctx.reply('لم أتعرف على اللغة المختارة. اخترها مرة أخرى من /menu.');
      return;
    }
    const languageName = languageId === 'ask' ? null : language[1];
    db.setState(activeKey(ctx.from.id), { category: 'code', language: languageName });
    await db.save();
    await ctx.editMessageText(
      '✅ تم اختيار قسم كتابة الأكواد' + (languageName ? ' بلغة ' + languageName : '') + '.\nأرسل وصف البرنامج أو الكود الذي تريد شرحه أو تصحيحه.',
      { reply_markup: selectedKeyboard() }
    );
    return;
  }

  if (data === 'decsections') {
    await showDecorationMenu(ctx, true);
    return;
  }

  if (data.startsWith('decsec:')) {
    const sectionId = data.slice('decsec:'.length);
    const section = getDecorationSection(sectionId);
    if (!section) {
      await ctx.reply('هذا القسم غير متاح. استخدم /decorate مرة أخرى.');
      return;
    }
    db.setState(activeKey(ctx.from.id), { category: 'decorate', step: 'prompt', section: sectionId, expiresAt: Date.now() + 60 * 60 * 1000 });
    await db.save();
    await ctx.editMessageText('✅ ' + section[1] + '\n' + section[2] + '\n\nأرسل طلبك الآن، وسأرسل النتيجة فقط جاهزة للنسخ.', { reply_markup: { inline_keyboard: [[{ text: '↩️ رجوع لقائمة الزخرفة', callback_data: 'decsections' }], [{ text: '🏠 تغيير القسم', callback_data: 'menu' }]] } });
    return;
  }

  if (data.startsWith('declangpage:')) {
    const page = Number(data.slice('declangpage:'.length));
    await showDecorationLanguages(ctx, page, true);
    return;
  }

  if (data.startsWith('declang:')) {
    const languageId = data.slice('declang:'.length);
    const language = DECORATION_LANGUAGES.find(([id]) => id === languageId);
    if (!language) {
      await ctx.reply('لم أتعرف على اللغة المختارة. افتح قسم زخرفة النصوص من /menu.');
      return;
    }
    db.setState(activeKey(ctx.from.id), {
      category: 'decorate',
      step: 'text',
      language: languageId,
      expiresAt: Date.now() + 60 * 60 * 1000
    });
    await db.save();
    await ctx.editMessageText('✅ اخترت لغة «' + language[1] + '». أرسل النص الآن لأنتج 30 نمطاً مختلفاً لزخرفة الحروف.');
    return;
  }

  if (data.startsWith('decorpick:')) {
    const styleId = Number(data.slice('decorpick:'.length));
    const active = getActive(ctx.from.id);
    const selected = active && active.category === 'decorate' && Array.isArray(active.lastVariants)
      ? active.lastVariants.find((item) => item.id === styleId)
      : null;
    if (!selected) {
      await ctx.reply('انتهت صلاحية قائمة الزخارف. اختر «زخرفة النصوص» وأرسل النص مرة أخرى.');
      return;
    }
    await ctx.reply(selected.value);
    return;
  }


  await ctx.answerCallbackQuery({ text: 'هذا الخيار غير متاح.' }).catch(() => {});
});


bot.on('message:text', async (ctx) => {
  if (!ctx.from || !ctx.chat) return;
  const text = String(ctx.message.text || '').trim();
  if (!text) return;
  if (text.startsWith('/')) {
    await ctx.reply('الأمر غير معروف. استخدم /help لمعرفة الأوامر المتاحة.');
    return;
  }
  if (!(await checkAccess(ctx))) return;

  db.touchUser(ctx.from);
  await db.save();

  const adminAction = getAdminAction(ctx.from.id);
  if (adminAction && isDeveloper(ctx.from.id)) {
    if (adminAction.type === 'add-channel') {
      const channel = text.replace(/\s+/g, '').trim();
      if (!/^@[A-Za-z0-9_]{4,}|^-100\d{5,}$/.test(channel)) {
        await ctx.reply('المعرف غير صالح. أرسل معرفاً مثل @mychannel أو رقماً يبدأ بـ -100.');
        return;
      }
      db.addChannel(channel);
      db.clearState(adminActionKey(ctx.from.id));
      await db.save();
      await ctx.reply('✅ تمت إضافة ' + channel + ' إلى الاشتراك الإجباري. فعّل الزر من لوحة القنوات إذا لم يكن مفعلاً.');
      return;
    }

    if (adminAction.type === 'broadcast') {
      db.clearState(adminActionKey(ctx.from.id));
      await db.save();
      const progress = await ctx.reply('📣⏳ جارٍ إرسال الرسالة إلى المستخدمين…');
      const ids = db.getAllUserIds();
      let success = 0;
      let failed = 0;
      for (const id of ids) {
        try {
          await ctx.api.sendMessage(Number(id), text);
          success += 1;
        } catch (error) {
          failed += 1;
          db.logError('broadcast', 'user ' + id + ': ' + (error && error.message ? error.message : String(error)));
        }
        await new Promise((resolve) => setTimeout(resolve, 45));
      }
      db.bumpStat('broadcasts');
      await db.save();
      await ctx.api.deleteMessage(ctx.chat.id, progress.message_id).catch(() => {});
      await ctx.reply('✅ انتهت الإذاعة.\nنجح الإرسال: ' + success + '\nفشل الإرسال: ' + failed + '\nالإجمالي: ' + ids.length);
      return;
    }
  }

  const active = getActive(ctx.from.id);

  if (active.category === 'decorate' && active.step !== 'prompt') {
    await showDecorationMenu(ctx);
    return;
  }
  if (!(await consumeDailyUsage(ctx))) return;


  if (active.category === 'decorate') {
    const progress = await ctx.reply('🪄⏳ أجهز المحتوى…');
    try {
      const result = await ai.chat([{ role: 'system', content: buildDecorationPrompt(active.section, text) }], 'decorate', { maxTokens: 1200, temperature: 0.95 });
      await ctx.api.deleteMessage(ctx.chat.id, progress.message_id).catch(() => {});
      const clean = String(result.content || '').replace(/^```(?:text|markdown)?\s*/i, '').replace(/\s*```$/i, '').trim();
      for (const part of splitTelegramText(clean)) await ctx.reply(part);
      db.bumpStat('ai');
      await db.save();
    } catch (error) {
      await ctx.api.deleteMessage(ctx.chat.id, progress.message_id).catch(() => {});
      await ctx.reply(error && error.message ? error.message : 'تعذر توليد المحتوى حالياً. حاول مرة أخرى.');
    }
    return;
  }


  if (active.category === 'phrases') {
    const progress = await ctx.reply('🪶⏳ أبحث عن عبارة جديدة غير مكررة…');
    try {
      const result = await generateUniquePhrase(ai, db, ctx.from.id, text);
      db.bumpStat('phrases');
      await db.save();
      await ctx.api.deleteMessage(ctx.chat.id, progress.message_id).catch(() => {});
      await ctx.reply(result.original);
    } catch (error) {
      await ctx.api.deleteMessage(ctx.chat.id, progress.message_id).catch(() => {});
      await ctx.reply(error && error.message ? error.message : 'تعذر توليد عبارة جديدة حالياً.');
    }
    return;
  }

  const category = CATEGORIES[active.category] || CATEGORIES.general;
  const prompt = buildCategoryPrompt(category.id, active.language, text);
  await db.save();
  const progress = await ctx.reply('⏳ أجهّز إجابتك…');
  try {
    await ctx.api.sendChatAction(ctx.chat.id, 'typing').catch(() => {});
    const result = await ai.chatWithMemory(ctx.from.id, category.mode, prompt);
    db.bumpStat('ai');
    await db.save();
    await ctx.api.deleteMessage(ctx.chat.id, progress.message_id).catch(() => {});
    const parts = splitTelegramText(result.content);
    for (let index = 0; index < parts.length; index++) {
      await ctx.reply(parts[index]);
      if (index < parts.length - 1) await new Promise((resolve) => setTimeout(resolve, 1050));
    }
  } catch (error) {
    db.logError('text-chat', error && error.message ? error.message : String(error));
    await db.save();
    await ctx.api.deleteMessage(ctx.chat.id, progress.message_id).catch(() => {});
    await ctx.reply('تعذر إعداد الرد حالياً. تحقق من إعداد مفتاح مزود الذكاء الاصطناعي واتصال الخادم، ثم أعد المحاولة.\n\nالتفاصيل: ' + (error && error.message ? error.message : 'خطأ غير معروف'));
  }
});

bot.on('message', async (ctx) => {
  if (!ctx.from) return;
  db.touchUser(ctx.from);
  await db.save();
  await ctx.reply('أرسل نصاً لزخرفته أو اطلب عبارة منوعة أو اطرح سؤالاً. استخدم /menu لعرض الأقسام.');
});

bot.catch(async (error) => {
  const message = error && error.error && error.error.message ? error.error.message : error.message;
  console.error('[bot error]', message);
  try {
    db.logError('bot', message || 'خطأ غير معروف');
    await db.save();
  } catch (_) {}
});

async function main() {
  if (!config.botToken) {
    console.error('يجب ضبط BOT_TOKEN في متغيرات البيئة قبل تشغيل البوت.');
    process.exit(1);
  }
  if (config.providers.length === 0) {
    console.warn('تنبيه: لا يوجد مفتاح لمحادثات النص؛ يمكنك إضافة GEMINI_API_KEY أو AI_API_KEY.');
  }
  await bot.api.setMyCommands([
    { command: 'start', description: 'بدء الاستخدام واختيار قسم' },
    { command: 'menu', description: 'عرض أقسام المساعد' },
    { command: 'admin', description: 'لوحة المطور' },
    { command: 'phrases', description: 'توليد عبارات قصيرة مزخرفة' },
    { command: 'decorate', description: 'زخرفة نص بأي لغة' },
    { command: 'help', description: 'طريقة الاستخدام' },
    { command: 'clear', description: 'مسح ذاكرة المحادثة الحالية' },
    { command: 'cancel', description: 'إلغاء اختيار القسم' }
  ]).catch((error) => console.warn('تعذر تحديث قائمة أوامر Telegram:', error.message));
  console.log('✅ بوت Telegram يعمل.');
  await bot.start();
}

main().catch((error) => {
  console.error('فشل تشغيل البوت:', error);
  process.exit(1);
});
