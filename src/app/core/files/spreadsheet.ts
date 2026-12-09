export type Cell = string | number | null;

/** A cell that starts with = + - or @ would be read as a formula by Excel, so it is made plain text. Numbers are left alone. */
export function safeCell(v: Cell): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return String(v);
  const text = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Rows as CSV text. Excel opens it directly; the byte-order mark keeps Arabic text readable. */
export function toCsv(rows: Cell[][]): string {
  return '﻿' + rows.map((r) => r.map(safeCell).join(',')).join('\r\n');
}

/** Saves the rows as a file the user can open in Excel. */
export function downloadSheet(filename: string, rows: Cell[][]): void {
  const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
