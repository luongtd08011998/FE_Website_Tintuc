const fs = require('fs');

let content = fs.readFileSync('app/dashboard/invoices/page.tsx', 'utf8');

// Remove selectedRowKeys block
const startIdx = content.indexOf('{selectedRowKeys.length > 0 && (');
if (startIdx !== -1) {
    const endIdx = content.indexOf(')}', content.indexOf('{yearMonth && (', startIdx) - 20); 
    // We need to be careful with ending bracket.
    // Better to use regex or string replace.
}

content = content.replace(/\{selectedRowKeys\.length > 0 && \([\s\S]*?<\/>\n          \)\}/, '');
content = content.replace('rowSelection={rowSelection}', '');

fs.writeFileSync('app/dashboard/invoices/page.tsx', content);
console.log('Cleaned overview');
