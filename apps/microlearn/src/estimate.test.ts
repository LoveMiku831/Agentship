import { describe, expect, it } from 'vitest';
import { estimateReadingTime } from './content';

describe('estimateReadingTime', () => {
  it('estimates English reading time correctly', () => {
    const text = 'word '.repeat(200);
    expect(estimateReadingTime(text, 'en')).toBe(1);
    const text2 = 'word '.repeat(201);
    expect(estimateReadingTime(text2, 'en')).toBe(2);
  });

  it('estimates Chinese reading time correctly', () => {
    const text = '字'.repeat(300);
    expect(estimateReadingTime(text, 'zh')).toBe(1);
    const text2 = '字'.repeat(301);
    expect(estimateReadingTime(text2, 'zh')).toBe(2);
  });
});
