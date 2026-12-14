// أدوات مساعدة عامة
import os from 'os';

export function esc(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function todayKey(d) {
  const date = d || new Date();
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

export function fmtUptime(seconds) {
  const s = Math.floor(seconds);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d + ' يوم و ' + h + ' ساعة و ' + m + ' دقيقة';
}

export function serverInfo() {
  const mem = process.memoryUsage();
  const cpus = os.cpus();
  return {
    platform: os.platform(),
    arch: os.arch(),
    cpuModel: cpus.length > 0 ? cpus[0].model : 'غير معروف',
    cpuCount: cpus.length,
    totalMemMB: Math.round(os.totalmem() / 1048576),
    freeMemMB: Math.round(os.freemem() / 1048576),
    rssMB: Math.round(mem.rss / 1048576),
    heapMB: Math.round(mem.heapUsed / 1048576),
    uptimeSec: os.uptime(),
    nodeVersion: process.version
  };
}

// تقسيم مصفوفة إلى صفوف بحجم ثابت (لبناء لوحات المفاتيح)
export function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

// استخراج أول رقم من نص
export function firstInt(text) {
  const m = String(text || '').match(/-?\d+/);
  return m ? parseInt(m[0], 10) : null;
}
