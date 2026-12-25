export const storageKey = 'microlearn-bookmarks';

export function parseBookmarks(raw: string | null, validIds: ReadonlySet<string>): string[] {
  try {
    const data: unknown = JSON.parse(raw ?? 'null');
    const candidate = Array.isArray(data) ? data : [];
    return Array.isArray(candidate)
      ? [...new Set(candidate.filter((id): id is string => typeof id === 'string' && validIds.has(id)))]
      : [];
  } catch {
    return [];
  }
}

export function toggleBookmark(bookmarks: string[], id: string) {
  return bookmarks.includes(id) ? bookmarks.filter(item => item !== id) : [...bookmarks, id];
}
