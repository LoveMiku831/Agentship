export function estimateReadingTime(text: string, lang: 'en' | 'zh'): number {
  if (lang === 'en') {
    const words = text.trim().split(/\s+/).length;
    return Math.max(1, Math.ceil(words / 200));
  } else {
    const chars = text.replace(/\s/g, '').length;
    return Math.max(1, Math.ceil(chars / 300));
  }
}
