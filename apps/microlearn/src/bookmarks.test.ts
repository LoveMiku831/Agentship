import { expect, it } from 'vitest';
import { parseBookmarks, toggleBookmark } from './bookmarks';

it('parses valid bookmarks', () => {
  const validIds = new Set(['a', 'b', 'c']);
  expect(parseBookmarks(JSON.stringify(['a', 'b']), validIds)).toEqual(['a', 'b']);
});

it('filters stale bookmarks', () => {
  const validIds = new Set(['a', 'b']);
  expect(parseBookmarks(JSON.stringify(['a', 'c']), validIds)).toEqual(['a']);
});

it('handles invalid storage', () => {
  const validIds = new Set(['a', 'b']);
  expect(parseBookmarks('invalid', validIds)).toEqual([]);
});

it('toggles bookmarks', () => {
  expect(toggleBookmark(['a'], 'b')).toEqual(['a', 'b']);
  expect(toggleBookmark(['a', 'b'], 'a')).toEqual(['b']);
});
