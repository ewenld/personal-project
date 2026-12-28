import { describe, expect, it } from 'vitest';
import { betResult, betTarget } from './bet.ts';

describe('bet on a bedtime', () => {
  it('puts the time on the timeline of the night', () => {
    expect(betTarget('23:00')).toBe(1380);
    expect(betTarget('00:30')).toBe(1470);
    expect(betTarget('14:00')).toBeNull();
    expect(betTarget('')).toBeNull();
  });
  it('is won at the time of the bet or before, across midnight', () => {
    expect(betResult(1380, { bed: 1380 }, false)).toBe('won');
    expect(betResult(1380, { bed: 1300 }, false)).toBe('won');
    expect(betResult(1380, { bed: 1390 }, false)).toBe('lost');
    expect(betResult(1470, { bed: 1450 }, false)).toBe('won');
  });
  it('waits for the night, and is lost if it was never saved', () => {
    expect(betResult(1380, null, false)).toBe('waiting');
    expect(betResult(1380, null, true)).toBe('lost');
  });
});
