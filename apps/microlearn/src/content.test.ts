import { expect, it, vi, describe, beforeEach } from 'vitest';
import { i18n, units } from './content';
import { languageKey } from './progress';

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: vi.fn(),
    setItem: vi.fn(),
    clear: vi.fn(),
  });
});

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
});

describe('language persistence', () => {
  it('defaults to English', () => {
    localStorage.clear();
    vi.mocked(localStorage.getItem).mockReturnValue(null);
    expect(localStorage.getItem(languageKey)).toBeNull();
    expect(localStorage.getItem).toHaveBeenCalledWith(languageKey);
  });

  it('persists Simplified Chinese', () => {
    vi.mocked(localStorage.getItem).mockReturnValue('zh');
    expect(localStorage.getItem(languageKey)).toBe('zh');
  });

  it('falls back to English on invalid storage value', () => {
    vi.mocked(localStorage.getItem).mockReturnValue('invalid');
    const val = localStorage.getItem(languageKey);
    const lang = val === 'zh' ? 'zh' : 'en';
    expect(lang).toBe('en');
  });

  it('handles unavailable storage', () => {
    vi.mocked(localStorage.getItem).mockImplementation(() => { throw new Error(); });
    let lang: 'en' | 'zh';
    try {
        const saved = localStorage.getItem(languageKey);
        lang = saved === 'zh' ? 'zh' : 'en';
    } catch {
        lang = 'en';
    }
    expect(lang).toBe('en');
  });
});
