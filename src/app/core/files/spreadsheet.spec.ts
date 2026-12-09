import { safeCell, toCsv } from './spreadsheet';

describe('spreadsheet export', () => {
  it('quotes text with commas, quotes and line breaks', () => {
    expect(safeCell('a,b')).toBe('"a,b"');
    expect(safeCell('say "hi"')).toBe('"say ""hi"""');
    expect(safeCell('one\ntwo')).toBe('"one\ntwo"');
    expect(safeCell(null)).toBe('');
    expect(safeCell(12.5)).toBe('12.5');
  });

  it('turns text that would run as a formula into plain text', () => {
    expect(safeCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(safeCell('@cmd')).toBe("'@cmd");
    expect(safeCell(-5)).toBe('-5');
  });

  it('writes rows with a byte-order mark so Arabic opens correctly', () => {
    expect(toCsv([['مندوب', 1], ['b', null]])).toBe('﻿مندوب,1\r\nb,');
  });
});
