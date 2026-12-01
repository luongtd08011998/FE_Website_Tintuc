"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Alert } from "antd";
import { useFirebaseChatAuth } from "@/hooks/useFirebaseChatAuth";
import ConversationListPanel from "@/components/chat/ConversationListPanel";
import ChatWorkspacePanel from "@/components/chat/ChatWorkspacePanel";
import CustomerContextSidebar from "@/components/chat/CustomerContextSidebar";
import StartNewChatModal from "@/components/chat/StartNewChatModal";
import type { AdminInvoice, ChatConversation } from "@/types";

function AdminChatPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryCustomerCode = searchParams.get("customerCode")?.trim() || null;

  const { isReady, error, reconnect } = useFirebaseChatAuth(true);

  const [selectedCustomerCode, setSelectedCustomerCode] = useState<
    string | null
  >(queryCustomerCode);
  const [selectedConversation, setSelectedConversation] =
    useState<ChatConversation | null>(null);
  const [stagedInvoice, setStagedInvoice] = useState<AdminInvoice | null>(null);
  const [showRightSidebar, setShowRightSidebar] = useState(true);
  const [newChatModalOpen, setNewChatModalOpen] = useState(false);

  useEffect(() => {
    if (queryCustomerCode && queryCustomerCode !== selectedCustomerCode) {
      setSelectedCustomerCode(queryCustomerCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryCustomerCode]);

  const handleSelectConversation = (conv: ChatConversation) => {
    setSelectedCustomerCode(conv.customer_code);
    setSelectedConversation(conv);
    setStagedInvoice(null);
    router.replace(
      `/dashboard/chat?customerCode=${encodeURIComponent(conv.customer_code)}`,
      { scroll: false },
    );
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      {error && error !== "FORBIDDEN_CHAT" && (
        <Alert
          type="warning"
          banner
          showIcon
          title={`Kết nối đồng bộ thời gian thực đang gián đoạn (${error}). Hệ thống tự động dùng chế độ dự phòng REST.`}
          action={
            <button
              type="button"
              onClick={() => void reconnect()}
              className="text-xs font-semibold text-amber-900 underline"
            >
              Kết nối lại
            </button>
          }
        />
      )}

      {error === "FORBIDDEN_CHAT" && (
        <Alert
          type="error"
          banner
          showIcon
          title="Tài khoản của bạn chưa được cấp quyền truy cập module CHAT CSKH. Vui lòng liên hệ Quản trị viên."
        />
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Cột 1: Danh sách luồng hội thoại theo customer_code */}
        <ConversationListPanel
          isFirebaseReady={isReady}
          selectedCustomerCode={selectedCustomerCode}
          onSelectConversation={handleSelectConversation}
          onOpenNewChatModal={() => setNewChatModalOpen(true)}
        />

        {/* Cột 2: Khung hội thoại trung tâm */}
        <ChatWorkspacePanel
          customerCode={selectedCustomerCode}
          initialConversation={selectedConversation}
          isFirebaseReady={isReady}
          stagedInvoiceFromSidebar={stagedInvoice}
          onClearStagedInvoiceFromSidebar={() => setStagedInvoice(null)}
          showRightSidebar={showRightSidebar}
          onToggleRightSidebar={() => setShowRightSidebar((s) => !s)}
          onConversationSnapshotChange={(updated) =>
            setSelectedConversation(updated)
          }
        />

        {/* Cột 3: Hồ sơ khách hàng cấp nước & Hóa đơn gần đây */}
        {showRightSidebar && selectedCustomerCode && (
          <CustomerContextSidebar
            conversation={selectedConversation}
            onStageInvoiceCard={(inv) => setStagedInvoice(inv)}
          />
        )}
      </div>

      <StartNewChatModal
        open={newChatModalOpen}
        onClose={() => setNewChatModalOpen(false)}
        onSelectCustomer={handleSelectConversation}
      />
    </div>
  );
}

export default function AdminChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
          Đang khởi tạo bàn làm việc Tổng đài CSKH...
        </div>
      }
    >
      <AdminChatPageContent />
    </Suspense>
  );
}
