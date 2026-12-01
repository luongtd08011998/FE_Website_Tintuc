"use client";

import { useEffect, useMemo, useState } from "react";
import { Input, Tag, Badge, Button, Spin, Empty } from "antd";
import SearchIcon from "@mui/icons-material/Search";
import AddCommentIcon from "@mui/icons-material/AddComment";
import WaterDropIcon from "@mui/icons-material/WaterDrop";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import dayjs from "dayjs";
import { getFirebaseFirestoreClient } from "@/lib/firebase";
import { mapFirestoreDocToConversation } from "@/lib/chatFirestoreMapper";
import { adminChatService } from "@/services/chat";
import { useAuthStore } from "@/lib/store";
import type { ChatConversation } from "@/types";

export type InboxFilterTab = "ALL" | "UNREAD" | "OPEN" | "RESOLVED" | "MINE";

interface ConversationListPanelProps {
  isFirebaseReady: boolean;
  selectedCustomerCode: string | null;
  onSelectConversation: (conv: ChatConversation) => void;
  onOpenNewChatModal: () => void;
}

const PAGE_STEP = 50;

function matchesFilterTab(
  conv: ChatConversation,
  tab: InboxFilterTab,
  currentStaffId?: number | null,
): boolean {
  switch (tab) {
    case "UNREAD":
      return (conv.unread_admin_count ?? 0) > 0;
    case "OPEN":
      return conv.status === "OPEN";
    case "RESOLVED":
      return conv.status === "RESOLVED";
    case "MINE":
      return (
        currentStaffId != null &&
        conv.assigned_staff_id != null &&
        Number(conv.assigned_staff_id) === Number(currentStaffId)
      );
    case "ALL":
    default:
      return true;
  }
}

export default function ConversationListPanel({
  isFirebaseReady,
  selectedCustomerCode,
  onSelectConversation,
  onOpenNewChatModal,
}: ConversationListPanelProps) {
  const { user } = useAuthStore();
  const [filterTab, setFilterTab] = useState<InboxFilterTab>("ALL");
  const [pageLimit, setPageLimit] = useState<number>(PAGE_STEP);
  const [streamConversations, setStreamConversations] = useState<
    ChatConversation[]
  >([]);
  const [streamLoading, setStreamLoading] = useState(true);

  const [searchKeyword, setSearchKeyword] = useState("");
  const [searchResults, setSearchResults] = useState<ChatConversation[] | null>(
    null,
  );
  const [searching, setSearching] = useState(false);

  // 1. Lắng nghe real-time trên single-field index `last_message_at DESC` (100% tự động,
  //    không phụ thuộc Composite Index thủ công trên Firebase Console) và lọc tức thì trên RAM.
  useEffect(() => {
    if (!isFirebaseReady || typeof window === "undefined") {
      return;
    }

    setStreamLoading(true);
    const db = getFirebaseFirestoreClient();
    const q = query(
      collection(db, "conversations"),
      orderBy("last_message_at", "desc"),
      limit(pageLimit),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const mapped = snapshot.docs.map((doc) =>
          mapFirestoreDocToConversation(doc),
        );
        setStreamConversations(mapped);
        setStreamLoading(false);
      },
      async () => {
        // Fallback sang REST API nếu mạng nội bộ chặn WebChannel Firestore
        try {
          const res = await adminChatService.searchOrListConversations({
            limit: pageLimit,
          });
          setStreamConversations(res.data?.data ?? []);
        } catch {
          setStreamConversations([]);
        } finally {
          setStreamLoading(false);
        }
      },
    );

    return () => {
      unsubscribe();
    };
  }, [isFirebaseReady, pageLimit]);

  // 2. Tìm kiếm theo Mã KH / Tên KH / SĐT qua Backend qlkh
  useEffect(() => {
    const kw = searchKeyword.trim();
    if (!kw) {
      setSearchResults(null);
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await adminChatService.searchOrListConversations({
          keyword: kw,
          limit: 30,
        });
        setSearchResults(res.data?.data ?? []);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchKeyword]);

  const baseList = useMemo(() => {
    return searchResults !== null ? searchResults : streamConversations;
  }, [searchResults, streamConversations]);

  // Tính số lượng thực tế cho từng tab lọc để tổng đài viên nhìn thấy ngay
  const tabCounts = useMemo(() => {
    const staffId = user?.id ?? null;
    let unread = 0;
    let open = 0;
    let resolved = 0;
    let mine = 0;

    for (const c of baseList) {
      if ((c.unread_admin_count ?? 0) > 0) unread += 1;
      if (c.status === "OPEN") open += 1;
      if (c.status === "RESOLVED") resolved += 1;
      if (
        staffId != null &&
        c.assigned_staff_id != null &&
        Number(c.assigned_staff_id) === Number(staffId)
      ) {
        mine += 1;
      }
    }

    return {
      ALL: baseList.length,
      UNREAD: unread,
      OPEN: open,
      RESOLVED: resolved,
      MINE: mine,
    };
  }, [baseList, user?.id]);

  const displayedList = useMemo(() => {
    return baseList.filter((conv) =>
      matchesFilterTab(conv, filterTab, user?.id ?? null),
    );
  }, [baseList, filterTab, user?.id]);

  const filterItems: { key: InboxFilterTab; label: string; count: number }[] = [
    { key: "ALL", label: "Tất cả", count: tabCounts.ALL },
    { key: "UNREAD", label: "Chưa đọc", count: tabCounts.UNREAD },
    { key: "OPEN", label: "Đang mở", count: tabCounts.OPEN },
    { key: "RESOLVED", label: "Đã xong", count: tabCounts.RESOLVED },
    { key: "MINE", label: "Của tôi", count: tabCounts.MINE },
  ];

  const emptyMessageByTab: Record<InboxFilterTab, string> = {
    ALL: "Chưa có cuộc hội thoại nào",
    UNREAD: "Không có tin nhắn chưa đọc",
    OPEN: "Không có hội thoại nào đang mở",
    RESOLVED: "Chưa có hội thoại nào đã xử lý xong",
    MINE: "Bạn chưa nhận phụ trách hội thoại nào",
  };

  return (
    <div className="flex h-full w-[360px] shrink-0 flex-col border-r border-slate-200 bg-white">
      {/* Header cột trái */}
      <div className="space-y-2.5 border-b border-slate-200 p-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Tổng đài Chat CSKH
            </h2>
          </div>
          <Button
            type="primary"
            size="small"
            icon={<AddCommentIcon sx={{ fontSize: 15 }} />}
            onClick={onOpenNewChatModal}
          >
            Nhắn KH mới
          </Button>
        </div>

        <Input
          allowClear
          prefix={<SearchIcon sx={{ fontSize: 18, color: "text.secondary" }} />}
          placeholder="Tìm Mã KH (VD: 120045), tên, SĐT..."
          value={searchKeyword}
          onChange={(e) => setSearchKeyword(e.target.value)}
        />

        {/* Bộ lọc dạng pill hiển thị trọn vẹn chữ + số đếm trực tiếp */}
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {filterItems.map((tab) => {
            const active = filterTab === tab.key;
            const isUnreadAlert = tab.key === "UNREAD" && tab.count > 0;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterTab(tab.key)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  active
                    ? "bg-sky-600 text-white shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0 text-[10.5px] font-bold leading-4 ${
                    active
                      ? "bg-white/25 text-white"
                      : isUnreadAlert
                        ? "bg-red-500 text-white"
                        : "bg-slate-200/90 text-slate-600"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Danh sách hội thoại */}
      <div className="flex-1 overflow-y-auto">
        {searching || (streamLoading && baseList.length === 0) ? (
          <div className="flex h-48 items-center justify-center">
            <Spin description="Đang đồng bộ hội thoại..." />
          </div>
        ) : displayedList.length === 0 ? (
          <div className="p-6">
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                searchResults !== null && baseList.length === 0
                  ? "Không tìm thấy khách hàng khớp từ khóa"
                  : emptyMessageByTab[filterTab]
              }
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {displayedList.map((conv) => {
              const isSelected = selectedCustomerCode === conv.customer_code;
              const unread = conv.unread_admin_count ?? 0;
              const info = conv.customer_info;
              const isWaterCut = info?.is_water_cut === 1;
              const isResolved = conv.status === "RESOLVED";
              const timeStr = conv.last_message_at
                ? dayjs(conv.last_message_at).format("HH:mm DD/MM")
                : "";

              return (
                <button
                  type="button"
                  key={conv.customer_code}
                  onClick={() => onSelectConversation(conv)}
                  className={`flex w-full items-start gap-3 px-3.5 py-3 text-left transition cursor-pointer ${
                    isSelected
                      ? "bg-sky-50/90 border-l-4 border-l-sky-600"
                      : unread > 0
                        ? "bg-amber-50/30 hover:bg-slate-50"
                        : "hover:bg-slate-50"
                  }`}
                >
                  <Badge count={unread} size="small" offset={[-2, 2]}>
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                        isWaterCut
                          ? "bg-red-100 text-red-600"
                          : isResolved
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-sky-100 text-sky-700"
                      }`}
                    >
                      {isResolved ? (
                        <CheckCircleOutlineIcon sx={{ fontSize: 20 }} />
                      ) : (
                        <WaterDropIcon sx={{ fontSize: 20 }} />
                      )}
                    </div>
                  </Badge>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`truncate text-sm ${
                          unread > 0
                            ? "font-bold text-slate-950"
                            : "font-semibold text-slate-800"
                        }`}
                      >
                        {info?.name || `KH ${conv.customer_code}`}
                      </span>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {timeStr}
                      </span>
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                      <Tag
                        color="blue"
                        className="!m-0 !px-1.5 !py-0 font-mono text-[10.5px]"
                      >
                        {conv.customer_code}
                      </Tag>
                      {isWaterCut && (
                        <Tag
                          color="error"
                          className="!m-0 !px-1.5 !py-0 text-[10px]"
                        >
                          Cắt nước
                        </Tag>
                      )}
                      {isResolved && (
                        <Tag
                          color="success"
                          className="!m-0 !px-1.5 !py-0 text-[10px]"
                        >
                          Đã xử lý
                        </Tag>
                      )}
                      {conv.assigned_staff_name && (
                        <span className="truncate text-[10.5px] text-slate-400">
                          • NV: {conv.assigned_staff_name}
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-1 truncate text-xs ${
                        unread > 0
                          ? "font-semibold text-slate-900"
                          : "text-slate-500"
                      }`}
                    >
                      {conv.last_message?.preview_text ||
                        "Chưa có tin nhắn — nhấn để bắt đầu hỗ trợ"}
                    </p>
                  </div>
                </button>
              );
            })}

            {searchResults === null &&
              streamConversations.length >= pageLimit && (
                <div className="p-3 text-center">
                  <Button
                    size="small"
                    onClick={() => setPageLimit((p) => p + PAGE_STEP)}
                  >
                    Tải thêm 50 hội thoại trước đó
                  </Button>
                </div>
              )}
          </div>
        )}
      </div>
    </div>
  );
}
