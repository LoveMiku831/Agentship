export const storageKey = 'microlearn-progress';
export const recentStorageKey = 'microlearn-recent';

export function parseProgress(raw: string | null, validIds: ReadonlySet<string>): string[] {
  try {
    const data: unknown = JSON.parse(raw ?? 'null');
    const candidate = Array.isArray(data) ? data : (
      data && typeof data === 'object' && 'version' in data && data.version === 1 && 'completed' in data
        ? data.completed : []
    );
    return Array.isArray(candidate)
      ? [...new Set(candidate.filter((id): id is string => typeof id === 'string' && validIds.has(id)))]
      : [];
  } catch {
    return [];
  }
}

export function parseRecent(raw: string | null, validIds: ReadonlySet<string>): string[] {
  try {
    const data: unknown = JSON.parse(raw ?? 'null');
    return Array.isArray(data)
      ? [...new Set(data.filter((id): id is string => typeof id === 'string' && validIds.has(id)))].slice(0, 3)
      : [];
  } catch {
    return [];
  }
}

export function markComplete(completed: string[], id: string) {
  return completed.includes(id) ? completed : [...completed, id];
}

export function updateRecent(recent: string[], id: string, validIds: ReadonlySet<string>) {
  if (!validIds.has(id)) return recent;
  const filtered = recent.filter(r => r !== id);
  return [id, ...filtered].slice(0, 3);
}
