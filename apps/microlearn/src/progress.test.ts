import { describe, expect, it } from 'vitest';
import { lessonIds, lessons, units } from './content';
import { markComplete, parseProgress } from './progress';

describe('course catalog and progress', () => {
  it('contains three complete units with unique, stable identifiers', () => {
    expect(units.map(unit => unit.lessons.length)).toEqual([4, 4, 4]);
    expect(lessonIds.size).toBe(12);
    for (const lesson of lessons) {
      expect(lesson.id).toMatch(/^[a-z]+$/);
      expect(lesson.questions.length).toBeGreaterThanOrEqual(2);
      expect(lesson.questions.length).toBeLessThanOrEqual(3);
      expect(lesson.questions.every(question => question.choices[question.answer])).toBe(true);
    }
  });
  it('reads versioned and legacy data, deduplicates and ignores invalid records', () => {
    const expected = ['patterns', 'retries'];
    expect(parseProgress(JSON.stringify({ version: 1, completed: [...expected, 'unknown', null, 'retries'] }), lessonIds)).toEqual(expected);
    expect(parseProgress(JSON.stringify(expected), lessonIds)).toEqual(expected);
  });
  it('handles invalid storage and repeated completion', () => {
    expect(parseProgress('{', lessonIds)).toEqual([]);
    expect(parseProgress('{"version":2,"completed":["patterns"]}', lessonIds)).toEqual([]);
    expect(markComplete(markComplete([], 'patterns'), 'patterns')).toEqual(['patterns']);
  });

  it('computes accurate unit completion counts', () => {
    const completed = ['patterns', 'labels', 'tokens']; // 2 in unit 0, 1 in unit 1, 0 in unit 2
    const counts = units.map(unit => unit.lessons.filter(l => completed.includes(l.id)).length);
    expect(counts).toEqual([2, 1, 0]);
  });
});
