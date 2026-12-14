// وحدة تصميم وتعديل الصور
// - توليد صور من وصف نصي مع أنماط فنية وأبعاد
// - تعديل صور المستخدم عبر تحميلها ثم إرسالها لواجهة التعديل
import { InputFile } from 'grammy';
import config from './config.js';

export const STYLE_PRESETS = {
  'imgst_real': { label: 'واقعي 📷', suffix: 'ultra realistic photography, 8k, highly detailed, natural lighting, sharp focus, professional DSLR photo' },
  'imgst_cine': { label: 'سينمائي 🎬', suffix: 'cinematic shot, dramatic cinematic lighting, film grain, anamorphic lens, movie scene, color graded' },
  'imgst_anime': { label: 'أنمي 🌸', suffix: 'anime style, japanese animation art, vibrant colors, clean line art, studio quality anime illustration' },
  'imgst_3d': { label: 'ثلاثي الأبعاد 🧊', suffix: '3d render, octane render, blender style, soft studio lighting, subsurface scattering, high quality CGI' },
  'imgst_logo': { label: 'شعار 🎯', suffix: 'flat vector logo design, minimalist, clean geometric shapes, professional branding, white background' },
  'imgst_digi': { label: 'رسم رقمي 🎨', suffix: 'digital painting, concept art, detailed brushwork, artstation trending, vivid colors' },
  'imgst_water': { label: 'ألوان مائية 🖌️', suffix: 'watercolor painting style, soft washes, paper texture, artistic hand-painted look' },
  'imgst_cyber': { label: 'سايبربانك 🌃', suffix: 'cyberpunk style, neon lights, futuristic city, rain reflections, high tech low life aesthetic' },
  'imgst_min': { label: 'بسيط ✨', suffix: 'minimalist design, clean composition, negative space, simple elegant shapes' }
};

export const SIZE_PRESETS = {
  'imgsz_1_1': { label: 'مربع 1:1 ⬜', size: '1024x1024' },
  'imgsz_16_9': { label: 'عريض 16:9 ▭', size: '1792x1024' },
  'imgsz_9_16': { label: 'طولي 9:16 ▯', size: '1024x1792' },
  'imgsz_4_5': { label: 'بورتريه 4:5 ▯', size: '1024x1280' }
};

export const EDIT_PRESETS = [
  { id: 'imge_scene', label: 'تغيير المشهد 🌄', prompt: 'غيّر خلفية الصورة والمشهد المحيط بالكامل إلى مشهد جديد جميل واحترافي مع الحفاظ على العنصر الرئيسي كما هو.' },
  { id: 'imge_remove', label: 'إزالة تفاصيل 🧹', prompt: 'أزل العناصر الزائدة والتفاصيل غير المرغوبة من الصورة مع الحفاظ على العنصر الرئيسي بشكل طبيعي وواقعي.' },
  { id: 'imge_add', label: 'إضافة تفاصيل ➕', prompt: 'أضف تفاصيل جميلة وإثرائية للصورة تناسب محتواها بشكل احترافي وواقعي.' },
  { id: 'imge_style', label: 'تغيير النمط 🎨', prompt: 'حوّل نمط الصورة الفني إلى لوحة فنية رقمية احترافية مع الحفاظ على محتوى الصورة وعناصرها.' },
  { id: 'imge_colors', label: 'تغيير الألوان 🌈', prompt: 'غيّر نظام الألوان في الصورة إلى ألوان دافئة نابضة وجذابة مع الحفاظ على التفاصيل.' },
  { id: 'imge_light', label: 'تغيير الإضاءة 💡', prompt: 'حسّن إضاءة الصورة إلى إضاءة سينمائية درامية احترافية مع الحفاظ على المحتوى.' },
  { id: 'imge_quality', label: 'تحسين الجودة ✨', prompt: 'حسّن جودة الصورة ووضوحها وحِدّة التفاصيل إلى أقصى درجة ممكنة مع الحفاظ على المحتوى نفسه.' },
  { id: 'imge_merge', label: 'دمج أفكار بصرية 🌀', prompt: 'أعد تفسير الصورة بدمج عناصر خيالية إبداعية مع المشهد الحالي بشكل سلس ومذهل.' },
  { id: 'imge_upscale', label: 'ترقية الدقة 🔍', prompt: 'ارفع دقة الصورة وأعد بناء تفاصيلها بدقة عالية جداً ونقاء مثالي.' },
  { id: 'imge_bg', label: 'تغيير الخلفية 🖼️', prompt: 'استبدل خلفية الصورة بخلفية استوديو نظيفة أنيقة مع الحفاظ على العنصر الرئيسي.' }
];

// تحسين وصف المستخدم تلقائياً عبر نموذج المحادثة قبل التوليد
export async function enhancePrompt(provider, rawPrompt, styleKey) {
  const style = STYLE_PRESETS[styleKey];
  const instruction = 'أعد صياغة الوصف التالي إلى وصف إنجليزي احترافي غني بالتفاصيل لتوليد صورة بالذكاء الاصطناعي. أعد وصف إنجليزي فقط دون أي شرح أو علامات تنصيص، بحيث يكون دقيقاً وفنياً. الوصف: ' + rawPrompt;
  const result = await provider.chat([
    { role: 'system', content: 'You are a prompt engineer for AI image generation. Reply with the improved English prompt only, no quotes, no explanation.' },
    { role: 'user', content: instruction }
  ], 'images', { maxTokens: 300, temperature: 0.8 });
  let text = result.content.trim().replace(/^["']+|["']+$/g, '');
  if (style) text = text + ', ' + style.suffix;
  return text;
}

// توليد الصورة عبر المزود مع سلسلة بدائل
export async function generateImage(provider, prompt, size) {
  let lastErr = null;
  for (let i = 0; i < config.providers.length; i++) {
    const p = config.providers[(i + (provider.getSettings().providerIndex || 0)) % config.providers.length];
    try {
      const img = await provider.generateImage(p, prompt, size);
      return { image: img, provider: p.name };
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error('فشل توليد الصورة لدى جميع المزودين: ' + (lastErr ? lastErr.message : ''));
}

// تعديل صورة: buffer الصورة + وصف التعديل
export async function editImage(provider, imageBuffer, prompt) {
  let lastErr = null;
  for (let i = 0; i < config.providers.length; i++) {
    const p = config.providers[(i + (provider.getSettings().providerIndex || 0)) % config.providers.length];
    try {
      const img = await provider.editImage(p, imageBuffer, prompt);
      return { image: img, provider: p.name };
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error('فشل تعديل الصورة لدى جميع المزودين: ' + (lastErr ? lastErr.message : ''));
}

// تحويل نتيجة الصورة إلى InputFile لإرسالها في تليجرام
export function toInputFile(imageResult) {
  if (imageResult.type === 'b64') {
    return new InputFile(Buffer.from(imageResult.data, 'base64'), 'result.png');
  }
  return new InputFile(new URL(imageResult.data), 'result.png');
}

// إرسال الصورة للمستخدم (تُستخدم من وحدات القوائم)
export async function sendImageResult(ctx, imageResult, caption) {
  await ctx.replyWithPhoto(toInputFile(imageResult), { caption: caption });
}
