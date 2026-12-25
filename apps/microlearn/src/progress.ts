export const storageKey = 'microlearn-progress';
export const languageKey = 'microlearn-language';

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

export function markComplete(completed: string[], id: string) {
  return completed.includes(id) ? completed : [...completed, id];
}
