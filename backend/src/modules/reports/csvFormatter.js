const FORMULA_PREFIX_RE = /^[=+@\t\r]/;

/**
 * Formats a single cell per RFC 4180 while mitigating spreadsheet formula injection.
 * Negative monetary numbers (e.g. "-125.50") are preserved when numeric=true.
 */
export function escapeCsvCell(value, { numeric = false } = {}) {
  if (value === null || value === undefined) {
    return '';
  }

  let text = value instanceof Date ? value.toISOString() : String(value);
  if (!numeric && (FORMULA_PREFIX_RE.test(text) || (text.startsWith('-') && !/^-\d+(\.\d+)?$/.test(text)))) {
    text = `'${text}`;
  } else if (numeric && FORMULA_PREFIX_RE.test(text)) {
    text = `'${text}`;
  }

  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function buildCsvDocument(columns, rows) {
  const headerLine = columns.map((col) => escapeCsvCell(col.label)).join(',');
  const dataLines = rows.map((row) =>
    columns
      .map((col) =>
        escapeCsvCell(typeof col.getValue === 'function' ? col.getValue(row) : row[col.key], {
          numeric: Boolean(col.numeric),
        })
      )
      .join(',')
  );

  return [headerLine, ...dataLines].join('\r\n');
}
