const fs = require('fs');
let content = fs.readFileSync('app/dashboard/invoices/page.tsx', 'utf8');

const startIdx = content.indexOf('    {\n      title: "Hành động",');
if (startIdx !== -1) {
    const endIdx = content.indexOf('  ];\n\n  return (', startIdx);
    if (endIdx !== -1) {
        content = content.substring(0, startIdx) + content.substring(endIdx);
        fs.writeFileSync('app/dashboard/invoices/page.tsx', content);
        console.log("Removed Hành động column");
    }
}
