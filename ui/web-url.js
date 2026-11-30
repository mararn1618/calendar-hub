export function webUrl(value) {
  if (typeof value !== 'string') return;
  const text = value.trim();
  if (!/^https?:\/\//i.test(text) || /[\u0000-\u001f\u007f\\]/.test(text)) return;
  const url = URL.parse(text);
  if (url && !url.username && !url.password) return url;
}
