const fs = require('fs');

function fixStates(filepath) {
    let content = fs.readFileSync(filepath, 'utf8');
    
    if (!content.includes('paymentNotifyStatus')) {
        content = content.replace(
            'const [invoiceNotifyStatus, setInvoiceNotifyStatus] = useState<number | null>(null);',
            'const [invoiceNotifyStatus, setInvoiceNotifyStatus] = useState<number | null>(null);\n  const [paymentNotifyStatus, setPaymentNotifyStatus] = useState<number | null>(null);\n  const [invStatus, setInvStatus] = useState<number | null>(null);'
        );
        
        content = content.replace(
            'if (invoiceNotifyStatus !== null) params.invoiceNotifyStatus = invoiceNotifyStatus;',
            'if (invoiceNotifyStatus !== null) params.invoiceNotifyStatus = invoiceNotifyStatus;\n    if (paymentNotifyStatus !== null) params.paymentNotifyStatus = paymentNotifyStatus;\n    if (invStatus !== null) params.invStatus = invStatus;'
        );
        
        content = content.replace(
            'if (invoiceNotifyStatus !== null) params.invoiceNotifyStatus = invoiceNotifyStatus;',
            'if (invoiceNotifyStatus !== null) params.invoiceNotifyStatus = invoiceNotifyStatus;\n      if (paymentNotifyStatus !== null) params.paymentNotifyStatus = paymentNotifyStatus;\n      if (invStatus !== null) params.invStatus = invStatus;'
        );
        
        // Fix dependencies
        content = content.replace(
            /\[pagination\.page, yearMonth, paymentStatus, remindStatus, debounced\.customerName, debounced\.digiCode, roadId, invoiceNotifyStatus\]/g,
            '[pagination.page, yearMonth, paymentStatus, remindStatus, debounced.customerName, debounced.digiCode, roadId, invoiceNotifyStatus, paymentNotifyStatus, invStatus]'
        );
        
        content = content.replace(
            /\[pagination\.page, pagination\.size, yearMonth, paymentStatus, remindStatus, debounced\.customerName, debounced\.digiCode, roadId, invoiceNotifyStatus\]/g,
            '[pagination.page, pagination.size, yearMonth, paymentStatus, remindStatus, debounced.customerName, debounced.digiCode, roadId, invoiceNotifyStatus, paymentNotifyStatus, invStatus]'
        );
        
        // Fix columns action (isDeadInvoice)
        content = content.replace(
            'const hasReplacement = record.hasReplacement;\n        const unpaid = record.paymentStatus === 1 && !hasReplacement;\n        const paid = record.paymentStatus === 2;',
            'const isDeadInvoice = record.invStatus === 6 || record.invStatus === 7 || record.invStatus === 8;\n        const unpaid = record.paymentStatus === 1 && !isDeadInvoice;\n        const paid = record.paymentStatus === 2 && !isDeadInvoice;'
        );
        content = content.replace(
            'const hasReplacement = record.hasReplacement;\n        const unpaid = record.paymentStatus === 1 && !hasReplacement;\n        const paid = record.paymentStatus === 2 && !hasReplacement;',
            'const isDeadInvoice = record.invStatus === 6 || record.invStatus === 7 || record.invStatus === 8;\n        const unpaid = record.paymentStatus === 1 && !isDeadInvoice;\n        const paid = record.paymentStatus === 2 && !isDeadInvoice;'
        );
        
        content = content.replace(
            '} else if (hasReplacement) {\n           actions = <Tag color="default">Hóa đơn thay thế</Tag>;\n        }',
            '} else if (isDeadInvoice) {\n           actions = <Tag color="default">{record.invStatusLabel || "Hóa đơn bị thay thế"}</Tag>;\n        }'
        );
        content = content.replace(
            '} else if (paid && !hasReplacement) {',
            '} else if (paid) {'
        );
        
        // Fix table column TB thanh toan -> removed, but actually page.tsx has it? Let's just fix it if needed.
    }
    
    fs.writeFileSync(filepath, content);
}

fixStates('app/dashboard/invoices/page.tsx');
fixStates('app/dashboard/invoices/unpaid/page.tsx');
fixStates('app/dashboard/invoices/paid/page.tsx');
fixStates('app/dashboard/invoices/adjusted/page.tsx');

console.log("States fixed.");
