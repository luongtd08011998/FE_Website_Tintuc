import axiosInstance from "@/lib/axios";
import type {
  ApiResponse,
  ChatAttachment,
  ChatConversation,
  ChatHistoryResponse,
  ChatMessage,
  ConversationStatus,
  EditChatMessagePayload,
  FirebaseCustomTokenResponse,
  SendChatMessagePayload,
  SendChatMessageResponse,
  UpdateConversationStatusPayload,
} from "@/types";

export const adminChatService = {
  getFirebaseToken: async () => {
    return axiosInstance.post<ApiResponse<FirebaseCustomTokenResponse>>(
      "/admin/chat/firebase-token",
      {},
    );
  },

  searchOrListConversations: async (params?: {
    keyword?: string;
    status?: ConversationStatus;
    limit?: number;
  }) => {
    return axiosInstance.get<ApiResponse<ChatConversation[]>>(
      "/admin/chat/conversations",
      { params },
    );
  },

  getConversationDetail: async (
    customerCode: string,
    params?: { limit?: number; before_created_at?: string },
  ) => {
    return axiosInstance.get<ApiResponse<ChatHistoryResponse>>(
      `/admin/chat/conversations/${encodeURIComponent(customerCode)}`,
      { params },
    );
  },

  uploadAttachments: async (customerCode: string, files: File[]) => {
    const formData = new FormData();
    formData.append("customer_code", customerCode);
    files.forEach((f) => formData.append("files", f));
    return axiosInstance.post<ApiResponse<ChatAttachment[]>>(
      "/admin/chat/attachments",
      formData,
      { headers: { "Content-Type": null } },
    );
  },

  sendMessage: async (
    customerCode: string,
    payload: SendChatMessagePayload,
  ) => {
    return axiosInstance.post<ApiResponse<SendChatMessageResponse>>(
      `/admin/chat/conversations/${encodeURIComponent(customerCode)}/messages`,
      payload,
      {
        headers: {
          "X-Idempotency-Key": payload.client_message_id,
        },
      },
    );
  },

  editMessage: async (
    customerCode: string,
    messageId: string,
    payload: EditChatMessagePayload,
  ) => {
    return axiosInstance.put<ApiResponse<ChatMessage>>(
      `/admin/chat/conversations/${encodeURIComponent(customerCode)}/messages/${encodeURIComponent(messageId)}`,
      payload,
    );
  },

  recallMessage: async (customerCode: string, messageId: string) => {
    return axiosInstance.delete<ApiResponse<ChatMessage>>(
      `/admin/chat/conversations/${encodeURIComponent(customerCode)}/messages/${encodeURIComponent(messageId)}`,
    );
  },

  markAsRead: async (customerCode: string) => {
    return axiosInstance.post<
      ApiResponse<{
        customer_code: string;
        marked_read_count: number;
        unread_admin_count: number;
      }>
    >(`/admin/chat/conversations/${encodeURIComponent(customerCode)}/read`, {});
  },

  updateStatus: async (
    customerCode: string,
    payload: UpdateConversationStatusPayload,
  ) => {
    return axiosInstance.put<ApiResponse<ChatConversation>>(
      `/admin/chat/conversations/${encodeURIComponent(customerCode)}/status`,
      payload,
    );
  },

  registerWebDevice: async (
    deviceToken: string,
    action: "REGISTER" | "UNREGISTER" = "REGISTER",
  ) => {
    return axiosInstance.post<ApiResponse<{ registered: boolean }>>(
      "/admin/chat/devices",
      {
        device_token: deviceToken,
        action,
        platform: "WEB",
      },
    );
  },
};
