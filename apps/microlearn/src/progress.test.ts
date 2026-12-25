import { describe, expect, it } from 'vitest';
import { lessonIds, lessons, units } from './content';
import { addMissedQuestion, markComplete, parsePractice, parseProgress, removeMissedQuestion } from './progress';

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
  it('manages practice records with deduplication and validation', () => {
    const raw = JSON.stringify([
      { lessonId: 'patterns', questionIndex: 0 },
      { lessonId: 'patterns', questionIndex: 0 },
      { lessonId: 'invalid', questionIndex: 0 },
      { lessonId: 'retries', questionIndex: 1 }
    ]);
    const parsed = parsePractice(raw, lessonIds);
    expect(parsed).toEqual([{ lessonId: 'patterns', questionIndex: 0 }, { lessonId: 'retries', questionIndex: 1 }]);

    let practice = addMissedQuestion(parsed, 'patterns', 0);
    expect(practice.length).toBe(2);
    practice = addMissedQuestion(practice, 'patterns', 1);
    expect(practice.length).toBe(3);

    practice = removeMissedQuestion(practice, 'patterns', 0);
    expect(practice).toEqual([{ lessonId: 'retries', questionIndex: 1 }, { lessonId: 'patterns', questionIndex: 1 }]);
  });
});
