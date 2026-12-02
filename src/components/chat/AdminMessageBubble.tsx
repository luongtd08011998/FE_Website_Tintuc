"use client";

import { useState } from "react";
import { Image, Tag, Button, Modal, Tooltip, Popconfirm, App } from "antd";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import QrCode2Icon from "@mui/icons-material/QrCode2";
import DownloadIcon from "@mui/icons-material/Download";
import SendIcon from "@mui/icons-material/Send";
import DoneAllIcon from "@mui/icons-material/DoneAll";
import DoneIcon from "@mui/icons-material/Done";
import RefreshIcon from "@mui/icons-material/Refresh";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import WaterDropIcon from "@mui/icons-material/WaterDrop";
import PersonIcon from "@mui/icons-material/Person";
import SupportAgentIcon from "@mui/icons-material/SupportAgent";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import UndoIcon from "@mui/icons-material/Undo";
import BlockIcon from "@mui/icons-material/Block";
import dayjs from "dayjs";
import { getFileUrl } from "@/services/file";
import { adminChatService } from "@/services/chat";
import { buildCskhVietQrUrl, renderQrUrlToPngBlob } from "@/lib/vietqr";
import type { ChatMessage } from "@/types";

interface AdminMessageBubbleProps {
  message: ChatMessage;
  customerId?: number | null;
  currentStaffId?: number | null;
  nowMs?: number;
  onRetrySend?: (clientMessageId: string) => void;
  onStartEdit?: (message: ChatMessage) => void;
  onRecallMessage?: (message: ChatMessage) => void;
}

const EDIT_DELETE_WINDOW_MS = 15 * 60 * 1000;

const formatVnd = (val?: number | null) =>
  `${Math.round(Number(val ?? 0)).toLocaleString("vi-VN")} đ`;

export default function AdminMessageBubble({
  message,
  currentStaffId,
  nowMs = 0,
  onRetrySend,
  onStartEdit,
  onRecallMessage,
}: AdminMessageBubbleProps) {
  const { message: toast } = App.useApp();
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [savingQrImage, setSavingQrImage] = useState(false);
  const [sendingQrToChat, setSendingQrToChat] = useState(false);

  if (message.message_type === "SYSTEM" || message.sender_type === "SYSTEM") {
    return (
      <div className="my-3 flex justify-center px-4">
        <div className="flex max-w-xl items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2 text-xs text-amber-900 shadow-2xs">
          <InfoOutlinedIcon sx={{ fontSize: 16, mt: "1px", color: "#d97706" }} />
          <div className="leading-relaxed">
            <span>{message.content}</span>
            {message.created_at_ms > 0 && (
              <span className="ml-2 text-[11px] text-amber-700/75">
                ({dayjs(message.created_at_ms).format("HH:mm DD/MM")})
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Trên Web Admin: tin của STAFF nằm bên phải (xanh), tin của CUSTOMER nằm bên trái (trắng)
  const isStaff = message.sender_type === "STAFF";
  const isSending = message.local_status === "SENDING";
  const isFailed = message.local_status === "FAILED";
  const isDeleted = Boolean(message.is_deleted);
  const isEdited = Boolean(message.is_edited) && !isDeleted;

  const effectiveNow = nowMs > 0 ? nowMs : Date.now();
  const canMutateOwnMessage =
    isStaff &&
    currentStaffId != null &&
    message.sender_id === `staff_${currentStaffId}` &&
    !isDeleted &&
    !isSending &&
    !isFailed &&
    message.created_at_ms > 0 &&
    effectiveNow - message.created_at_ms <= EDIT_DELETE_WINDOW_MS;

  const bill = message.bill_card;
  const isBillPaid =
    bill != null &&
    (bill.payment_status === 2 ||
      bill.payment_status === 0 &&
        (bill.payment_status_label || "")
          .toLowerCase()
          .includes("đã thanh toán") ||
      (bill.payment_status_label || "")
        .toLowerCase()
        .includes("đã thanh toán"));

  const activeQrUrl =
    bill && bill.month_invoice_id > 0 && (bill.total_amount ?? 0) > 0
      ? buildCskhVietQrUrl({
          monthInvoiceId: bill.month_invoice_id,
          customerCode: bill.customer_code || message.customer_code,
          yearMonth: bill.year_month,
          blankNo: bill.blank_no,
          totalAmount: bill.total_amount,
        })
      : "";

  const handleDownloadQr = async () => {
    if (!activeQrUrl || !bill) return;
    setSavingQrImage(true);
    try {
      const blob = await renderQrUrlToPngBlob(activeQrUrl);
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = `VietQR_${bill.customer_code || message.customer_code}_${bill.year_month || bill.month_invoice_id}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      toast.success("Đã lưu ảnh mã QR về máy.");
    } catch {
      window.open(activeQrUrl, "_blank", "noopener,noreferrer");
    } finally {
      setSavingQrImage(false);
    }
  };

  const handleSendQrToChat = async () => {
    const code = bill?.customer_code || message.customer_code;
    if (!code || !bill || !activeQrUrl) return;
    setSendingQrToChat(true);
    try {
      const periodText = bill.period_display || bill.year_month;
      const amountText = formatVnd(bill.total_amount);

      const blob = await renderQrUrlToPngBlob(activeQrUrl);
      const qrFile = new File(
        [blob],
        `vietqr_${code}_${bill.year_month || bill.month_invoice_id}.png`,
        { type: blob.type || "image/png" },
      );

      const upRes = await adminChatService.uploadAttachments(code, [qrFile]);
      const attachments = upRes.data?.data ?? [];
      if (attachments.length === 0) {
        throw new Error("Tải ảnh QR lên máy chủ thất bại");
      }

      await adminChatService.sendMessage(code, {
        client_message_id: crypto.randomUUID(),
        message_type: "IMAGE",
        content: `Mã QR thanh toán hóa đơn kỳ ${periodText} (${amountText})`,
        attachments,
      });

      toast.success("Đã gửi mã QR thanh toán vào khung chat cho khách hàng.");
      setQrModalOpen(false);
    } catch {
      toast.error("Không thể gửi ảnh mã QR vào khung chat.");
    } finally {
      setSendingQrToChat(false);
    }
  };

  return (
    <>
      <div
        className={`group my-2 flex w-full items-end gap-2.5 px-4 ${
          isStaff ? "justify-end" : "justify-start"
        } ${isSending ? "opacity-70" : "opacity-100"}`}
      >
        {!isStaff && (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-600">
            <PersonIcon sx={{ fontSize: 18 }} />
          </div>
        )}

        <div
          className={`flex max-w-[72%] flex-col ${
            isStaff ? "items-end" : "items-start"
          }`}
        >
          {/* Nhãn tên người gửi để nhiều tổng đài viên cùng phân biệt rõ */}
          <span className="mb-1 px-1 text-[11px] font-medium text-slate-500">
            {isStaff
              ? `NV: ${message.sender_name || "CSKH"}`
              : `${message.sender_name || `KH ${message.customer_code}`}`}
          </span>

          <div className="flex items-center gap-1.5">
            {canMutateOwnMessage && (
              <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                <Tooltip title="Chỉnh sửa (trong 15 phút)">
                  <Button
                    type="text"
                    size="small"
                    className="!h-7 !w-7 !p-0 text-slate-400 hover:!text-sky-600"
                    icon={<EditOutlinedIcon sx={{ fontSize: 15 }} />}
                    onClick={() => onStartEdit?.(message)}
                  />
                </Tooltip>
                <Popconfirm
                  title="Thu hồi tin nhắn này?"
                  description="Tin nhắn sẽ hiển thị 'Tin nhắn đã được thu hồi' ở cả hai phía."
                  okText="Thu hồi"
                  cancelText="Hủy"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => onRecallMessage?.(message)}
                >
                  <Tooltip title="Thu hồi tin nhắn (trong 15 phút)">
                    <Button
                      type="text"
                      size="small"
                      className="!h-7 !w-7 !p-0 text-slate-400 hover:!text-rose-600"
                      icon={<UndoIcon sx={{ fontSize: 15 }} />}
                    />
                  </Tooltip>
                </Popconfirm>
              </div>
            )}

            {isDeleted ? (
              <div
                className={`flex items-center gap-1.5 rounded-2xl border border-dashed px-3.5 py-2 text-[13px] italic ${
                  isStaff
                    ? "rounded-br-sm border-slate-300 bg-slate-100 text-slate-500"
                    : "rounded-bl-sm border-slate-300 bg-slate-50 text-slate-500"
                }`}
              >
                <BlockIcon sx={{ fontSize: 14 }} />
                <span>Tin nhắn đã được thu hồi</span>
              </div>
            ) : message.message_type === "BILL_CARD" && bill ? (
            <div className="w-80 overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-xs">
              <div className="flex items-center justify-between bg-sky-50 px-3.5 py-2.5 border-b border-sky-100">
                <div className="flex items-center gap-1.5 font-semibold text-sky-950 text-xs">
                  <ReceiptLongIcon sx={{ fontSize: 17, color: "#0284c7" }} />
                  <span>
                    Hóa đơn kỳ {bill.period_display || bill.year_month}
                  </span>
                </div>
                <Tag
                  color={isBillPaid ? "success" : "warning"}
                  className="!m-0 text-[11px]"
                >
                  {bill.payment_status_label}
                </Tag>
              </div>

              <div className="space-y-2 p-3.5 text-xs text-slate-700">
                <div className="flex items-baseline justify-between">
                  <span className="text-slate-500">Tổng tiền thanh toán:</span>
                  <span className="text-base font-bold text-sky-700">
                    {formatVnd(bill.total_amount)}
                  </span>
                </div>

                {bill.consumption != null && (
                  <div className="flex items-center gap-1 text-slate-600">
                    <WaterDropIcon sx={{ fontSize: 14, color: "#0284c7" }} />
                    <span>
                      Sản lượng: <strong>{bill.consumption} m³</strong> (
                      {bill.old_val ?? 0} → {bill.new_val ?? 0})
                    </span>
                  </div>
                )}

                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Tiền nước: {formatVnd(bill.amount)}</span>
                  <span>
                    Thuế + BVMT:{" "}
                    {formatVnd((bill.tax_fee ?? 0) + (bill.env_fee ?? 0))}
                  </span>
                </div>

                {message.content && (
                  <div className="mt-1.5 border-t border-slate-100 pt-2 text-[13px] text-slate-800 whitespace-pre-wrap">
                    {message.content}
                  </div>
                )}

                {!isBillPaid &&
                  bill.month_invoice_id > 0 &&
                  (bill.total_amount ?? 0) > 0 && (
                    <div className="pt-1">
                      <Button
                        size="small"
                        block
                        icon={<QrCode2Icon sx={{ fontSize: 15 }} />}
                        onClick={() => setQrModalOpen(true)}
                      >
                        Xem & gửi mã QR VietQR
                      </Button>
                    </div>
                  )}
              </div>
            </div>
          ) : message.message_type === "IMAGE" ? (
            <div
              className={`overflow-hidden rounded-2xl border p-2 shadow-2xs ${
                isStaff
                  ? "border-sky-500 bg-sky-600 text-white"
                  : "border-slate-200 bg-white text-slate-900"
              }`}
            >
              <Image.PreviewGroup>
                <div
                  className={`grid gap-1.5 ${
                    message.attachments.length > 1 ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  {message.attachments.map((att, idx) => {
                    const src = att.url.startsWith("blob:")
                      ? att.url
                      : getFileUrl(att.url);
                    return (
                      <Image
                        key={`${att.url}-${idx}`}
                        src={src}
                        alt={att.file_name || "Ảnh đính kèm"}
                        width={message.attachments.length > 1 ? 136 : 240}
                        height={message.attachments.length > 1 ? 136 : 180}
                        className="rounded-xl object-cover"
                      />
                    );
                  })}
                </div>
              </Image.PreviewGroup>

              {message.content && (
                <div className="px-1.5 pt-2 pb-0.5 text-[13.5px] whitespace-pre-wrap">
                  {message.content}
                </div>
              )}
            </div>
          ) : (
            <div
              className={`rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed whitespace-pre-wrap shadow-2xs ${
                isStaff
                  ? "rounded-br-sm bg-sky-600 text-white"
                  : "rounded-bl-sm border border-slate-200 bg-white text-slate-900"
              }`}
            >
              {message.content}
            </div>
          )}
          </div>

          {/* Thời gian & trạng thái đã đọc */}
          <div className="mt-1 flex items-center gap-1.5 px-1 text-[11px] text-slate-400">
            <span>
              {message.created_at_ms > 0
                ? dayjs(message.created_at_ms).format("HH:mm DD/MM")
                : ""}
            </span>
            {isEdited && <span className="italic text-slate-400">• Đã chỉnh sửa</span>}

            {isStaff && (
              <>
                {isSending && <span>• Đang gửi...</span>}
                {isFailed && (
                  <Button
                    type="link"
                    danger
                    size="small"
                    className="!h-auto !p-0 text-xs"
                    icon={<RefreshIcon sx={{ fontSize: 13 }} />}
                    onClick={() => onRetrySend?.(message.client_message_id)}
                  >
                    Gửi lại
                  </Button>
                )}
                {!isSending && !isFailed && !isDeleted && (
                  <Tooltip
                    title={
                      message.is_read
                        ? "Khách hàng đã xem"
                        : "Đã gửi tới khách hàng"
                    }
                  >
                    <span className="inline-flex items-center gap-0.5">
                      {message.is_read ? (
                        <>
                          <DoneAllIcon sx={{ fontSize: 14, color: "#0284c7" }} />
                          <span className="text-sky-600">KH đã xem</span>
                        </>
                      ) : (
                        <DoneIcon sx={{ fontSize: 14 }} />
                      )}
                    </span>
                  </Tooltip>
                )}
              </>
            )}
          </div>
        </div>

        {isStaff && (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-sky-100 text-sky-700 border border-sky-200">
            {message.sender_avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={getFileUrl(message.sender_avatar)}
                alt={message.sender_name}
                className="h-full w-full object-cover"
              />
            ) : (
              <SupportAgentIcon sx={{ fontSize: 18 }} />
            )}
          </div>
        )}
      </div>

      <Modal
        title="Thanh toán nhanh bằng mã QR (VietQR)"
        open={qrModalOpen}
        onCancel={() => setQrModalOpen(false)}
        footer={null}
        width={410}
        centered
      >
        {bill && activeQrUrl ? (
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
    </>
  );
}
