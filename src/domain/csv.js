/** RFC 4180 quoting, embedded newlines, CRLF, and a leading UTF-8 BOM. */
export function parseCSV(input) {
    const text = String(input).replace(/^\uFEFF/, '');
    const rows = [];
    let row = [], field = '', quoted = false, closedQuote = false;
    const finishRow = () => {
        row.push(field);
        if (row.some(value => value.trim() !== '')) rows.push(row);
        row = []; field = ''; closedQuote = false;
    };
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (quoted) {
            if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
            else if (char === '"') { quoted = false; closedQuote = true; }
            else field += char;
        } else if (char === ',') {
            row.push(field); field = ''; closedQuote = false;
        } else if (char === '\n' || char === '\r') {
            if (char === '\r' && text[i + 1] === '\n') i++;
            finishRow();
        } else if (char === '"' && field === '' && !closedQuote) quoted = true;
        else {
            if (closedQuote || char === '"') throw new Error('CSVの引用符が正しくありません');
            field += char;
        }
    }
    if (quoted) throw new Error('CSVの引用符が閉じられていません');
    if (field !== '' || row.length || closedQuote) finishRow();
    return rows;
}

export function generateCSV(rows) {
    return rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n');
}
