// تجهيز الرسائل النصية الطويلة للإرسال عبر Telegram دون فقد أي جزء.
export function splitTelegramText(value, maxLength = 3900) {
  const text = String(value == null ? '' : value);
  if (!Number.isInteger(maxLength) || maxLength < 2 || maxLength > 4096) {
    throw new Error('حجم جزء الرسالة يجب أن يكون بين 2 و4096');
  }
  if (!text.length) return ['لم يصل رد نصّي من مزود الذكاء الاصطناعي.'];

  const chunks = [];
  let remaining = text;
  while (remaining.length > maxLength) {
    let splitAt = remaining.lastIndexOf('\n', maxLength - 1);
    if (splitAt < Math.floor(maxLength * 0.55)) splitAt = maxLength;
    else splitAt += 1;

    // لا تفصل زوج Unicode (مثل الإيموجي) بين جزأين.
    const previous = remaining.charCodeAt(splitAt - 1);
    const next = remaining.charCodeAt(splitAt);
    if (previous >= 0xd800 && previous <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) splitAt -= 1;

    chunks.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt);
  }
  if (remaining.length) chunks.push(remaining);
  return chunks;
}
