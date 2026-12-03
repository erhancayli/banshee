import { describe, it, expect } from 'vitest';
import { bearingSeverity } from '../../src/dsp/bearing-severity';

describe('bearingSeverity', () => {
  it('without baseline: alarm at score >= threshold + 5 dB, else watch', () => {
    expect(bearingSeverity(10.9, 6, undefined)).toBe('watch');
    expect(bearingSeverity(11, 6, undefined)).toBe('alarm');
    expect(bearingSeverity(30, 6, undefined)).toBe('alarm');
  });

  it('with baseline: growth >= 10 dB raises to alarm', () => {
    expect(bearingSeverity(8, 6, 0)).toBe('watch'); // growth 8, confidence 0.2
    expect(bearingSeverity(10, 6, 0)).toBe('alarm'); // growth 10
  });

  it('with baseline: a small growth never lowers the confidence-based result', () => {
    expect(bearingSeverity(20, 6, 19)).toBe('alarm');
    expect(bearingSeverity(8, 6, 7.5)).toBe('watch');
  });

  it('honours custom watch/alarm levels', () => {
    expect(bearingSeverity(8, 6, 5, 6, 3)).toBe('alarm'); // growth 3 >= alarmDb 3
  });
});
