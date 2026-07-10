const fs = require('fs');

// Function to replace content
function updatePage(filepath, type) {
    let content = fs.readFileSync(filepath, 'utf8');
    
    if (type === 'unpaid') {
        content = content.replace('const [paymentStatus, setPaymentStatus] = useState<number | null>(null);', 'const paymentStatus = 1;');
        content = content.replace(/<Select[\s\S]*?placeholder="Trạng thái thanh toán"[\s\S]*?options={STATUS_OPTIONS}[\s\S]*?\/>/, '');
        content = content.replace('Quản lý hóa đơn', 'Theo dõi thu cước');
        content = content.replace(/<Select[\s\S]*?placeholder="Trạng thái hóa đơn"[\s\S]*?options={\[[\s\S]*?\]}[\s\S]*?\/>/, '');
        content = content.replace(/<Select[\s\S]*?placeholder="Gửi TB thanh toán"[\s\S]*?options={\[[\s\S]*?\]}[\s\S]*?\/>/, '');
    } else if (type === 'paid') {
        content = content.replace('const [paymentStatus, setPaymentStatus] = useState<number | null>(null);', 'const paymentStatus = 2;');
        content = content.replace(/<Select[\s\S]*?placeholder="Trạng thái thanh toán"[\s\S]*?options={STATUS_OPTIONS}[\s\S]*?\/>/, '');
        content = content.replace('Quản lý hóa đơn', 'Lịch sử thanh toán');
        content = content.replace(/<Select[\s\S]*?placeholder="Trạng thái nhắc nợ"[\s\S]*?options={\[[\s\S]*?\]}[\s\S]*?\/>/, '');
        content = content.replace(/<Select[\s\S]*?placeholder="Trạng thái hóa đơn"[\s\S]*?options={\[[\s\S]*?\]}[\s\S]*?\/>/, '');
        // hide UI buttons for remind
        content = content.replace(/<Button\s+variant="contained"\s+color="warning"[\s\S]*?Gửi nhắc nợ hàng loạt[\s\S]*?<\/Button>/, '');
        content = content.replace(/<Button\s+variant="contained"\s+color="error"[\s\S]*?Nhắc nợ quá hạn hàng loạt[\s\S]*?<\/Button>/, '');
    } else if (type === 'adjusted') {
        content = content.replace('Quản lý hóa đơn', 'Hóa đơn biến động (Thay thế/Điều chỉnh/Xóa bỏ)');
        content = content.replace(/<Select[\s\S]*?placeholder="Trạng thái nhắc nợ"[\s\S]*?options={\[[\s\S]*?\]}[\s\S]*?\/>/, '');
        content = content.replace(/<Select[\s\S]*?placeholder="Gửi TB thanh toán"[\s\S]*?options={\[[\s\S]*?\]}[\s\S]*?\/>/, '');
        content = content.replace(/<Select[\s\S]*?placeholder="Gửi TB hóa đơn"[\s\S]*?options={\[[\s\S]*?\]}[\s\S]*?\/>/, '');
        // Default invStatus filter
        content = content.replace('const [invStatus, setInvStatus] = useState<number | null>(null);', 'const [invStatus, setInvStatus] = useState<number | null>(7);');
        // hide UI buttons
        content = content.replace(/<Button\s+variant="contained"\s+color="warning"[\s\S]*?Gửi nhắc nợ hàng loạt[\s\S]*?<\/Button>/, '');
        content = content.replace(/<Button\s+variant="contained"\s+color="error"[\s\S]*?Nhắc nợ quá hạn hàng loạt[\s\S]*?<\/Button>/, '');
        content = content.replace(/<Button\s+variant="contained"\s+color="info"[\s\S]*?Gửi TB thanh toán hàng loạt[\s\S]*?<\/Button>/, '');
    } else if (type === 'all') {
        content = content.replace('Quản lý hóa đơn', 'Tổng quan Hóa đơn');
        content = content.replace(/<Button\s+variant="contained"\s+color="warning"[\s\S]*?Gửi nhắc nợ hàng loạt[\s\S]*?<\/Button>/, '');
        content = content.replace(/<Button\s+variant="contained"\s+color="error"[\s\S]*?Nhắc nợ quá hạn hàng loạt[\s\S]*?<\/Button>/, '');
        content = content.replace(/<Button\s+variant="contained"\s+color="info"[\s\S]*?Gửi TB thanh toán hàng loạt[\s\S]*?<\/Button>/, '');
        content = content.replace(/<Select[\s\S]*?placeholder="Trạng thái nhắc nợ"[\s\S]*?options={\[[\s\S]*?\]}[\s\S]*?\/>/, '');
        content = content.replace(/<Select[\s\S]*?placeholder="Gửi TB thanh toán"[\s\S]*?options={\[[\s\S]*?\]}[\s\S]*?\/>/, '');
        content = content.replace(/<Select[\s\S]*?placeholder="Gửi TB hóa đơn"[\s\S]*?options={\[[\s\S]*?\]}[\s\S]*?\/>/, '');
    }

    fs.writeFileSync(filepath, content);
}

updatePage('app/dashboard/invoices/unpaid/page.tsx', 'unpaid');
updatePage('app/dashboard/invoices/paid/page.tsx', 'paid');
updatePage('app/dashboard/invoices/adjusted/page.tsx', 'adjusted');
updatePage('app/dashboard/invoices/page.tsx', 'all');

console.log("Pages modified.");
