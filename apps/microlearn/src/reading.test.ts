import { describe, it, expect } from 'vitest';
import { estimateReadingTime } from './reading';

describe('estimateReadingTime', () => {
  it('English: < 200 words', () => {
    expect(estimateReadingTime('Hello world', 'en')).toBe(1);
  });
  it('English: 200 words', () => {
    expect(estimateReadingTime('word '.repeat(200), 'en')).toBe(1);
  });
  it('English: 201 words', () => {
    expect(estimateReadingTime('word '.repeat(201), 'en')).toBe(2);
  });

  it('Chinese: < 300 chars', () => {
    expect(estimateReadingTime('你好世界', 'zh')).toBe(1);
  });
  it('Chinese: 300 chars', () => {
    expect(estimateReadingTime('字'.repeat(300), 'zh')).toBe(1);
  });
  it('Chinese: 301 chars', () => {
    expect(estimateReadingTime('字'.repeat(301), 'zh')).toBe(2);
  });
});
