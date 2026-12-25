import { expect, it } from 'vitest';
import { i18n, units } from './content';

it('translates every course, lesson and quiz string without changing the English original', () => {
  function translated(key: 'unitTitle' | 'unitDesc' | 'lessonTitle' | 'lessonReading' | 'questionPrompt', source: string) {
    expect(i18n.en[key](source)).toBe(source);
    expect(i18n.zh[key](source), source).toMatch(/\p{Script=Han}/u);
  }
  for (const unit of units) {
    translated('unitTitle', unit.title);
    translated('unitDesc', unit.description);
    for (const lesson of unit.lessons) {
      translated('lessonTitle', lesson.title);
      translated('lessonReading', lesson.reading);
      for (const question of lesson.questions) {
        for (const text of [question.prompt, ...question.choices, question.explanation]) {
          translated('questionPrompt', text);
        }
      }
    }
  }
});

it('provides localized completion and language labels', () => {
  expect([i18n.en.completed, i18n.en.language]).toEqual(['Completed', 'Language']);
  expect([i18n.zh.completed, i18n.zh.language]).toEqual(['已完成', '语言']);
  expect(i18n.en.unitCompleted(1, 4)).toBe('1 of 4 completed');
  expect(i18n.zh.unitCompleted(1, 4)).toBe('已完成 1 / 4 节');
});
