const fs = require('fs');

function fixSWR(filepath) {
    let content = fs.readFileSync(filepath, 'utf8');

    // the regex will match the SWR key array for invoices
    // "invoices", pagination.page, pagination.size, yearMonth, paymentStatus, remindStatus, debounced.keyword, roadId, invoiceNotifyStatus
    // we should replace it with the complete list
    
    // In some files, some variables might not exist.
    // Let's use string replace on the common prefixes.
    
    const targetString = 'yearMonth ? ["invoices", pagination.page, pagination.size, yearMonth, paymentStatus, remindStatus, debounced.keyword, roadId, invoiceNotifyStatus] : null,';
    const replacementString = 'yearMonth ? ["invoices", pagination.page, pagination.size, yearMonth, paymentStatus, remindStatus, debounced.keyword, roadId, invoiceNotifyStatus, paymentNotifyStatus, invStatus] : null,';

    if (content.includes(targetString)) {
        content = content.replace(targetString, replacementString);
        fs.writeFileSync(filepath, content);
        console.log('Fixed SWR key in', filepath);
    }
}

const files = [
    'app/dashboard/invoices/page.tsx',
    'app/dashboard/invoices/unpaid/page.tsx',
    'app/dashboard/invoices/paid/page.tsx',
    'app/dashboard/invoices/adjusted/page.tsx'
];

files.forEach(fixSWR);
