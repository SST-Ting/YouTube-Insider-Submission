export function toCsv(rows: Record<string, unknown>[], headings: string[]) {
  const encode = (value: unknown) => {
    let text = String(value ?? '');
    if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  return '\uFEFF' + [headings, ...rows.map((row) => headings.map((key) => row[key]))].map((row) => row.map(encode).join(',')).join('\r\n');
}
export function exportCsv(rows: Record<string, unknown>[], headings: string[], filename = 'demo-records.csv') {
  const url = URL.createObjectURL(new Blob([toCsv(rows, headings)], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
