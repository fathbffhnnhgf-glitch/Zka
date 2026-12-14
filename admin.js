// لوحة تحكم المطور (+100 زر تفاعلي) — مقتصرة على معرفات المطورين
import { chunk, esc, fmtUptime, serverInfo, todayKey } from './util.js';
import { TOOLS, TOOLS_PER_PAGE } from './menus.js';
import config from './config.js';

const ADMINS_PER_PAGE = 5;

// الأقسام الرئيسية للوحة المطور
const ADMIN_SECTIONS = [
  ['astart', '📝 تغيير رسالة /start'],
  ['abc', '📣 إذاعة لكل المستخدمين'],
  ['astats', '📊 إحصائيات البوت'],
  ['achan', '📢 الاشتراك الإجباري'],
  ['aprov', '🧠 إعدادات مزود الذكاء الاصطناعي'],
  ['atools', '🧩 إدارة الأقسام والأدوات (' + TOOLS.length + ')'],
  ['ausers', '👥 إدارة المستخدمين'],
  ['aserv', '🖥️ إدارة السيرفر والنظام']
];

function navRows(prefix, page, totalPages) {
  const nav = [];
  if (page > 0) nav.push({ text: '◀️', callback_data: prefix + (page - 1) });
  nav.push({ text: '📄 ' + (page + 1) + '/' + totalPages, callback_data: 'anoop' });
  if (page < totalPages - 1) nav.push({ text: '▶️', callback_data: prefix + (page + 1) });
  nav.push({ text: '🏠', callback_data: 'apanel' });
  return [nav];
}

// ---------- القوائم الفرعية لكل قسم ----------
export function adminPanel(db, page) {
  const rows = chunk(ADMIN_SECTIONS.map(function (s) {
    return [{ text: s[1], callback_data: 'a:' + s[0] }];
  }), 2).map(function (r) { return r[0]; });
  const st = db.data.settings;
  const status = (st.maintenance ? '🟠 وضع الصيانة مفعّل' : '🟢 البوت يعمل') +
    ' | المستخدمون: ' + Object.keys(db.data.users).length;
  const text = '🛠️ <b>لوحة تحكم المطور</b>\n' + esc(status) + '\n\nاختر القسم المطلوب:';
  return { text: text, keyboard: rows };
}

export function adminStartTextMenu(db) {
  const st = db.data.settings;
  const current = st.startText || '(النص الافتراضي)';
  const text = '📝 <b>تغيير رسالة /start</b>\n\nالنص الحالي:\n<i>' + esc(current) + '</i>\n\nاضغط «تعديل النص» ثم أرسل النص الجديد. يمكنك استخدام {name} لإدراج اسم المستخدم تلقائياً.';
  return {
    text: text,
    keyboard: [
      [{ text: '✏️ تعديل النص', callback_data: 'a:startedit' }],
      [{ text: '♻️ استعادة النص الافتراضي', callback_data: 'a:startreset' }],
      [{ text: '↩️ رجوع للوحة', callback_data: 'apanel' }]
    ]
  };
}

export function adminBroadcastMenu(db) {
  const st = db.data.settings;
  const users = Object.keys(db.data.users).length;
  return {
    text: '📣 <b>إذاعة لكل المستخدمين</b>\n\nعدد المستخدمين المسجلين: <b>' + users + '</b>\n\nاضغط «بدء إذاعة» ثم أرسل الرسالة (نص أو صورة أو ملف) وسيتم إرسالها للجميع مع تقرير بالنتائج.',
    keyboard: [
      [{ text: '🚀 بدء إذاعة', callback_data: 'a:bcstart' }],
      [{ text: '↩️ رجوع للوحة', callback_data: 'apanel' }]
    ]
  };
}

export function adminStatsMenu(db) {
  const s = db.getStats();
  const users = Object.keys(db.data.users).length;
  const activeDay = db.getActiveUsers(1).length;
  const activeWeek = db.getActiveUsers(7).length;
  const activeMonth = db.getActiveUsers(30).length;
  const si = serverInfo();
  const today = todayKey();
  let aiToday = 0;
  for (const id of Object.keys(db.data.users)) {
    aiToday += (db.data.users[id].dailyUsage && db.data.users[id].dailyUsage[today]) || 0;
  }
  const text = '📊 <b>إحصائيات البوت</b>\n\n' +
    '👥 إجمالي المستخدمين: <b>' + users + '</b>\n' +
    '🟢 النشطون اليوم: <b>' + activeDay + '</b>\n' +
    '🗓️ النشطون هذا الأسبوع: <b>' + activeWeek + '</b>\n' +
    '📆 النشطون هذا الشهر: <b>' + activeMonth + '</b>\n' +
    '🚫 المحظورون: <b>' + db.findBanned().length + '</b>\n\n' +
    '🤖 طلبات الذكاء الاصطناعي: <b>' + (s.ai || 0) + '</b>\n' +
    '🎨 صور مصممة: <b>' + (s.images || 0) + '</b>\n' +
    '🖼️ صور معدلة: <b>' + (s.edits || 0) + '</b>\n' +
    '💻 أكواد مولدة: <b>' + (s.codes || 0) + '</b>\n' +
    '📣 إذاعات: <b>' + (s.broadcasts || 0) + '</b>\n' +
    '⚡ طلبات اليوم: <b>' + aiToday + '</b>\n\n' +
    '🖥️ <b>حالة السيرفر:</b>\n' +
    '• المعالج: ' + esc(si.cpuModel) + ' (' + si.cpuCount + ' نواة)\n' +
    '• الذاكرة: ' + si.freeMemMB + ' MB حرة من ' + si.totalMemMB + ' MB\n' +
    '• ذاكرة العملية: ' + si.rssMB + ' MB\n' +
    '• مدة تشغيل الجهاز: ' + fmtUptime(si.uptimeSec) + '\n' +
    '• Node: ' + si.nodeVersion + ' | ' + si.platform + '/' + si.arch;
  return { text: text, keyboard: [[{ text: '♻️ تحديث', callback_data: 'a:astats' }], [{ text: '↩️ رجوع للوحة', callback_data: 'apanel' }]] };
}

export function adminChannelsMenu(db) {
  const st = db.data.settings;
  const chans = db.getChannels();
  const rows = [];
  for (const c of chans) {
    rows.push([
      { text: '✅ ' + c, callback_data: 'a:chtest:' + encodeURIComponent(c) },
      { text: '🗑️ حذف', callback_data: 'a:chdel:' + encodeURIComponent(c) }
    ]);
  }
  rows.push([{ text: (st.forceSub !== false ? '🟢 الاشتراك الإجباري: مفعّل' : '🔴 الاشتراك الإجباري: معطل'), callback_data: 'a:chtoggle' }]);
  rows.push([{ text: '➕ إضافة قناة/مجموعة', callback_data: 'a:chadd' }]);
  rows.push([{ text: '↩️ رجوع للوحة', callback_data: 'apanel' }]);
  return { text: '📢 <b>الاشتراك الإجباري</b>\n\nالقنوات المضافة (' + chans.length + '):', keyboard: rows };
}

export function adminProviderMenu(db) {
  const st = db.getSettings();
  const providers = config.providers.map(function (p, i) {
    return { name: p.name, model: p.model, active: i === (st.providerIndex || 0) };
  });
  const rows = [];
  for (const p of providers) {
    rows.push([{ text: (p.active ? '🟢 ' : '⚪ ') + p.name + ' (' + p.model + ')', callback_data: 'a:provsel:' + config.providers.indexOf(config.providers.find(function (x) { return x.name === p.name; })) }]);
  }
  rows.push([{ text: '🩺 فحص اتصال المزود', callback_data: 'a:provcheck' }]);
  rows.push([
    { text: '🎯 الحرارة: ' + st.temperature, callback_data: 'a:provtemp' },
    { text: '📏 التوكنات: ' + st.maxTokens, callback_data: 'a:provmax' }
  ]);
  rows.push([
    { text: '🧠 الذاكرة: ' + st.memoryLimit, callback_data: 'a:provmem' },
    { text: '📝 تعليمات النظام', callback_data: 'a:provsyse' },
    { text: '🧮 تعيين النموذج يدوياً', callback_data: 'a:provmodel' }
  ]);
  rows.push([{ text: '♻️ إعادة تعليمات النظام الافتراضية', callback_data: 'a:provsysr' }]);
  rows.push([
    { text: (st.imagesEnabled !== false ? '🎨 الصور: مفعلة' : '🚫 الصور: معطلة'), callback_data: 'a:imgtoggle' },
    { text: (st.codeEnabled !== false ? '💻 الأكواد: مفعلة' : '🚫 الأكواد: معطلة'), callback_data: 'a:codetoggle' }
  ]);
  rows.push([{ text: '↩️ رجوع للوحة', callback_data: 'apanel' }]);
  const names = providers.map(function (p) { return (p.active ? '🟢 ' : '⚪ ') + p.name; }).join(' | ');
  return {
    text: '🧠 <b>إعدادات مزود الذكاء الاصطناعي</b>\n\nالمزودون: ' + esc(names || 'لا يوجد') + '\nالنموذج المخصص: ' + esc(db.data.settings.activeModel || 'افتراضي المزود'),
    keyboard: rows
  };
}

// إدارة الأدوات: صفحة لكل 5 أدوات، لكل أداة (تفعيل/تعطيل + تعديل النص) — أكثر من 100 زر فعلي
export function adminToolsMenu(db, page) {
  const st = db.data.settings;
  const disabled = st.disabledTools || {};
  const texts = st.toolTexts || {};
  const totalPages = Math.ceil(TOOLS.length / ADMINS_PER_PAGE);
  const p = Math.max(0, Math.min(page, totalPages - 1));
  const rows = [];
  for (let i = p * ADMINS_PER_PAGE; i < Math.min((p + 1) * ADMINS_PER_PAGE, TOOLS.length); i++) {
    const on = !disabled[i];
    rows.push([
      { text: (on ? '🟢' : '🔴') + ' #' + (i + 1), callback_data: 'a:ttoggle:' + i },
      { text: '✏️ ' + esc((texts[i] || TOOLS[i][0]).slice(0, 24)), callback_data: 'a:tedit:' + i },
      { text: '♻️', callback_data: 'a:trename:' + i }
    ]);
  }
  rows.push(...navRows('atools:', p, totalPages));
  const enabledCount = TOOLS.length - Object.keys(disabled).length;
  return {
    text: '🧩 <b>إدارة الأقسام والأدوات</b>\n\nمفعّلة: <b>' + enabledCount + '</b> من ' + TOOLS.length + '\nاضغط على الرقم لتفعيل/تعطيل، وعلى القسم لتعديل نصه، وعلى ♻️ لاستعادة النص الأصلي.',
    keyboard: rows
  };
}

export function adminUsersMenu(db) {
  const users = Object.keys(db.data.users).length;
  return {
    text: '👥 <b>إدارة المستخدمين</b>\n\nإجمالي المستخدمين: <b>' + users + '</b>\nالمحظورون: <b>' + db.findBanned().length + '</b>',
    keyboard: [
      [{ text: '🔍 بحث عن مستخدم (ID)', callback_data: 'a:ufind' }],
      [{ text: '🚫 حظر مستخدم', callback_data: 'a:uban' }, { text: '✅ فك حظر', callback_data: 'a:uunban' }],
      [{ text: '📋 قائمة المحظورين', callback_data: 'a:ulist' }],
      [{ text: '🔢 ضبط حد يومي لمستخدم', callback_data: 'a:ulimit' }],
      [{ text: '✉️ رسالة خاصة لمستخدم', callback_data: 'a:udm' }],
      [{ text: '🧹 مسح ذاكرة مستخدم', callback_data: 'a:uwipe' }],
      [{ text: '↩️ رجوع للوحة', callback_data: 'apanel' }]
    ]
  };
}

export function adminServerMenu(db) {
  const st = db.data.settings;
  const si = serverInfo();
  return {
    text: '🖥️ <b>إدارة السيرفر والنظام</b>\n\n• المنصة: ' + si.platform + '/' + si.arch + '\n• Node: ' + si.nodeVersion + '\n• الذاكرة المستخدمة: ' + si.rssMB + ' MB\n• مدة التشغيل: ' + fmtUptime(si.uptimeSec),
    keyboard: [
      [{ text: (st.maintenance ? '🟠 وضع الصيانة: مفعّل (اضغط للإيقاف)' : '🟢 وضع الصيانة: معطل (اضغط للتفعيل)'), callback_data: 'a:maint' }],
      [{ text: '📜 سجل الأخطاء', callback_data: 'a:logs' }, { text: '🧹 مسح السجل', callback_data: 'a:logsclear' }],
      [{ text: '💾 نسخة احتياطية (إرسال الملف)', callback_data: 'a:backup' }],
      [{ text: '📥 استعادة نسخة (أرسل ملف JSON)', callback_data: 'a:restore' }],
      [{ text: '🔄 إعادة تحميل الإعدادات', callback_data: 'a:reload' }],
      [{ text: '📊 معلومات المعالج والذاكرة', callback_data: 'a:astats' }],
      [{ text: '↩️ رجوع للوحة', callback_data: 'apanel' }]
    ]
  };
}
