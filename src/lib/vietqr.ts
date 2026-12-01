// Đồng bộ 1:1 cấu hình mã QR VietQR (BIDV VA V3TTP + id, template J01ctIp) từ App Mobile CSKH (InvoiceDetailScreen.kt)
const VIETQR_BANK_ID = "970418";
const VIETQR_VA_PREFIX = "V3TTP";
const VIETQR_TEMPLATE = "J01ctIp";
const VIETQR_ACCOUNT_NAME = "CTY TNHH CAP NUOC TOC TIEN";

function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export interface VietQrInvoiceInput {
  monthInvoiceId: number;
  customerCode: string;
  yearMonth?: string | null;
  blankNo?: string | null;
  totalAmount?: number | null;
}

export function buildCskhVietQrAddInfo(input: VietQrInvoiceInput): string {
  const code = (input.customerCode || "").trim();
  const ym = (input.yearMonth || "").trim();
  const blank = (input.blankNo || "").trim();
  let info = "CN.TOCTIEN";
  if (code) info += ` ${code}`;
  if (ym) info += ` ${ym}`;
  if (blank) info += ` ${blank}`;
  return info;
}

export function buildCskhVietQrUrl(input: VietQrInvoiceInput): string {
  const addInfo = buildCskhVietQrAddInfo(input);
  const amount = Math.round(Number(input.totalAmount ?? 0));
  const accountNo = `${VIETQR_VA_PREFIX}${input.monthInvoiceId}`;
  return `https://img.vietqr.io/image/${VIETQR_BANK_ID}-${accountNo}-${VIETQR_TEMPLATE}.png?amount=${amount}&addInfo=${encodeRfc3986(addInfo)}&accountName=${encodeRfc3986(VIETQR_ACCOUNT_NAME)}`;
}

export async function renderQrUrlToPngBlob(qrUrl: string): Promise<Blob> {
  const resp = await fetch(qrUrl, { mode: "cors" });
  if (!resp.ok) {
    throw new Error("Không tải được dữ liệu mã QR từ VietQR");
  }
  const rawBlob = await resp.blob();
  if (
    rawBlob.type === "image/png" ||
    rawBlob.type === "image/jpeg" ||
    rawBlob.type === "image/webp"
  ) {
    return rawBlob;
  }

  const objUrl = URL.createObjectURL(rawBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không thể dựng hình ảnh mã QR"));
      el.src = objUrl;
    });
    const scale = 2;
    const width = (img.naturalWidth || 600) * scale;
    const height = (img.naturalHeight || 776) * scale;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas không khả dụng");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Xuất ảnh PNG thất bại"))),
        "image/png",
      );
    });
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}
