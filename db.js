// قاعدة البيانات الدائمة على القرص (JSON) مع كتابة آمنة ذرّية وطابور كتابة
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export class JsonDB {
  constructor(filePath) {
    this.filePath = filePath;
    this.queue = Promise.resolve();
    this.writeScheduled = false;
    this._load();
  }

  _load() {
    const dir = path.dirname(this.filePath);
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch (e) { /* تجاهل */ }
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        this.data = JSON.parse(raw);
      } else {
        this.data = {};
      }
    } catch (e) {
      console.error('[db] فشل تحميل قاعدة البيانات، سيتم إنشاء نسخة جديدة:', e.message);
      // نسخة احتياطية من الملف التالف
      try { fs.copyFileSync(this.filePath, this.filePath + '.corrupt.' + Date.now()); } catch (e2) { /* تجاهل */ }
      this.data = {};
    }
    // ضمان وجود البنية الأساسية
    if (!this.data.users) this.data.users = {};
    if (!this.data.stats) this.data.stats = { ai: 0, images: 0, edits: 0, codes: 0, broadcasts: 0 };
    if (!this.data.settings) this.data.settings = {};
    if (!this.data.channels) this.data.channels = [];
    if (!this.data.state) this.data.state = {};
    if (!this.data.logs) this.data.logs = [];
  }

  // كتابة ذرّية: كتابة في ملف مؤقت ثم rename (آمن ضد انقطاع الكهرباء/العملية)
  save() {
    this.queue = this.queue.then(() => this._doSave()).catch((e) => {
      console.error('[db] فشل الحفظ:', e.message);
    });
    return this.queue;
  }

  _doSave() {
    const tmp = this.filePath + '.tmp-' + crypto.randomBytes(4).toString('hex');
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 1), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  // المستخدمون
  getUser(id) {
    if (!this.data.users[id]) {
      this.data.users[id] = {
        id: id,
        joinedAt: new Date().toISOString(),
        username: null,
        firstName: null,
        banned: false,
        dailyLimit: null, // null = استخدام الحد الافتراضي
        dailyUsage: {},
        stats: { ai: 0, images: 0, edits: 0, codes: 0 },
        lastSeen: null
      };
    }
    return this.data.users[id];
  }

  touchUser(from) {
    const u = this.getUser(from.id);
    u.username = from.username || u.username;
    u.firstName = from.first_name || u.firstName;
    u.lastSeen = new Date().toISOString();
    return u;
  }

  getActiveUsers(days) {
    const since = Date.now() - days * 86400000;
    const out = [];
    for (const id of Object.keys(this.data.users)) {
      const u = this.data.users[id];
      if (u.lastSeen && new Date(u.lastSeen).getTime() >= since) out.push(u);
    }
    return out;
  }

  getAllUserIds() {
    return Object.keys(this.data.users);
  }

  findBanned() {
    return Object.values(this.data.users).filter((u) => u.banned);
  }

  // الإحصائيات
  bumpStat(key) {
    if (!this.data.stats[key]) this.data.stats[key] = 0;
    this.data.stats[key] += 1;
  }

  getStats() {
    return this.data.stats;
  }

  // سجلات الأخطاء
  logError(source, message) {
    this.data.logs.push({ t: new Date().toISOString(), src: source, msg: String(message).slice(0, 500) });
    if (this.data.logs.length > 300) this.data.logs = this.data.logs.slice(-300);
  }

  getLogs(limit) {
    const n = limit || 20;
    return this.data.logs.slice(-n).reverse();
  }

  clearLogs() {
    this.data.logs = [];
  }

  // حالة مؤقتة محفوظة في قاعدة البيانات (إذاعة، تعديل نص /start، تعديل صورة، انتظار نص)
  setState(key, value) {
    this.data.state[key] = value;
  }

  getState(key) {
    return this.data.state[key] || null;
  }

  clearState(key) {
    delete this.data.state[key];
  }

  // قنوات الاشتراك الإجباري
  addChannel(handle) {
    if (!this.data.channels.includes(handle)) this.data.channels.push(handle);
  }

  removeChannel(handle) {
    this.data.channels = this.data.channels.filter((c) => c !== handle);
  }

  getChannels() {
    return this.data.channels.slice();
  }

  // نسخة احتياطية / استعادة
  exportAll() {
    return JSON.stringify(this.data, null, 1);
  }

  importAll(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || !parsed.users) {
      throw new Error('بنية الملف غير صالحة');
    }
    this.data = parsed;
    this._load(); // يضمن البنية دون مسح البيانات الموجودة
    return this.save();
  }
}

export default JsonDB;
