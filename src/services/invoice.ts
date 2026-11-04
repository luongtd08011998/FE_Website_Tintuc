import axiosInstance from "@/lib/axios";
import type { ApiResponse, PaginatedData, AdminInvoice, AdminInvoiceParams, PayooQrRequest, PayooQrResponse } from "@/types";

export const invoiceService = {
  getAll: async (params?: AdminInvoiceParams) => {
    return axiosInstance.get<ApiResponse<PaginatedData<AdminInvoice>>>("/admin/invoices", {
      params,
    });
  },

  sendDebtReminder: async (yearMonth: string, monthInvoiceId?: number) => {
    return axiosInstance.post<ApiResponse<{ sentCount: number; skipCount: number }>>("/admin/invoices/send-debt-reminder", {
      yearMonth,
      monthInvoiceId: monthInvoiceId?.toString(),
    });
  },

  sendOverdueReminder: async (yearMonth: string, monthInvoiceId?: number) => {
    return axiosInstance.post<ApiResponse<{ sentCount: number; skipCount: number }>>("/admin/invoices/send-overdue-reminder", {
      yearMonth,
      monthInvoiceId: monthInvoiceId?.toString(),
    });
  },

  sendWaterCutoff: async (monthInvoiceId: number, employeeName?: string, employeePhone?: string) => {
    return axiosInstance.post<ApiResponse<boolean>>("/admin/invoices/send-water-cutoff", {
      monthInvoiceId: monthInvoiceId.toString(),
      ...(employeeName && { employeeName }),
      ...(employeePhone && { employeePhone }),
    });
  },

  sendInvoiceNotification: async (monthInvoiceIds: number[]) => {
    return axiosInstance.post<ApiResponse<{ sentCount: number; skipCount: number }>>("/admin/invoices/send-invoice-notification", {
      monthInvoiceIds,
    });
  },

  sendPaymentNotification: async (monthInvoiceIds: number[]) => {
    return axiosInstance.post<ApiResponse<{ sentCount: number; skipCount: number }>>("/admin/invoices/send-payment-notification", {
      monthInvoiceIds,
    });
  },

  getQrCode: async (payload: PayooQrRequest) => {
    return axiosInstance.post<ApiResponse<PayooQrResponse>>("/qlkh/paybill/qr", payload);
  },
};
