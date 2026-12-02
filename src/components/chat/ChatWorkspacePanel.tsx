"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import { Button, Input, Tag, Spin, Tooltip, App } from "antd";
import SendIcon from "@mui/icons-material/Send";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ReplayIcon from "@mui/icons-material/Replay";
import AssignmentIndIcon from "@mui/icons-material/AssignmentInd";
import InfoIcon from "@mui/icons-material/Info";
import CloseIcon from "@mui/icons-material/Close";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import SupportAgentIcon from "@mui/icons-material/SupportAgent";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  where,
} from "firebase/firestore";
import { getFirebaseFirestoreClient } from "@/lib/firebase";
import {
  compressBrowserChatImage,
  mapFirestoreDocToConversation,
  mapFirestoreDocToMessage,
  normalizeRestMessage,
} from "@/lib/chatFirestoreMapper";
import { adminChatService } from "@/services/chat";
import { useAuthStore } from "@/lib/store";
import AdminMessageBubble from "@/components/chat/AdminMessageBubble";
import type {
  AdminInvoice,
  ChatAttachment,
  ChatConversation,
  ChatMessage,
  ChatMessageType,
} from "@/types";

interface RetryQueueItem {
  clientMessageId: string;
  messageType: ChatMessageType;
  content: string;
  files: File[];
  uploadedAttachments: ChatAttachment[];
  stagedInvoice: AdminInvoice | null;
}

interface ChatWorkspacePanelProps {
  customerCode: string | null;
  initialConversation: ChatConversation | null;
  isFirebaseReady: boolean;
  stagedInvoiceFromSidebar: AdminInvoice | null;
  onClearStagedInvoiceFromSidebar: () => void;
  showRightSidebar: boolean;
  onToggleRightSidebar: () => void;
  onConversationSnapshotChange?: (conv: ChatConversation) => void;
}

const MSG_STREAM_LIMIT = 35;

export default function ChatWorkspacePanel({
  customerCode,
  initialConversation,
  isFirebaseReady,
  stagedInvoiceFromSidebar,
  onClearStagedInvoiceFromSidebar,
  showRightSidebar,
  onToggleRightSidebar,
  onConversationSnapshotChange,
}: ChatWorkspacePanelProps) {
  const { message: toast } = App.useApp();
  const { user } = useAuthStore();

  const [conversation, setConversation] = useState<ChatConversation | null>(
    initialConversation,
  );
  const [streamMessages, setStreamMessages] = useState<ChatMessage[]>([]);
  const [olderMessages, setOlderMessages] = useState<ChatMessage[]>([]);
  const [optimisticMap, setOptimisticMap] = useState<
    Record<string, ChatMessage>
  >({});
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreOlder, setHasMoreOlder] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [inputText, setInputText] = useState("");
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(
    null,
  );
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [stagedFilePreviews, setStagedFilePreviews] = useState<string[]>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [sending, setSending] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const retryQueueRef = useRef<Record<string, RetryQueueItem>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const shouldStickToBottomRef = useRef(true);
  const markReadInFlightRef = useRef(false);

  // Giải phóng ObjectURL khi đổi danh sách file preview
  useEffect(() => {
    const urls = stagedFiles.map((f) => URL.createObjectURL(f));
    setStagedFilePreviews(urls);
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [stagedFiles]);

  const triggerMarkRead = useCallback(async (code: string) => {
    if (!code || markReadInFlightRef.current) return;
    if (
      typeof document !== "undefined" &&
      document.visibilityState !== "visible"
    ) {
      return;
    }
    markReadInFlightRef.current = true;
    try {
      await adminChatService.markAsRead(code);
    } catch {
      // ignore
    } finally {
      markReadInFlightRef.current = false;
    }
  }, []);

  // Lắng nghe real-time conversation + messages của mã KH đang chọn
  useEffect(() => {
    if (!customerCode) {
      setConversation(null);
      setStreamMessages([]);
      setOlderMessages([]);
      setOptimisticMap({});
      retryQueueRef.current = {};
      return;
    }

    setConversation(initialConversation);
    setStreamMessages([]);
    setOlderMessages([]);
    setOptimisticMap({});
    setEditingMessage(null);
    setInputText("");
    retryQueueRef.current = {};
    setHasMoreOlder(true);
    shouldStickToBottomRef.current = true;
    setLoadingInitial(true);

    // Gọi API chi tiết để khởi tạo preview nếu KH mới tinh chưa có document Firestore
    void adminChatService
      .getConversationDetail(customerCode, { limit: MSG_STREAM_LIMIT })
      .then((res) => {
        const detail = res.data?.data;
        if (detail?.conversation) {
          setConversation((prev) => prev ?? detail.conversation);
          onConversationSnapshotChange?.(detail.conversation);
        }
        if (!isFirebaseReady && detail?.messages) {
          setStreamMessages(detail.messages.map(normalizeRestMessage));
          setLoadingInitial(false);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!isFirebaseReady) setLoadingInitial(false);
      });

    void triggerMarkRead(customerCode);

    if (!isFirebaseReady || typeof window === "undefined") {
      return;
    }

    const db = getFirebaseFirestoreClient();
    const convRef = doc(db, "conversations", customerCode);
    const msgsQuery = query(
      collection(convRef, "messages"),
      orderBy("created_at", "desc"),
      limit(MSG_STREAM_LIMIT),
    );

    const unsubConv = onSnapshot(convRef, (snap) => {
      if (!snap.exists()) return;
      const mapped = mapFirestoreDocToConversation(snap);
      setConversation(mapped);
      onConversationSnapshotChange?.(mapped);
      if (mapped.unread_admin_count > 0) {
        void triggerMarkRead(customerCode);
      }
    });

    const unsubMsgs = onSnapshot(
      msgsQuery,
      (snap) => {
        const incoming = snap.docs.map((d) => mapFirestoreDocToMessage(d));
        setStreamMessages(incoming);
        setLoadingInitial(false);

        setOptimisticMap((prev) => {
          const next = { ...prev };
          let changed = false;
          for (const m of incoming) {
            if (m.client_message_id && next[m.client_message_id]) {
              delete next[m.client_message_id];
              delete retryQueueRef.current[m.client_message_id];
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      },
      () => {
        setLoadingInitial(false);
      },
    );

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void triggerMarkRead(customerCode);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      unsubConv();
      unsubMsgs();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerCode, isFirebaseReady, triggerMarkRead]);

  // Hợp nhất và sắp xếp tăng dần theo thời gian (cũ ở trên -> mới nhất ở đáy khung chat)
  const combinedMessages = useMemo(() => {
    const byId = new Map<string, ChatMessage>();
    const syncedClientIds = new Set<string>();

    for (const m of [...streamMessages, ...olderMessages]) {
      byId.set(m.message_id, m);
      if (m.client_message_id) syncedClientIds.add(m.client_message_id);
    }

    for (const opt of Object.values(optimisticMap)) {
      if (
        !byId.has(opt.message_id) &&
        !syncedClientIds.has(opt.client_message_id)
      ) {
        byId.set(opt.message_id, opt);
      }
    }

    return Array.from(byId.values()).sort(
      (a, b) =>
        a.created_at_ms - b.created_at_ms ||
        a.message_id.localeCompare(b.message_id),
    );
  }, [olderMessages, optimisticMap, streamMessages]);

  // Cuộn mượt xuống cuối khi có tin nhắn mới nếu nhân viên đang đứng gần cuối
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (shouldStickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [combinedMessages.length, customerCode]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldStickToBottomRef.current = distanceFromBottom < 120;

    if (el.scrollTop <= 40 && hasMoreOlder && !loadingOlder) {
      void loadOlderMessages();
    }
  };

  const loadOlderMessages = async () => {
    if (!customerCode || loadingOlder || !hasMoreOlder) return;
    const allSynced = [...streamMessages, ...olderMessages];
    if (allSynced.length === 0) return;

    const oldest = allSynced.reduce((min, cur) =>
      cur.created_at_ms < min.created_at_ms ? cur : min,
    );
    if (!oldest.created_at_ms) return;

    const el = scrollContainerRef.current;
    const prevScrollHeight = el?.scrollHeight ?? 0;

    setLoadingOlder(true);
    try {
      let fetched: ChatMessage[] = [];
      if (isFirebaseReady) {
        const db = getFirebaseFirestoreClient();
        const q = query(
          collection(db, "conversations", customerCode, "messages"),
          where("created_at", "<", Timestamp.fromMillis(oldest.created_at_ms)),
          orderBy("created_at", "desc"),
          limit(30),
        );
        const snap = await getDocs(q);
        fetched = snap.docs.map((d) => mapFirestoreDocToMessage(d));
      } else if (oldest.created_at) {
        const res = await adminChatService.getConversationDetail(customerCode, {
          limit: 30,
          before_created_at: oldest.created_at,
        });
        fetched = (res.data?.data?.messages ?? []).map(normalizeRestMessage);
      }

      if (fetched.length === 0) {
        setHasMoreOlder(false);
      } else {
        setOlderMessages((prev) => [...prev, ...fetched]);
        setHasMoreOlder(fetched.length >= 30);
        requestAnimationFrame(() => {
          if (el) {
            el.scrollTop = el.scrollHeight - prevScrollHeight;
          }
        });
      }
    } catch {
      // ignore
    } finally {
      setLoadingOlder(false);
    }
  };

  const addSelectedFiles = (incoming: File[]) => {
    const images = incoming.filter((f) => f.type.startsWith("image/"));
    if (images.length === 0) {
      toast.warning("Chỉ hỗ trợ đính kèm tệp hình ảnh (JPEG, PNG, WebP).");
      return;
    }
    onClearStagedInvoiceFromSidebar();
    setStagedFiles((prev) => {
      const merged = [...prev, ...images];
      if (merged.length > 3) {
        toast.info("Mỗi tin nhắn đính kèm tối đa 3 hình ảnh.");
      }
      return merged.slice(0, 3);
    });
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageFiles = items
      .filter((it) => it.type.startsWith("image/"))
      .map((it) => it.getAsFile())
      .filter((f): f is File => f !== null);
    if (imageFiles.length > 0) {
      e.preventDefault();
      addSelectedFiles(imageFiles);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length > 0) {
      addSelectedFiles(files);
    }
  };

  const dispatchMessageItem = async (item: RetryQueueItem) => {
    if (!customerCode) return;

    const nowMs = Date.now();
    const optimisticMsg: ChatMessage = {
      message_id: `msg_${item.clientMessageId}`,
      client_message_id: item.clientMessageId,
      customer_code: customerCode,
      sender_type: "STAFF",
      sender_id: `staff_${user?.id ?? 0}`,
      sender_name: user?.name ?? "CSKH",
      sender_avatar: user?.avatar ?? null,
      message_type: item.messageType,
      content: item.content,
      attachments:
        item.uploadedAttachments.length > 0
          ? item.uploadedAttachments
          : item.files.map((f) => ({
              url: URL.createObjectURL(f),
              file_name: f.name,
              mime_type: f.type || "image/jpeg",
              size_bytes: f.size,
            })),
      bill_card: item.stagedInvoice
        ? {
            month_invoice_id: item.stagedInvoice.id,
            customer_code: customerCode,
            year_month: item.stagedInvoice.yearMonth,
            period_display:
              item.stagedInvoice.yearMonth.length === 6
                ? `${item.stagedInvoice.yearMonth.slice(4, 6)}/${item.stagedInvoice.yearMonth.slice(0, 4)}`
                : item.stagedInvoice.yearMonth,
            amount: item.stagedInvoice.totalAmount,
            env_fee: 0,
            tax_fee: 0,
            total_amount: item.stagedInvoice.totalAmount,
            payment_status: item.stagedInvoice.paymentStatus,
            payment_status_label:
              item.stagedInvoice.paymentStatus === 2
                ? "Đã thanh toán"
                : "Chưa thanh toán",
            inv_status: invStatusOrOne(item.stagedInvoice.invStatus),
            inv_status_label:
              item.stagedInvoice.invStatusLabel ?? "Hóa đơn gốc",
            fkey: item.stagedInvoice.fkey,
          }
        : null,
      is_read: false,
      created_at: new Date(nowMs).toISOString(),
      created_at_ms: nowMs,
      local_status: "SENDING",
    };

    retryQueueRef.current[item.clientMessageId] = item;
    shouldStickToBottomRef.current = true;
    setOptimisticMap((prev) => ({
      ...prev,
      [item.clientMessageId]: optimisticMsg,
    }));

    setSending(true);
    try {
      let attachmentsToSend = item.uploadedAttachments;
      if (
        item.messageType === "IMAGE" &&
        attachmentsToSend.length === 0 &&
        item.files.length > 0
      ) {
        const compressed = await Promise.all(
          item.files.map((f) => compressBrowserChatImage(f)),
        );
        const upRes = await adminChatService.uploadAttachments(
          customerCode,
          compressed,
        );
        attachmentsToSend = upRes.data?.data ?? [];
        retryQueueRef.current[item.clientMessageId] = {
          ...item,
          uploadedAttachments: attachmentsToSend,
        };
      }

      const sendRes = await adminChatService.sendMessage(customerCode, {
        client_message_id: item.clientMessageId,
        message_type: item.messageType,
        content: item.content,
        attachments: attachmentsToSend,
        month_invoice_id: item.stagedInvoice?.id ?? null,
      });

      const saved = sendRes.data?.data?.message;
      delete retryQueueRef.current[item.clientMessageId];
      if (saved) {
        setOptimisticMap((prev) => ({
          ...prev,
          [item.clientMessageId]: normalizeRestMessage(saved),
        }));
      }
    } catch {
      toast.error("Gửi tin nhắn thất bại. Nhấn 'Gửi lại' trên tin nhắn.");
      setOptimisticMap((prev) => {
        const cur = prev[item.clientMessageId];
        if (!cur) return prev;
        return {
          ...prev,
          [item.clientMessageId]: {
            ...cur,
            local_status: "FAILED",
          },
        };
      });
    } finally {
      setSending(false);
    }
  };

  const applyServerMutatedMessage = useCallback((updated: ChatMessage) => {
    const normalized = normalizeRestMessage(updated);
    setStreamMessages((prev) =>
      prev.map((m) => (m.message_id === normalized.message_id ? normalized : m)),
    );
    setOlderMessages((prev) =>
      prev.map((m) => (m.message_id === normalized.message_id ? normalized : m)),
    );
  }, []);

  const handleStartEdit = useCallback(
    (msg: ChatMessage) => {
      setEditingMessage(msg);
      setInputText(msg.content ?? "");
      setStagedFiles([]);
      onClearStagedInvoiceFromSidebar();
    },
    [onClearStagedInvoiceFromSidebar],
  );

  const handleCancelEdit = useCallback(() => {
    setEditingMessage(null);
    setInputText("");
  }, []);

  const handleRecallMessage = useCallback(
    async (msg: ChatMessage) => {
      if (!customerCode) return;
      try {
        const res = await adminChatService.recallMessage(
          customerCode,
          msg.message_id,
        );
        if (res.data?.data) {
          applyServerMutatedMessage(res.data.data);
        }
        if (editingMessage?.message_id === msg.message_id) {
          setEditingMessage(null);
          setInputText("");
        }
        toast.success("Đã thu hồi tin nhắn.");
      } catch (err: unknown) {
        const apiMsg =
          (err as { response?: { data?: { message?: string } } })?.response?.data
            ?.message || "Không thể thu hồi tin nhắn (quá 15 phút hoặc lỗi kết nối).";
        toast.error(apiMsg);
      }
    },
    [applyServerMutatedMessage, customerCode, editingMessage?.message_id, toast],
  );

  const handleSend = async () => {
    if (!customerCode || sending) return;
    const trimmed = inputText.trim();

    if (editingMessage) {
      if (editingMessage.message_type === "TEXT" && !trimmed) {
        toast.warning("Nội dung tin nhắn văn bản không được để trống.");
        return;
      }
      setSending(true);
      try {
        const res = await adminChatService.editMessage(
          customerCode,
          editingMessage.message_id,
          { content: trimmed },
        );
        if (res.data?.data) {
          applyServerMutatedMessage(res.data.data);
        }
        setEditingMessage(null);
        setInputText("");
        toast.success("Đã cập nhật nội dung tin nhắn.");
      } catch (err: unknown) {
        const apiMsg =
          (err as { response?: { data?: { message?: string } } })?.response?.data
            ?.message || "Không thể chỉnh sửa tin nhắn (quá 15 phút hoặc lỗi kết nối).";
        toast.error(apiMsg);
      } finally {
        setSending(false);
      }
      return;
    }

    const messageType: ChatMessageType | null = stagedInvoiceFromSidebar
      ? "BILL_CARD"
      : stagedFiles.length > 0
        ? "IMAGE"
        : trimmed.length > 0
          ? "TEXT"
          : null;

    if (!messageType) return;

    const clientMessageId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-0000-4000-8000-${Math.random().toString(16).slice(2, 14).padEnd(12, "0")}`;

    const item: RetryQueueItem = {
      clientMessageId,
      messageType,
      content: trimmed,
      files: [...stagedFiles],
      uploadedAttachments: [],
      stagedInvoice: stagedInvoiceFromSidebar,
    };

    setInputText("");
    setStagedFiles([]);
    onClearStagedInvoiceFromSidebar();
    void dispatchMessageItem(item);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape" && editingMessage) {
      e.preventDefault();
      handleCancelEdit();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleToggleStatus = async (
    nextStatus: "OPEN" | "RESOLVED",
    assignToMe = true,
  ) => {
    if (!customerCode) return;
    setUpdatingStatus(true);
    try {
      const res = await adminChatService.updateStatus(customerCode, {
        status: nextStatus,
        assign_to_me: assignToMe,
      });
      if (res.data?.data) {
        setConversation(res.data.data);
        onConversationSnapshotChange?.(res.data.data);
      }
      toast.success(
        nextStatus === "RESOLVED"
          ? "Đã đánh dấu hoàn tất hỗ trợ luồng hội thoại."
          : "Đã mở lại luồng hội thoại hỗ trợ.",
      );
    } catch {
      toast.error("Không thể cập nhật trạng thái hội thoại.");
    } finally {
      setUpdatingStatus(false);
    }
  };

  if (!customerCode) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-slate-50 p-8 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-sky-100 text-sky-700">
          <SupportAgentIcon sx={{ fontSize: 34 }} />
        </div>
        <h3 className="mt-4 text-lg font-bold text-slate-900">
          Không gian Hỗ trợ Trực tuyến CSKH Cấp nước Tóc Tiên
        </h3>
        <p className="mt-1.5 max-w-md text-sm text-slate-500">
          Chọn một khách hàng ở danh sách bên trái để xem toàn bộ lịch sử trò chuyện xuyên suốt theo Mã khách hàng (DigiCode), gửi ảnh hướng dẫn hoặc đính kèm thẻ kỳ cước hóa đơn.
        </p>
      </div>
    );
  }

  const info = conversation?.customer_info;
  const isResolved = conversation?.status === "RESOLVED";

  return (
    <div
      className="relative flex min-w-0 flex-1 flex-col bg-slate-100/70"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
    >
      {isDraggingOver && (
        <div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-sky-500 bg-sky-50/90 text-sm font-semibold text-sky-800">
          Thả hình ảnh vào đây để đính kèm (tối đa 3 ảnh)
        </div>
      )}

      {/* Thanh tiêu đề luồng hội thoại */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-bold text-slate-900 text-base">
              {info?.name || `Khách hàng ${customerCode}`}
            </span>
            <Tag color="blue" className="!m-0 font-mono">
              {customerCode}
            </Tag>
            <Tag color={isResolved ? "success" : "processing"} className="!m-0">
              {isResolved ? "Đã giải quyết (RESOLVED)" : "Đang hỗ trợ (OPEN)"}
            </Tag>
          </div>
          <div className="mt-0.5 truncate text-xs text-slate-500">
            {info?.phone ? `SĐT: ${info.phone} • ` : ""}
            {info?.address || "Đang đồng bộ địa chỉ..."}
            {conversation?.assigned_staff_name
              ? ` • Phụ trách: ${conversation.assigned_staff_name}`
              : ""}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {conversation?.assigned_staff_id !== user?.id && (
            <Tooltip title="Nhận phụ trách chính luồng hội thoại này">
              <Button
                size="small"
                loading={updatingStatus}
                icon={<AssignmentIndIcon sx={{ fontSize: 16 }} />}
                onClick={() =>
                  void handleToggleStatus(conversation?.status ?? "OPEN", true)
                }
              >
                Nhận việc
              </Button>
            </Tooltip>
          )}

          {isResolved ? (
            <Button
              size="small"
              loading={updatingStatus}
              icon={<ReplayIcon sx={{ fontSize: 16 }} />}
              onClick={() => void handleToggleStatus("OPEN", true)}
            >
              Mở lại
            </Button>
          ) : (
            <Button
              type="primary"
              size="small"
              className="!bg-emerald-600 hover:!bg-emerald-700"
              loading={updatingStatus}
              icon={<CheckCircleIcon sx={{ fontSize: 16 }} />}
              onClick={() => void handleToggleStatus("RESOLVED", true)}
            >
              Hoàn tất hỗ trợ
            </Button>
          )}

          <Tooltip
            title={
              showRightSidebar
                ? "Ẩn cột hồ sơ & hóa đơn"
                : "Hiện cột hồ sơ & hóa đơn"
            }
          >
            <Button
              size="small"
              type={showRightSidebar ? "default" : "dashed"}
              icon={<InfoIcon sx={{ fontSize: 16 }} />}
              onClick={onToggleRightSidebar}
            />
          </Tooltip>
        </div>
      </div>

      {/* Khung cuộn lịch sử tin nhắn */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto py-3"
      >
        {loadingOlder && (
          <div className="py-2 text-center">
            <Spin size="small" />
          </div>
        )}

        {loadingInitial && combinedMessages.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <Spin description="Đang tải lịch sử tin nhắn..." />
          </div>
        ) : combinedMessages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-slate-500">
            Khách hàng <strong>{customerCode}</strong> chưa có tin nhắn trước đó. Hãy gửi tin nhắn đầu tiên hoặc đính kèm thẻ kỳ cước từ cột bên phải.
          </div>
        ) : (
          combinedMessages.map((msg) => (
            <AdminMessageBubble
              key={msg.message_id}
              message={msg}
              customerId={conversation?.customer_id}
              currentStaffId={user?.id ?? null}
              nowMs={nowMs}
              onRetrySend={(clientId) => {
                const retryItem = retryQueueRef.current[clientId];
                if (retryItem) void dispatchMessageItem(retryItem);
              }}
              onStartEdit={handleStartEdit}
              onRecallMessage={(target) => void handleRecallMessage(target)}
            />
          ))
        )}
      </div>

      {/* Thanh soạn thảo tin nhắn (hỗ trợ Paste ảnh Ctrl+V, Drag & Drop, đính kèm thẻ cước) */}
      <div className="border-t border-slate-200 bg-white p-3">
        {/* Thanh trạng thái đang chỉnh sửa tin nhắn */}
        {editingMessage && (
          <div className="mb-2 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2 text-amber-900">
              <EditOutlinedIcon sx={{ fontSize: 17, color: "#d97706" }} />
              <div className="min-w-0">
                <div className="font-semibold">
                  Đang chỉnh sửa tin nhắn (nhấn Esc để hủy, Enter để lưu)
                </div>
                <div className="truncate text-amber-800/80">
                  {editingMessage.content || "(Chú thích đính kèm)"}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCancelEdit}
              className="ml-2 shrink-0 text-slate-500 hover:text-slate-800"
            >
              <CloseIcon sx={{ fontSize: 16 }} />
            </button>
          </div>
        )}

        {/* Preview thẻ hóa đơn đang gắn từ cột phải */}
        {stagedInvoiceFromSidebar && (
          <div className="mb-2 flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs">
            <div className="flex items-center gap-2 text-sky-900">
              <ReceiptLongIcon sx={{ fontSize: 18, color: "#0284c7" }} />
              <span>
                Đính kèm <strong>Thẻ hóa đơn kỳ {stagedInvoiceFromSidebar.yearMonth}</strong>{" "}
                ({Math.round(stagedInvoiceFromSidebar.totalAmount).toLocaleString("vi-VN")} đ)
              </span>
            </div>
            <button
              type="button"
              onClick={onClearStagedInvoiceFromSidebar}
              className="text-slate-500 hover:text-slate-800"
            >
              <CloseIcon sx={{ fontSize: 16 }} />
            </button>
          </div>
        )}

        {/* Preview ảnh đính kèm */}
        {stagedFilePreviews.length > 0 && (
          <div className="mb-2 flex items-center gap-2">
            {stagedFilePreviews.map((url, idx) => (
              <div
                key={url}
                className="relative h-16 w-16 overflow-hidden rounded-lg border border-slate-200"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt="Preview"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() =>
                    setStagedFiles((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="absolute top-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/65 text-white"
                >
                  <CloseIcon sx={{ fontSize: 13 }} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length > 0) addSelectedFiles(files);
              e.target.value = "";
            }}
          />

          <Tooltip title="Đính kèm hình ảnh (hoặc dán trực tiếp Ctrl+V)">
            <Button
              icon={<AttachFileIcon sx={{ fontSize: 18 }} />}
              disabled={Boolean(editingMessage) || stagedFiles.length >= 3}
              onClick={() => fileInputRef.current?.click()}
            />
          </Tooltip>

          <Input.TextArea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            autoSize={{ minRows: 1, maxRows: 4 }}
            maxLength={2000}
            placeholder={
              editingMessage
                ? "Nhập nội dung chỉnh sửa..."
                : "Nhập nội dung phản hồi khách hàng (Enter để gửi, Shift+Enter xuống dòng, Ctrl+V dán ảnh)..."
            }
            className="flex-1"
          />

          <Button
            type="primary"
            loading={sending}
            disabled={
              editingMessage
                ? editingMessage.message_type === "TEXT" && !inputText.trim()
                : !inputText.trim() &&
                  stagedFiles.length === 0 &&
                  !stagedInvoiceFromSidebar
            }
            icon={<SendIcon sx={{ fontSize: 16 }} />}
            onClick={() => void handleSend()}
          >
            {editingMessage ? "Lưu" : "Gửi"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function invStatusOrOne(val?: number): number {
  return val && val > 0 ? val : 1;
}
