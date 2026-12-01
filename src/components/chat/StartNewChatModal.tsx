"use client";

import { useState, useEffect } from "react";
import { Modal, Input, List, Tag, Button, Empty, Spin } from "antd";
import SearchIcon from "@mui/icons-material/Search";
import WaterDropIcon from "@mui/icons-material/WaterDrop";
import ChatIcon from "@mui/icons-material/Chat";
import { adminChatService } from "@/services/chat";
import type { ChatConversation } from "@/types";

interface StartNewChatModalProps {
  open: boolean;
  onClose: () => void;
  onSelectCustomer: (conversation: ChatConversation) => void;
}

export default function StartNewChatModal({
  open,
  onClose,
  onSelectCustomer,
}: StartNewChatModalProps) {
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<ChatConversation[]>([]);

  useEffect(() => {
    if (!open) {
      setKeyword("");
      setResults([]);
      return;
    }
    const q = keyword.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await adminChatService.searchOrListConversations({
          keyword: q,
          limit: 15,
        });
        setResults(res.data?.data ?? []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [keyword, open]);

  return (
    <Modal
      title="Bắt đầu hội thoại hỗ trợ khách hàng"
      open={open}
      onCancel={onClose}
      footer={null}
      width={560}
      destroyOnHidden
    >
      <div className="space-y-3 pt-2">
        <Input
          size="large"
          allowClear
          autoFocus
          prefix={<SearchIcon sx={{ fontSize: 20, color: "text.secondary" }} />}
          placeholder="Nhập Mã khách hàng (DigiCode, VD: 120045) hoặc Tên khách hàng..."
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />

        <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/50 p-2">
          {loading ? (
            <div className="flex h-36 items-center justify-center">
              <Spin description="Đang tra cứu danh bạ cấp nước..." />
            </div>
          ) : keyword.trim().length < 2 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Nhập tối thiểu 2 ký tự để tìm kiếm khách hàng từ cơ sở dữ liệu Cấp nước.
            </div>
          ) : results.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="Không tìm thấy khách hàng phù hợp"
            />
          ) : (
            <List
              dataSource={results}
              renderItem={(item) => {
                const info = item.customer_info;
                const isWaterCut = info?.is_water_cut === 1;
                return (
                  <List.Item
                    className="!px-3 !py-2.5 rounded-lg hover:bg-white transition cursor-pointer"
                    onClick={() => {
                      onSelectCustomer(item);
                      onClose();
                    }}
                    actions={[
                      <Button
                        key="chat"
                        type="primary"
                        size="small"
                        icon={<ChatIcon sx={{ fontSize: 15 }} />}
                      >
                        Nhắn tin
                      </Button>,
                    ]}
                  >
                    <List.Item.Meta
                      avatar={
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-100 text-sky-700">
                          <WaterDropIcon sx={{ fontSize: 20 }} />
                        </div>
                      }
                      title={
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900">
                            {info?.name || `Khách hàng ${item.customer_code}`}
                          </span>
                          <Tag color="blue" className="!m-0 font-mono">
                            {item.customer_code}
                          </Tag>
                          {isWaterCut && (
                            <Tag color="error" className="!m-0">
                              Đang cắt nước
                            </Tag>
                          )}
                        </div>
                      }
                      description={
                        <div className="text-xs text-slate-500">
                          {info?.phone ? `SĐT: ${info.phone} • ` : ""}
                          {info?.address || "Chưa cập nhật địa chỉ"}
                        </div>
                      }
                    />
                  </List.Item>
                );
              }}
            />
          )}
        </div>
      </div>
    </Modal>
  );
}
