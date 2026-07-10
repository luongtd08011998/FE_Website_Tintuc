const fs = require('fs');

function replaceTitle(filepath, newTitle) {
    let content = fs.readFileSync(filepath, 'utf8');
    content = content.replace('Quản lý Hóa đơn', newTitle);
    fs.writeFileSync(filepath, content);
}

replaceTitle('app/dashboard/invoices/page.tsx', 'Tổng quan Hóa đơn');
replaceTitle('app/dashboard/invoices/unpaid/page.tsx', 'Theo dõi thu cước');
replaceTitle('app/dashboard/invoices/paid/page.tsx', 'Lịch sử thanh toán');
replaceTitle('app/dashboard/invoices/adjusted/page.tsx', 'Hóa đơn biến động');
console.log("Titles fixed.");
