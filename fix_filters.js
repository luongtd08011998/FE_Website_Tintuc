const fs = require('fs');

function removeSelects(filepath, placeholders) {
    let content = fs.readFileSync(filepath, 'utf8');
    for (const p of placeholders) {
        const regex = new RegExp(`<Select[\\s\\S]*?placeholder="${p}"[\\s\\S]*?/>`, 'g');
        content = content.replace(regex, '');
    }
    fs.writeFileSync(filepath, content);
}

removeSelects('app/dashboard/invoices/unpaid/page.tsx', ['TB thanh toán', 'Dạng hóa đơn']);
removeSelects('app/dashboard/invoices/paid/page.tsx', ['Trạng thái nhắc nợ', 'TB hóa đơn', 'Dạng hóa đơn']);
removeSelects('app/dashboard/invoices/adjusted/page.tsx', ['Trạng thái nhắc nợ', 'TB thanh toán', 'TB hóa đơn']);
removeSelects('app/dashboard/invoices/page.tsx', ['Trạng thái nhắc nợ', 'TB thanh toán', 'TB hóa đơn']);

console.log("Filters fixed.");
