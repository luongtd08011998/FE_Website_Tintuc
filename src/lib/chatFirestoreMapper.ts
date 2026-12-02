import type { DocumentData, QueryDocumentSnapshot, DocumentSnapshot } from "firebase/firestore";
import type {
  BillCardSnapshot,
  ChatAttachment,
  ChatConversation,
  ChatCustomerInfo,
  ChatLastMessageSummary,
  ChatMessage,
  ChatMessageType,
  ChatSenderType,
  ChatSystemMetadata,
  ConversationStatus,
  SystemEventType,
} from "@/types";

interface FirestoreTimestampLike {
  toMillis?: () => number;
  toDate?: () => Date;
  seconds?: number;
  nanoseconds?: number;
}

export function toEpochMs(raw: unknown): number {
  if (!raw) return 0;
  if (typeof raw === "number") return raw;
  if (typeof raw === "string") {
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  const ts = raw as FirestoreTimestampLike;
  if (typeof ts.toMillis === "function") {
    return ts.toMillis();
  }
  if (typeof ts.seconds === "number") {
    return ts.seconds * 1000 + Math.floor((ts.nanoseconds ?? 0) / 1_000_000);
  }
  return 0;
}

export function toIsoStringOrNull(raw: unknown): string | null {
  if (!raw) return null;
  if (typeof raw === "string") return raw;
  const ts = raw as FirestoreTimestampLike;
  if (typeof ts.toDate === "function") {
    return ts.toDate().toISOString();
  }
  const ms = toEpochMs(raw);
  return ms > 0 ? new Date(ms).toISOString() : null;
}

export function mapFirestoreDocToConversation(
  snap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): ChatConversation {
  const d = snap.data() ?? {};
  const rawInfo = (d.customer_info ?? null) as Record<string, unknown> | null;
  const customerInfo: ChatCustomerInfo | null = rawInfo
    ? {
        name: String(rawInfo.name ?? ""),
        phone: String(rawInfo.phone ?? ""),
        address: String(rawInfo.address ?? ""),
        is_water_cut: Number(rawInfo.is_water_cut ?? 0),
      }
    : null;

  const rawLast = (d.last_message ?? null) as Record<string, unknown> | null;
  const lastMessage: ChatLastMessageSummary | null = rawLast
    ? {
        message_id: String(rawLast.message_id ?? ""),
        sender_type: (String(rawLast.sender_type ?? "SYSTEM") as ChatSenderType),
        sender_name: String(rawLast.sender_name ?? ""),
        message_type: (String(rawLast.message_type ?? "TEXT") as ChatMessageType),
        preview_text: String(rawLast.preview_text ?? ""),
        created_at: toIsoStringOrNull(rawLast.created_at),
      }
    : null;

  const lastMsgMs = toEpochMs(d.last_message_at);

  return {
    customer_code: String(d.customer_code ?? snap.id),
    customer_id: d.customer_id != null ? Number(d.customer_id) : null,
    customer_info: customerInfo,
    status: (d.status === "RESOLVED" ? "RESOLVED" : "OPEN") as ConversationStatus,
    unread_admin_count: Math.max(0, Number(d.unread_admin_count ?? 0)),
    unread_customer_count: Math.max(0, Number(d.unread_customer_count ?? 0)),
    last_message: lastMessage,
    last_message_at: toIsoStringOrNull(d.last_message_at),
    last_message_at_ms: lastMsgMs,
    last_admin_read_at: toIsoStringOrNull(d.last_admin_read_at),
    last_customer_read_at: toIsoStringOrNull(d.last_customer_read_at),
    assigned_staff_id:
      d.assigned_staff_id != null ? Number(d.assigned_staff_id) : null,
    assigned_staff_name:
      d.assigned_staff_name != null ? String(d.assigned_staff_name) : null,
    resolved_at: toIsoStringOrNull(d.resolved_at),
    resolved_by_staff_id:
      d.resolved_by_staff_id != null ? Number(d.resolved_by_staff_id) : null,
    created_at: toIsoStringOrNull(d.created_at),
    updated_at: toIsoStringOrNull(d.updated_at),
  };
}

export function mapFirestoreDocToMessage(
  snap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>,
): ChatMessage {
  const d = snap.data() ?? {};

  const rawAtts = Array.isArray(d.attachments) ? d.attachments : [];
  const attachments: ChatAttachment[] = rawAtts.map(
    (item: Record<string, unknown>) => ({
      url: String(item.url ?? ""),
      file_name: String(item.file_name ?? ""),
      mime_type: String(item.mime_type ?? "image/jpeg"),
      size_bytes: Number(item.size_bytes ?? 0),
      width: item.width != null ? Number(item.width) : null,
      height: item.height != null ? Number(item.height) : null,
    }),
  );

  const rawBill = (d.bill_card ?? null) as Record<string, unknown> | null;
  const billCard: BillCardSnapshot | null = rawBill
    ? {
        month_invoice_id: Number(rawBill.month_invoice_id ?? 0),
        customer_code: String(rawBill.customer_code ?? ""),
        year_month: String(rawBill.year_month ?? ""),
        period_display: String(rawBill.period_display ?? ""),
        old_val: rawBill.old_val != null ? Number(rawBill.old_val) : null,
        new_val: rawBill.new_val != null ? Number(rawBill.new_val) : null,
        consumption:
          rawBill.consumption != null ? Number(rawBill.consumption) : null,
        amount: Number(rawBill.amount ?? 0),
        env_fee: Number(rawBill.env_fee ?? 0),
        tax_fee: Number(rawBill.tax_fee ?? 0),
        total_amount: Number(rawBill.total_amount ?? 0),
        payment_status: Number(rawBill.payment_status ?? 1),
        payment_status_label: String(
          rawBill.payment_status_label ?? "Chưa thanh toán",
        ),
        inv_status: Number(rawBill.inv_status ?? 1),
        inv_status_label: String(rawBill.inv_status_label ?? "Hóa đơn gốc"),
        fkey: rawBill.fkey != null ? String(rawBill.fkey) : null,
        blank_no: rawBill.blank_no != null ? String(rawBill.blank_no) : null,
      }
    : null;

  const rawSys = (d.system_metadata ?? null) as Record<string, unknown> | null;
  const sysMeta: ChatSystemMetadata | null =
    rawSys && rawSys.event_type
      ? {
          event_type: String(rawSys.event_type) as SystemEventType,
          triggered_by_staff_id:
            rawSys.triggered_by_staff_id != null
              ? Number(rawSys.triggered_by_staff_id)
              : null,
        }
      : null;

  const createdMs = toEpochMs(d.created_at) || Date.now();

  return {
    message_id: String(d.message_id ?? snap.id),
    client_message_id: String(d.client_message_id ?? ""),
    customer_code: String(d.customer_code ?? ""),
    sender_type: (String(d.sender_type ?? "SYSTEM") as ChatSenderType),
    sender_id: String(d.sender_id ?? ""),
    sender_name: String(d.sender_name ?? ""),
    sender_avatar: d.sender_avatar != null ? String(d.sender_avatar) : null,
    message_type: (String(d.message_type ?? "TEXT") as ChatMessageType),
    content: String(d.content ?? ""),
    attachments,
    bill_card: billCard,
    system_metadata: sysMeta,
    is_read: Boolean(d.is_read),
    read_at: toIsoStringOrNull(d.read_at),
    read_by_staff_id:
      d.read_by_staff_id != null ? Number(d.read_by_staff_id) : null,
    created_at: toIsoStringOrNull(d.created_at),
    created_at_ms: createdMs,
    is_edited: Boolean(d.is_edited),
    edited_at: toIsoStringOrNull(d.edited_at),
    is_deleted: Boolean(d.is_deleted),
    deleted_at: toIsoStringOrNull(d.deleted_at),
    local_status: "SENT",
  };
}

export function normalizeRestMessage(msg: ChatMessage): ChatMessage {
  return {
    ...msg,
    created_at_ms:
      msg.created_at_ms && msg.created_at_ms > 0
        ? msg.created_at_ms
        : toEpochMs(msg.created_at) || Date.now(),
    local_status: "SENT",
  };
}

export async function compressBrowserChatImage(
  file: File,
  maxDimension = 1600,
  quality = 0.84,
): Promise<File> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) {
    return file;
  }
  // Giữ nguyên nếu ảnh nhỏ hơn 900 KB và đã thuộc chuẩn JPEG/PNG/WebP
  if (
    file.size <= 900 * 1024 &&
    ["image/jpeg", "image/png", "image/webp"].includes(file.type)
  ) {
    return file;
  }

  return new Promise<File>((resolve) => {
    const img = new window.Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h) {
        resolve(file);
        return;
      }
      const maxSide = Math.max(w, h);
      const scale = maxSide > maxDimension ? maxDimension / maxSide : 1;
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, "") || "chat_image";
          resolve(
            new File([blob], `${baseName}.jpg`, {
              type: "image/jpeg",
              lastModified: Date.now(),
            }),
          );
        },
        "image/jpeg",
        quality,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}
