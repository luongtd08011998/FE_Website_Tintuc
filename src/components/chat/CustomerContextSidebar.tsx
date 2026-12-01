"use client";

import { useState } from "react";
import { Tag, Button, Spin, Empty, Modal, App, Tooltip } from "antd";
import useSWR from "swr";
import PersonIcon from "@mui/icons-material/Person";
import PhoneIcon from "@mui/icons-material/Phone";
import PlaceIcon from "@mui/icons-material/Place";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import SendIcon from "@mui/icons-material/Send";
import QrCode2Icon from "@mui/icons-material/QrCode2";
import DownloadIcon from "@mui/icons-material/Download";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import WaterDropIcon from "@mui/icons-material/WaterDrop";
import { invoiceService } from "@/services/invoice";
import { adminChatService } from "@/services/chat";
import { tryRegisterAdminWebPush } from "@/hooks/useFirebaseChatAuth";
import {
  buildCskhVietQrUrl as buildSharedVietQrUrl,
  renderQrUrlToPngBlob,
} from "@/lib/vietqr";
import type { AdminInvoice, ChatConversation } from "@/types";

interface CustomerContextSidebarProps {
  conversation: ChatConversation | null;
  onStageInvoiceCard: (invoice: AdminInvoice) => void;
}

function buildCskhVietQrUrl(
  inv: AdminInvoice,
  fallbackDigiCode: string,
): string {
  return buildSharedVietQrUrl({
    monthInvoiceId: inv.id,
    customerCode: inv.digiCode || fallbackDigiCode,
    yearMonth: inv.yearMonth,
    blankNo: inv.blankNo || inv.invoiceNo,
    totalAmount: inv.totalAmount,
  });
}

const formatVnd = (val?: number | null) =>
  `${Math.round(Number(val ?? 0)).toLocaleString("vi-VN")} đ`;

const formatYm = (ym?: string | null) => {
  if (!ym || ym.length !== 6) return ym ?? "";
  return `${ym.slice(4, 6)}/${ym.slice(0, 4)}`;
};

export default function CustomerContextSidebar({
  conversation,
  onStageInvoiceCard,
}: CustomerContextSidebarProps) {
  const { message } = App.useApp();
  const [pushRegistering, setPushRegistering] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [sendingQrToChat, setSendingQrToChat] = useState(false);
  const [savingQrImage, setSavingQrImage] = useState(false);
  const [activeQrInvoice, setActiveQrInvoice] = useState<AdminInvoice | null>(
    null,
  );

  const customerCode = conversation?.customer_code ?? "";

  const { data: invoiceRes, isLoading: invoicesLoading } = useSWR(
    customerCode ? ["chat-customer-invoices", customerCode] : null,
    () =>
      invoiceService.getAll({
        digiCode: customerCode,
        page: 1,
        size: 12,
      }),
  );

  const invoices: AdminInvoice[] = invoiceRes?.data?.data?.result ?? [];
  const info = conversation?.customer_info;
  const effectiveCustomerId =
    conversation?.customer_id ?? invoices[0]?.customerId ?? null;

  const activeQrUrl = activeQrInvoice
    ? buildCskhVietQrUrl(activeQrInvoice, customerCode)
    : "";

  const handleEnableWebPush = async () => {
    setPushRegistering(true);
    try {
      const ok = await tryRegisterAdminWebPush();
      if (ok) {
        message.success(
          "Đã bật thông báo đẩy trình duyệt cho tin nhắn CSKH mới.",
        );
      } else {
        message.info(
          "Chưa cấu hình VAPID key hoặc trình duyệt đang chặn quyền thông báo (hệ thống vẫn phát chuông báo trực tiếp trên trang).",
        );
      }
    } finally {
      setPushRegistering(false);
    }
  };

  const handlePreviewQr = (inv: AdminInvoice) => {
    setActiveQrInvoice(inv);
    setQrModalOpen(true);
  };

  const handleDownloadQr = async () => {
    if (!activeQrUrl || !activeQrInvoice) return;
    setSavingQrImage(true);
    try {
      const blob = await renderQrUrlToPngBlob(activeQrUrl);
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = `VietQR_${customerCode}_${activeQrInvoice.yearMonth || activeQrInvoice.id}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      message.success("Đã lưu ảnh mã QR về máy.");
    } catch {
      window.open(activeQrUrl, "_blank", "noopener,noreferrer");
    } finally {
      setSavingQrImage(false);
    }
  };

  const handleSendQrToChat = async () => {
    if (!customerCode || !activeQrInvoice || !activeQrUrl) return;
    setSendingQrToChat(true);
    try {
      const periodText = formatYm(activeQrInvoice.yearMonth);
      const amountText = formatVnd(activeQrInvoice.totalAmount);

      const blob = await renderQrUrlToPngBlob(activeQrUrl);
      const qrFile = new File(
        [blob],
        `vietqr_${customerCode}_${activeQrInvoice.yearMonth || activeQrInvoice.id}.png`,
        { type: blob.type || "image/png" },
      );

      const upRes = await adminChatService.uploadAttachments(customerCode, [
        qrFile,
      ]);
      const attachments = upRes.data?.data ?? [];
      if (attachments.length === 0) {
        throw new Error("Tải ảnh QR lên máy chủ thất bại");
      }

      await adminChatService.sendMessage(customerCode, {
        client_message_id: crypto.randomUUID(),
        message_type: "IMAGE",
        content: `Mã QR thanh toán hóa đơn kỳ ${periodText} (${amountText})`,
        attachments,
      });

      message.success("Đã gửi mã QR thanh toán vào khung chat cho khách hàng.");
      setQrModalOpen(false);
    } catch {
      message.error("Không thể gửi ảnh mã QR vào khung chat.");
    } finally {
      setSendingQrToChat(false);
    }
  };

  if (!conversation) {
    return (
      <div className="flex h-full w-80 shrink-0 flex-col items-center justify-center border-l border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
        Chọn một luồng hội thoại để tra cứu hồ sơ đồng hồ nước & lịch sử kỳ cước.
      </div>
    );
  }

  return (
    <aside className="flex h-full w-84 shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white">
      {/* Hồ sơ khách hàng cấp nước */}
      <div className="border-b border-slate-200 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-700">
              <WaterDropIcon sx={{ fontSize: 22 }} />
            </div>
            <div>
              <div className="font-bold text-slate-900 text-sm leading-snug">
                {info?.name || `Khách hàng ${customerCode}`}
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1">
                <Tag color="blue" className="!m-0 font-mono text-xs">
                  Mã KH: {customerCode}
                </Tag>
                {info?.is_water_cut === 1 ? (
                  <Tag color="error" className="!m-0 text-xs">
                    Đang cắt nước
                  </Tag>
                ) : (
                  <Tag color="success" className="!m-0 text-xs">
                    Đang cấp nước
                  </Tag>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3.5 space-y-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
          <div className="flex items-center gap-2">
            <PersonIcon sx={{ fontSize: 16, color: "#64748b" }} />
            <span className="text-slate-500">ID hệ thống:</span>
            <span className="font-mono font-semibold">
              {effectiveCustomerId ?? "—"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <PhoneIcon sx={{ fontSize: 16, color: "#64748b" }} />
            <span className="text-slate-500">Điện thoại:</span>
            {info?.phone ? (
              <a
                href={`tel:${info.phone}`}
                className="font-semibold text-sky-700 hover:underline"
              >
                {info.phone}
              </a>
            ) : (
              <span>Chưa cập nhật</span>
            )}
          </div>
          <div className="flex items-start gap-2">
            <PlaceIcon sx={{ fontSize: 16, color: "#64748b", mt: "1px" }} />
            <span className="leading-relaxed">
              {info?.address || "Chưa cập nhật địa chỉ lắp đặt đồng hồ"}
            </span>
          </div>
        </div>

        <div className="mt-3">
          <Button
            size="small"
            block
            loading={pushRegistering}
            icon={<NotificationsActiveIcon sx={{ fontSize: 15 }} />}
            onClick={() => void handleEnableWebPush()}
          >
            Bật thông báo đẩy trình duyệt
          </Button>
        </div>
      </div>

      {/* Lịch sử kỳ cước hóa đơn & gửi nhanh BILL_CARD */}
      <div className="flex flex-1 flex-col p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold text-slate-900 text-xs uppercase tracking-wide">
            <ReceiptLongIcon sx={{ fontSize: 17, color: "#0284c7" }} />
            <span>Hóa đơn gần đây ({invoices.length})</span>
          </div>
        </div>

        {invoicesLoading ? (
          <div className="flex flex-1 items-center justify-center py-10">
            <Spin description="Đang tải hóa đơn..." />
          </div>
        ) : invoices.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Không có hóa đơn nào của mã KH này"
          />
        ) : (
          <div className="space-y-2.5">
            {invoices.map((inv) => {
              const isPaid = inv.paymentStatus === 2;
              const isReplaced =
                inv.hasReplacement === true && (inv.totalAmount ?? 0) > 0;
              const canCreateQr =
                !isPaid && !isReplaced && (inv.totalAmount ?? 0) > 0;

              return (
                <div
                  key={inv.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 transition hover:border-sky-300 hover:bg-white"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 text-xs">
                      Kỳ {formatYm(inv.yearMonth)}
                    </span>
                    {isReplaced ? (
                      <Tag color="default" className="!m-0 text-[11px]">
                        Đã có HĐ thay thế
                      </Tag>
                    ) : (
                      <Tag
                        color={isPaid ? "success" : "warning"}
                        className="!m-0 text-[11px]"
                      >
                        {isPaid ? "Đã thanh toán" : "Chưa thanh toán"}
                      </Tag>
                    )}
                  </div>

                  <div className="mt-1.5 flex items-baseline justify-between">
                    <span className="text-[11px] text-slate-500">
                      Số HĐ: {inv.invoiceNo || `#${inv.id}`}
                    </span>
                    <span
                      className={`font-bold text-sm ${
                        isReplaced
                          ? "text-slate-400 line-through"
                          : "text-sky-700"
                      }`}
                    >
                      {formatVnd(inv.totalAmount)}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center gap-1.5">
                    <Button
                      type="primary"
                      ghost
                      size="small"
                      className="flex-1 text-xs"
                      icon={<SendIcon sx={{ fontSize: 13 }} />}
                      onClick={() => onStageInvoiceCard(inv)}
                    >
                      Đính kèm vào chat
                    </Button>
                    {canCreateQr && (
                      <Tooltip title="Xem & gửi mã QR VietQR (như trên App CSKH)">
                        <Button
                          size="small"
                          icon={<QrCode2Icon sx={{ fontSize: 15 }} />}
                          onClick={() => handlePreviewQr(inv)}
                        />
                      </Tooltip>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        title="Thanh toán nhanh bằng mã QR (VietQR)"
        open={qrModalOpen}
        onCancel={() => {
          setQrModalOpen(false);
          setActiveQrInvoice(null);
        }}
        footer={null}
        width={410}
        centered
      >
        {activeQrInvoice && activeQrUrl ? (
          <div className="flex flex-col items-center space-y-3 pt-1">
            <div className="w-full rounded-2xl border border-slate-200 bg-white p-2 shadow-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeQrUrl}
                alt="Mã QR VietQR thanh toán"
                className="w-full rounded-xl object-contain"
              />
            </div>

            <div className="flex w-full gap-2 pt-1">
              <Button
                block
                loading={savingQrImage}
                icon={<DownloadIcon sx={{ fontSize: 16 }} />}
                onClick={() => void handleDownloadQr()}
              >
                Lưu mã QR
              </Button>
              <Button
                type="primary"
                block
                loading={sendingQrToChat}
                icon={<SendIcon sx={{ fontSize: 15 }} />}
                onClick={() => void handleSendQrToChat()}
              >
                Gửi vào chat
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </aside>
  );
}
