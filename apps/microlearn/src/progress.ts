export const storageKey = 'microlearn-progress';
export const practiceKey = 'microlearn-practice';

export type MissedQuestion = { lessonId: string; questionIndex: number };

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

export function parsePractice(raw: string | null, validLessons: ReadonlySet<string>): MissedQuestion[] {
  try {
    const data: unknown = JSON.parse(raw ?? 'null');
    return Array.isArray(data)
      ? data.filter((item): item is MissedQuestion =>
          item && typeof item === 'object' &&
          'lessonId' in item && typeof item.lessonId === 'string' &&
          'questionIndex' in item && typeof item.questionIndex === 'number' &&
          validLessons.has(item.lessonId)
        ).filter((item, index, self) =>
          index === self.findIndex(t => t.lessonId === item.lessonId && t.questionIndex === item.questionIndex)
        )
      : [];
  } catch {
    return [];
  }
}

export function markComplete(completed: string[], id: string) {
  return completed.includes(id) ? completed : [...completed, id];
}

export function addMissedQuestion(practice: MissedQuestion[], lessonId: string, questionIndex: number) {
  if (practice.some(p => p.lessonId === lessonId && p.questionIndex === questionIndex)) {
    return practice;
  }
  return [...practice, { lessonId, questionIndex }];
}

export function removeMissedQuestion(practice: MissedQuestion[], lessonId: string, questionIndex: number) {
  return practice.filter(p => !(p.lessonId === lessonId && p.questionIndex === questionIndex));
}
