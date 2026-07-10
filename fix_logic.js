const fs = require('fs');

function updatePage(filepath, type) {
    let content = fs.readFileSync(filepath, 'utf8');
    
    if (type === 'unpaid') {
        content = content.replace('const [paymentStatus, setPaymentStatus] = useState<number | null>(null);', 'const paymentStatus = 1;');
        // hide UI buttons
    } else if (type === 'paid') {
        content = content.replace('const [paymentStatus, setPaymentStatus] = useState<number | null>(null);', 'const paymentStatus = 2;');
        // hide UI buttons for remind
        content = content.replace(/<Button\s+variant="contained"\s+color="warning"[\s\S]*?Gửi nhắc nợ hàng loạt[\s\S]*?<\/Button>/, '');
        content = content.replace(/<Button\s+variant="contained"\s+color="error"[\s\S]*?Nhắc nợ quá hạn hàng loạt[\s\S]*?<\/Button>/, '');
        // The logic block I deleted earlier manually
        const regex = /\{paymentStatus === 1 && yearMonth && remindStatus !== 2 && remindStatus !== 3 && \([\s\S]*?<\/>\n          \)\}/;
        content = content.replace(regex, '');
    } else if (type === 'adjusted') {
        // Default invStatus filter
        content = content.replace('const [invStatus, setInvStatus] = useState<number | null>(null);', 'const [invStatus, setInvStatus] = useState<number | null>(7);');
        // hide UI buttons
        content = content.replace(/<Button\s+variant="contained"\s+color="warning"[\s\S]*?Gửi nhắc nợ hàng loạt[\s\S]*?<\/Button>/, '');
        content = content.replace(/<Button\s+variant="contained"\s+color="error"[\s\S]*?Nhắc nợ quá hạn hàng loạt[\s\S]*?<\/Button>/, '');
        content = content.replace(/<Button\s+variant="contained"\s+color="info"[\s\S]*?Gửi TB thanh toán hàng loạt[\s\S]*?<\/Button>/, '');
    } else if (type === 'all') {
        content = content.replace(/<Button\s+variant="contained"\s+color="warning"[\s\S]*?Gửi nhắc nợ hàng loạt[\s\S]*?<\/Button>/, '');
        content = content.replace(/<Button\s+variant="contained"\s+color="error"[\s\S]*?Nhắc nợ quá hạn hàng loạt[\s\S]*?<\/Button>/, '');
        content = content.replace(/<Button\s+variant="contained"\s+color="info"[\s\S]*?Gửi TB thanh toán hàng loạt[\s\S]*?<\/Button>/, '');
    }

    fs.writeFileSync(filepath, content);
}

updatePage('app/dashboard/invoices/unpaid/page.tsx', 'unpaid');
updatePage('app/dashboard/invoices/paid/page.tsx', 'paid');
updatePage('app/dashboard/invoices/adjusted/page.tsx', 'adjusted');
updatePage('app/dashboard/invoices/page.tsx', 'all');

console.log("Logic fixed.");
