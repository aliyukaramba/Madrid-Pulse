import { describe, expect, it } from 'vitest';
import { advanceCursor, compareTweetIds, selectNewPosts } from '../src/monitor/cursor';

describe('compareTweetIds', () => {
  it('orders by numeric value even when strings would sort wrongly', () => {
    expect(compareTweetIds('999', '1000')).toBeLessThan(0); // lexicographic order would say the opposite
    expect(compareTweetIds('1000', '999')).toBeGreaterThan(0);
    expect(compareTweetIds('42', '42')).toBe(0);
  });

  it('handles 19-digit snowflake IDs beyond Number precision', () => {
    expect(compareTweetIds('1900000000000000001', '1900000000000000000')).toBeGreaterThan(0);
  });

  it('rejects non-numeric IDs', () => {
    expect(() => compareTweetIds('abc', '1')).toThrow();
    expect(() => compareTweetIds('1', '')).toThrow();
  });
});

describe('advanceCursor', () => {
  it('moves forward to the largest ID seen', () => {
    expect(advanceCursor('100', ['120', '110'])).toBe('120');
  });

  it('never moves backward', () => {
    expect(advanceCursor('500', ['120'])).toBe('500');
  });

  it('sets the first cursor from an empty state', () => {
    expect(advanceCursor(null, ['9', '10'])).toBe('10');
    expect(advanceCursor(null, [])).toBeNull();
  });
});

describe('selectNewPosts', () => {
  const posts = [{ id: '30' }, { id: '10' }, { id: '20' }];

  it('returns everything when there is no cursor, oldest first', () => {
    expect(selectNewPosts(posts, null).map((p) => p.id)).toEqual(['10', '20', '30']);
  });

  it('drops posts at or before the cursor', () => {
    expect(selectNewPosts(posts, '20').map((p) => p.id)).toEqual(['30']);
  });
});
