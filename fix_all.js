const fs = require('fs');

const datePickerBlock = `          <DatePicker
            picker="month"
            placeholder="Chọn kỳ (Tháng/Năm)"
            format="MM/YYYY"
            onChange={handleMonthChange}
            allowClear
            style={{ width: 180 }}
          />`;

const pStatusBlock = `
          <Select
            placeholder="Trạng thái thanh toán"
            allowClear
            style={{ width: 180 }}
            value={paymentStatus ?? ""}
            onChange={(val) => {
              setPaymentStatus(val !== "" && val !== null && val !== undefined ? Number(val) : null);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
            options={STATUS_OPTIONS}
          />`;

const rStatusBlock = `
          <Select
            placeholder="Trạng thái nhắc nợ"
            allowClear
            style={{ width: 180 }}
            value={remindStatus ?? ""}
            onChange={(val) => {
              setRemindStatus(val !== "" && val !== null && val !== undefined ? Number(val) : null);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
            options={[
              { label: "Tất cả nhắc nợ", value: "" },
              { label: "Đã nhắc nợ", value: 1 },
              { label: "Chưa nhắc nợ", value: 0 },
              { label: "Nhắc nợ quá hạn", value: 2 },
              { label: "Cúp nước", value: 3 },
            ]}
          />`;

const roadBlock = `
          <Select
            placeholder="Tuyến đường"
            allowClear
            showSearch
            optionFilterProp="label"
            style={{ width: 240 }}
            popupMatchSelectWidth={false}
            value={roadId ?? undefined}
            onChange={(val) => {
              setRoadId(val !== undefined && val !== null ? Number(val) : null);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
            options={roads.map((r) => ({
              label: \`\${String(r.type).padStart(3, "0")} - \${r.name}\`,
              value: r.id,
            }))}
          />`;

const invNotifyBlock = `
          <Select
            placeholder="TB hóa đơn"
            allowClear
            style={{ width: 160 }}
            value={invoiceNotifyStatus ?? ""}
            onChange={(val) => {
              setInvoiceNotifyStatus(val !== "" && val !== null && val !== undefined ? Number(val) : null);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
            options={[
              { label: "Tất cả TB hóa đơn", value: "" },
              { label: "Chưa gửi TB hóa đơn", value: 0 },
              { label: "Đã gửi TB hóa đơn", value: 1 },
            ]}
          />`;

const payNotifyBlock = `
          <Select
            placeholder="TB thanh toán"
            allowClear
            style={{ width: 170 }}
            value={paymentNotifyStatus ?? ""}
            onChange={(val) => {
              setPaymentNotifyStatus(val !== "" && val !== null && val !== undefined ? Number(val) : null);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
            options={[
              { label: "Tất cả TB thanh toán", value: "" },
              { label: "Chưa gửi TB thanh toán", value: 0 },
              { label: "Đã gửi TB thanh toán", value: 1 },
            ]}
          />`;

const invStatusBlock = `
          <Select
            placeholder="Dạng hóa đơn"
            allowClear
            style={{ width: 220 }}
            value={invStatus ?? ""}
            onChange={(val) => {
              setInvStatus(val !== "" && val !== null && val !== undefined ? Number(val) : null);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
            options={[
              { label: "Tất cả dạng HĐ", value: "" },
              { label: "Hóa đơn gốc", value: 1 },
              { label: "Hóa đơn thay thế", value: 2 },
              { label: "Hóa đơn điều chỉnh tăng", value: 3 },
              { label: "Hóa đơn điều chỉnh giảm", value: 4 },
              { label: "Hóa đơn điều chỉnh thông vị trí", value: 5 },
              { label: "Hóa đơn xóa bỏ", value: 6 },
              { label: "Hóa đơn bị thay thế", value: 7 },
              { label: "Hóa đơn bị điều chỉnh", value: 8 },
            ]}
          />`;

function replaceFilters(filepath, filtersToKeep) {
    let content = fs.readFileSync(filepath, 'utf8');
    
    // Find where DatePicker starts
    const datePickerIdx = content.indexOf('<DatePicker\n            picker="month"');
    if (datePickerIdx === -1) { console.log('Cannot find date picker in ' + filepath); return; }
    
    // Find where Box ends
    const endBoxIdx = content.indexOf('</Box>', datePickerIdx);
    if (endBoxIdx === -1) { console.log('Cannot find end box in ' + filepath); return; }
    
    let replacement = datePickerBlock;
    for (let f of filtersToKeep) {
        if (f === 'pStatus') replacement += pStatusBlock;
        if (f === 'rStatus') replacement += rStatusBlock;
        if (f === 'road') replacement += roadBlock;
        if (f === 'invNotify') replacement += invNotifyBlock;
        if (f === 'payNotify') replacement += payNotifyBlock;
        if (f === 'invStatus') replacement += invStatusBlock;
    }
    replacement += '\n        ';
    
    content = content.substring(0, datePickerIdx) + replacement + content.substring(endBoxIdx);
    fs.writeFileSync(filepath, content);
}

// Ensure the files are clean copies from page.tsx so they have the original tags
fs.copyFileSync('app/dashboard/invoices/page.tsx', 'app/dashboard/invoices/unpaid/page.tsx');
fs.copyFileSync('app/dashboard/invoices/page.tsx', 'app/dashboard/invoices/paid/page.tsx');
fs.copyFileSync('app/dashboard/invoices/page.tsx', 'app/dashboard/invoices/adjusted/page.tsx');

replaceFilters('app/dashboard/invoices/page.tsx', ['pStatus', 'road']);
replaceFilters('app/dashboard/invoices/unpaid/page.tsx', ['rStatus', 'road', 'invNotify']);
replaceFilters('app/dashboard/invoices/paid/page.tsx', ['road', 'payNotify']);
replaceFilters('app/dashboard/invoices/adjusted/page.tsx', ['road', 'invStatus']);

console.log("Filters rebuilt!");
