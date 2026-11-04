"use client";

import { useState, useEffect, useCallback, Suspense, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Box, Typography, Paper, TextField, InputAdornment, Button } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import DownloadIcon from "@mui/icons-material/Download";
import WaterDropIcon from "@mui/icons-material/WaterDrop";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import QrCodeIcon from "@mui/icons-material/QrCode";
import SendIcon from "@mui/icons-material/Send";
import { Table, DatePicker, Select, Tag, Modal, message, App } from "antd";
import type { TablePaginationConfig } from "antd/es/table";
import useSWR from "swr";
import dayjs from "dayjs";
import { invoiceService } from "@/services/invoice";
import { roadService } from "@/services/road";
import type { AdminInvoice, Road } from "@/types";

const STATUS_OPTIONS = [
  { label: "Tất cả trạng thái", value: "" },
  { label: "Chưa thanh toán", value: 1 },
  { label: "Đã thanh toán", value: 2 },
];

function InvoicesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { modal, message: appMessage } = App.useApp();
  const [pagination, setPagination] = useState({ page: 1, size: 10 });
  const [yearMonth, setYearMonth] = useState<string | null>(null);
  const paymentStatus = 1;
  const [remindStatus, setRemindStatus] = useState<number | null>(null);
  const [keyword, setKeyword] = useState("");
  const [debounced, setDebounced] = useState({
    keyword: "",
  });
  const [roadId, setRoadId] = useState<number | null>(null);
  const [invoiceNotifyStatus, setInvoiceNotifyStatus] = useState<number | null>(null);
  const [paymentNotifyStatus, setPaymentNotifyStatus] = useState<number | null>(null);
  const [invStatus, setInvStatus] = useState<number | null>(null);

  // Đọc token sau hydration (tránh SSR mismatch với localStorage)
  const [tokenReady, setTokenReady] = useState(false);
  useEffect(() => {
    if (typeof window !== "undefined" && !!localStorage.getItem("accessToken")) {
      setTokenReady(true);
    }
  }, []);

  // Fetch danh sách tuyến đường cho dropdown bộ lọc — chỉ khi đã có token
  const { data: roadsData, error: roadsError } = useSWR(
    tokenReady ? "roads-select" : null,
    async () => {
      const res = await roadService.getAll();
      return res.data?.data ?? [];
    },
    { revalidateOnFocus: false }
  );
  if (roadsError) console.error("[Roads] Lỗi fetch tuyến đường:", roadsError);
  const roads: Road[] = roadsData ?? [];

  // Map roadId → roadName để join nhanh khi render bảng
  const roadMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const r of roads) map.set(r.id, r.name);
    return map;
  }, [roads]);

  const [isSendingReminder, setIsSendingReminder] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [isSendingOverdue, setIsSendingOverdue] = useState(false);
  const [waterCutoffModal, setWaterCutoffModal] = useState<{ open: boolean; record: AdminInvoice | null }>({
    open: false,
    record: null,
  });
  const [cutoffEmployeeName, setCutoffEmployeeName] = useState("");
  const [cutoffEmployeePhone, setCutoffEmployeePhone] = useState("");
  const [isSendingCutoff, setIsSendingCutoff] = useState(false);
  const [isSendingInvoiceNotify, setIsSendingInvoiceNotify] = useState(false);
  const [isSendingPaymentNotify, setIsSendingPaymentNotify] = useState(false);
  const [qrModal, setQrModal] = useState<{
    open: boolean;
    qrContent: string | null;     // Base64 thuần
    qrIdentify: string | null;
    expiredDate: string | null;   // Format gốc từ BE: "DDMMYYYYHHmmss"
    totalAmount: number | null;
    periods: string[];
    customerName: string;
  }>({
    open: false,
    qrContent: null,
    qrIdentify: null,
    expiredDate: null,
    totalAmount: null,
    periods: [],
    customerName: "",
  });
  const [isLoadingQr, setIsLoadingQr] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced({ keyword: keyword.trim() });
      setPagination((p) => ({ ...p, page: 1 }));
    }, 400);
    return () => clearTimeout(t);
  }, [keyword]);

  // Reset selection khi đổi trang hoặc filter
  useEffect(() => {
    setSelectedRowKeys([]);
  }, [pagination.page, yearMonth, paymentStatus, remindStatus, debounced.keyword, roadId, invoiceNotifyStatus, paymentNotifyStatus, invStatus]);

  const fetcher = useCallback(() => {
    const params: Record<string, unknown> = {
      page: pagination.page,  // Spring đã cấu hình one-indexed-parameters: true
      size: pagination.size,
    };
    if (yearMonth) params.yearMonth = yearMonth;
    if (paymentStatus !== null) params.paymentStatus = paymentStatus;
    if (remindStatus !== null) params.remindStatus = remindStatus;
    if (debounced.keyword) params.digiCode = debounced.keyword; // backend extracts keyword from digiCode
    if (roadId !== null) params.roadId = roadId;
    if (invoiceNotifyStatus !== null) params.invoiceNotifyStatus = invoiceNotifyStatus;
      if (paymentNotifyStatus !== null) params.paymentNotifyStatus = paymentNotifyStatus;
      if (invStatus !== null) params.invStatus = invStatus;
    if (paymentNotifyStatus !== null) params.paymentNotifyStatus = paymentNotifyStatus;
    if (invStatus !== null) params.invStatus = invStatus;

    return invoiceService.getAll(params);
  }, [pagination.page, pagination.size, yearMonth, paymentStatus, remindStatus, debounced.keyword, roadId, invoiceNotifyStatus, paymentNotifyStatus, invStatus]);

  const { data, isLoading, mutate } = useSWR(
    yearMonth ? ["invoices", pagination.page, pagination.size, yearMonth, paymentStatus, remindStatus, debounced.keyword, roadId, invoiceNotifyStatus, paymentNotifyStatus, invStatus] : null,
    fetcher
  );

  const meta = data?.data?.data?.meta;
  const invoices = data?.data?.data?.result ?? [];

  const handleTableChange = (config: TablePaginationConfig) => {
    setPagination({
      page: config.current ?? 1,
      size: config.pageSize ?? 10,
    });
  };

  const handleMonthChange = (date: any) => {
    setYearMonth(date ? date.format("YYYYMM") : null);
    setPagination((p) => ({ ...p, page: 1 }));
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
  };

  const formatYearMonth = (ym: string) => {
    if (!ym || ym.length !== 6) return ym;
    return `${ym.substring(4, 6)}/${ym.substring(0, 4)}`;
  };

  const handleSendReminder = () => {
    if (!yearMonth) return;
    modal.confirm({
      title: "Gửi nhắc nợ toàn bộ",
      content: `Bạn có chắc chắn muốn gửi thông báo nhắc nợ cho TẤT CẢ khách hàng chưa thanh toán trong kỳ ${formatYearMonth(yearMonth)}?`,
      okText: "Gửi ngay",
      cancelText: "Hủy",
      onOk: async () => {
        try {
          setIsSendingReminder(true);
          const res = await invoiceService.sendDebtReminder(yearMonth);
          if (res.data.data) {
             appMessage.success(`Gửi thành công: Đã gửi ${res.data.data.sentCount} thông báo.`);
          } else {
             appMessage.success("Đã hoàn tất gửi nhắc nợ.");
          }
        } catch (error: any) {
          appMessage.error("Có lỗi xảy ra khi gửi thông báo: " + error.message);
        } finally {
          setIsSendingReminder(false);
        }
      },
    });
  };

  const handleSelectedReminder = () => {
    if (selectedRowKeys.length === 0) return;
    modal.confirm({
      title: "Gửi nhắc nợ mục đã chọn",
      content: `Bạn có chắc chắn muốn gửi thông báo nhắc nợ cho ${selectedRowKeys.length} khách hàng đã chọn?`,
      okText: "Gửi ngay",
      cancelText: "Hủy",
      onOk: async () => {
        try {
          setIsSendingReminder(true);
          let successCount = 0;
          
          // Vì BE chỉ nhận 1 ID mỗi lần gọi, ta thực hiện gọi lần lượt
          for (const id of selectedRowKeys) {
            const invoice = invoices.find((inv: AdminInvoice) => inv.id === id);
            if (invoice) {
              try {
                const res = await invoiceService.sendDebtReminder(invoice.yearMonth, invoice.id);
                if (res.data.data && res.data.data.sentCount > 0) {
                  successCount++;
                }
              } catch (e) {
                console.error(`Lỗi gửi cho ID ${String(id)}`, e);
              }
            }
          }
          
          appMessage.success(`Đã gửi thành công ${successCount}/${selectedRowKeys.length} thông báo.`);
          setSelectedRowKeys([]);
        } catch (error: any) {
          appMessage.error("Có lỗi xảy ra khi gửi thông báo.");
        } finally {
          setIsSendingReminder(false);
        }
      },
    });
  };

  const handleExport = async () => {
    if (!yearMonth) {
      appMessage.warning("Vui lòng chọn kỳ hóa đơn trước khi xuất file.");
      return;
    }
    try {
      setIsExporting(true);
      // Gọi API lấy toàn bộ dữ liệu theo bộ lọc hiện tại
      const params: Record<string, unknown> = {
        page: 1,
        size: 99999,
        yearMonth,
      };
      if (paymentStatus !== null) params.paymentStatus = paymentStatus;
      if (remindStatus !== null) params.remindStatus = remindStatus;
      if (debounced.keyword) params.digiCode = debounced.keyword;
      if (roadId !== null) params.roadId = roadId;
      if (invoiceNotifyStatus !== null) params.invoiceNotifyStatus = invoiceNotifyStatus;

      const res = await invoiceService.getAll(params);
      const rows: AdminInvoice[] = res.data.data.result ?? [];

      if (rows.length === 0) {
        appMessage.info("Không có dữ liệu để xuất.");
        return;
      }

      // Tạo nội dung CSV
      const PAYMENT_LABEL: Record<number, string> = { 1: "Chưa thanh toán", 2: "Đã thanh toán" };
      const headers = ["STT", "Mã KH", "Tên khách hàng", "Kỳ hóa đơn", "Số hóa đơn", "Tuyến đường", "Tổng tiền (VNĐ)", "Trạng thái", "Nhắc nợ", "TB hóa đơn"];
      const csvData = rows.map((row, idx) => [
        idx + 1,
        row.digiCode,
        row.customerName,
        `${String(row.yearMonth).substring(4, 6)}/${String(row.yearMonth).substring(0, 4)}`,
        row.blankNo ?? "",
        row.roadId ? (roadMap.get(row.roadId) ?? "") : "",
        row.totalAmount,
        PAYMENT_LABEL[row.paymentStatus] ?? "",
        row.isReminded ? "Đã nhắc" : "Chưa nhắc",
        row.isInvoiceNotified ? "Đã gửi" : "Chưa gửi",
      ]);

      const csvContent = [headers, ...csvData]
        .map((row) =>
          row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
        )
        .join("\n");

      // Thêm BOM để Excel mở đúng tiếng Việt
      const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const ym = `${String(yearMonth).substring(4, 6)}-${String(yearMonth).substring(0, 4)}`;
      link.href = url;
      link.download = `hoa-don-${ym}.csv`;
      link.click();
      URL.revokeObjectURL(url);

      appMessage.success(`Xuất thành công ${rows.length} hóa đơn.`);
    } catch (error: any) {
      appMessage.error("Xuất file thất bại: " + error.message);
    } finally {
      setIsExporting(false);
    }
  };

  const handleSendSingleReminder = (record: AdminInvoice) => {
    modal.confirm({
      title: "Gửi nhắc nợ",
      content: `Bạn có chắc chắn muốn gửi thông báo nhắc nợ cho khách hàng ${record.customerName}?`,
      okText: "Gửi ngay",
      cancelText: "Hủy",
      onOk: async () => {
        try {
          setIsSendingReminder(true);
          const res = await invoiceService.sendDebtReminder(record.yearMonth, record.id);
          if (res.data.data && res.data.data.sentCount > 0) {
             appMessage.success(`Đã gửi thông báo nhắc nợ cho ${record.customerName}.`);
          } else {
             appMessage.info("Không gửi được thông báo hoặc khách hàng này đã đóng tiền/không có thiết bị.");
          }
        } catch (error: any) {
          appMessage.error("Có lỗi xảy ra khi gửi thông báo: " + error.message);
        } finally {
          setIsSendingReminder(false);
        }
      },
    });
  };

  // ── Quá hạn thanh toán ──
  const handleSendOverdueAll = () => {
    if (!yearMonth) return;
    modal.confirm({
      title: "Gửi thông báo quá hạn toàn bộ",
      content: `Gửi thông báo quá hạn thanh toán cho TẤT CẢ khách hàng chưa thanh toán trong kỳ ${formatYearMonth(yearMonth)}?`,
      okText: "Gửi ngay",
      cancelText: "Hủy",
      onOk: async () => {
        try {
          setIsSendingOverdue(true);
          const res = await invoiceService.sendOverdueReminder(yearMonth);
          if (res.data.data) {
            appMessage.success(`Gửi thành công: ${res.data.data.sentCount} thông báo, bỏ qua ${res.data.data.skipCount}.`);
          } else {
            appMessage.success("Đã hoàn tất gửi thông báo quá hạn.");
          }
        } catch (error: any) {
          appMessage.error("Có lỗi xảy ra: " + error.message);
        } finally {
          setIsSendingOverdue(false);
        }
      },
    });
  };

  const handleSendOverdueSelected = () => {
    if (selectedRowKeys.length === 0) return;
    modal.confirm({
      title: "Gửi thông báo quá hạn mục đã chọn",
      content: `Gửi thông báo quá hạn cho ${selectedRowKeys.length} khách hàng đã chọn?`,
      okText: "Gửi ngay",
      cancelText: "Hủy",
      onOk: async () => {
        try {
          setIsSendingOverdue(true);
          let successCount = 0;
          for (const id of selectedRowKeys) {
            const invoice = invoices.find((inv: AdminInvoice) => inv.id === id);
            if (invoice) {
              try {
                const res = await invoiceService.sendOverdueReminder(invoice.yearMonth, invoice.id);
                if (res.data.data && res.data.data.sentCount > 0) successCount++;
              } catch (e) {
                console.error(`Lỗi gửi quá hạn cho ID ${String(id)}`, e);
              }
            }
          }
          appMessage.success(`Đã gửi thành công ${successCount}/${selectedRowKeys.length} thông báo quá hạn.`);
          setSelectedRowKeys([]);
        } catch (error: any) {
          appMessage.error("Có lỗi xảy ra khi gửi thông báo.");
        } finally {
          setIsSendingOverdue(false);
        }
      },
    });
  };

  const handleSendOverdueSingle = (record: AdminInvoice) => {
    modal.confirm({
      title: "Gửi thông báo quá hạn",
      content: `Gửi thông báo quá hạn thanh toán cho khách hàng ${record.customerName}?`,
      okText: "Gửi ngay",
      cancelText: "Hủy",
      onOk: async () => {
        try {
          setIsSendingOverdue(true);
          const res = await invoiceService.sendOverdueReminder(record.yearMonth, record.id);
          if (res.data.data && res.data.data.sentCount > 0) {
            appMessage.success(`Đã gửi thông báo quá hạn cho ${record.customerName}.`);
          } else {
            appMessage.info("Không gửi được hoặc khách hàng đã thanh toán.");
          }
        } catch (error: any) {
          appMessage.error("Có lỗi xảy ra: " + error.message);
        } finally {
          setIsSendingOverdue(false);
        }
      },
    });
  };

  // ── Cúp nước ──
  const handleOpenWaterCutoff = (record: AdminInvoice) => {
    setCutoffEmployeeName("");
    setCutoffEmployeePhone("");
    setWaterCutoffModal({ open: true, record });
  };

  const handleSendWaterCutoff = async () => {
    const record = waterCutoffModal.record;
    if (!record) return;
    try {
      setIsSendingCutoff(true);
      const res = await invoiceService.sendWaterCutoff(
        record.id,
        cutoffEmployeeName.trim() || undefined,
        cutoffEmployeePhone.trim() || undefined,
      );
      if (res.data.data) {
        appMessage.success(`Đã gửi thông báo cúp nước cho ${record.customerName}.`);
      } else {
        appMessage.info("Không gửi được thông báo cúp nước.");
      }
    } catch (error: any) {
      appMessage.error("Có lỗi xảy ra: " + error.message);
    } finally {
      setIsSendingCutoff(false);
      setWaterCutoffModal({ open: false, record: null });
    }
  };

  const handleSendWaterCutoffSelected = async () => {
    const selected = invoices.filter((inv) => selectedRowKeys.includes(inv.id));
    if (selected.length === 0) return;

    Modal.confirm({
      title: `Gửi thông báo cúp nước cho ${selected.length} hóa đơn đã chọn?`,
      content: (
        <Box sx={{ mt: 2 }}>
          <Box sx={{ mb: 2 }}>
            <TextField
              size="small"
              label="Tên nhân viên"
              value={cutoffEmployeeName}
              onChange={(e) => setCutoffEmployeeName(e.target.value)}
              fullWidth
              sx={{ mb: 1 }}
            />
            <TextField
              size="small"
              label="SĐT nhân viên"
              value={cutoffEmployeePhone}
              onChange={(e) => setCutoffEmployeePhone(e.target.value)}
              fullWidth
            />
          </Box>
        </Box>
      ),
      onOk: async () => {
        setIsSendingCutoff(true);
        let sent = 0;
        let failed = 0;
        for (const inv of selected) {
          try {
            const res = await invoiceService.sendWaterCutoff(
              inv.id,
              cutoffEmployeeName.trim() || undefined,
              cutoffEmployeePhone.trim() || undefined,
            );
            if (res.data.data) sent++;
            else failed++;
          } catch {
            failed++;
          }
        }
        setIsSendingCutoff(false);
        setSelectedRowKeys([]);
        if (failed === 0) {
          appMessage.success(`Đã gửi cúp nước cho ${sent} hóa đơn.`);
        } else {
          appMessage.warning(`Thành công: ${sent}, thất bại: ${failed}.`);
        }
        mutate();
      },
    });
  };

  // ── Gửi thông báo hóa đơn ──
  const handleSendInvoiceNotification = () => {
    if (selectedRowKeys.length === 0) return;
    modal.confirm({
      title: "Gửi thông báo hóa đơn",
      content: `Gửi thông báo hóa đơn cho ${selectedRowKeys.length} hóa đơn đã chọn?`,
      okText: "Gửi ngay",
      cancelText: "Hủy",
      onOk: async () => {
        try {
          setIsSendingInvoiceNotify(true);
          const ids = selectedRowKeys.map((k) => Number(k));
          const res = await invoiceService.sendInvoiceNotification(ids);
          const result = res.data.data;
          appMessage.success(`Gửi thành công ${result.sentCount} thông báo, bỏ qua ${result.skipCount}.`);
          setSelectedRowKeys([]);
          mutate();
        } catch (error: any) {
          appMessage.error("Có lỗi xảy ra khi gửi thông báo: " + error.message);
        } finally {
          setIsSendingInvoiceNotify(false);
        }
      },
    });
  };

  // ── Gửi thông báo xác nhận thanh toán ──
  const handleSendPaymentNotification = () => {
    const paidSelected = selectedRowKeys.filter((k) => {
      const inv = invoices.find((i: AdminInvoice) => i.id === k);
      return inv && inv.paymentStatus === 2;
    });
    if (paidSelected.length === 0) return;
    modal.confirm({
      title: "Gửi thông báo thanh toán",
      content: `Gửi thông báo xác nhận thanh toán cho ${paidSelected.length} hóa đơn đã chọn?`,
      okText: "Gửi ngay",
      cancelText: "Hủy",
      onOk: async () => {
        try {
          setIsSendingPaymentNotify(true);
          const ids = paidSelected.map((k) => Number(k));
          const res = await invoiceService.sendPaymentNotification(ids);
          const result = res.data.data;
          const msg = result.skipCount > 0
            ? `Đã gửi ${result.sentCount}, bỏ qua ${result.skipCount} đã gửi trước đó`
            : `Đã gửi ${result.sentCount} thông báo`;
          appMessage.success(msg);
          setSelectedRowKeys([]);
          mutate();
        } catch (error: any) {
          appMessage.error("Có lỗi xảy ra khi gửi thông báo: " + error.message);
        } finally {
          setIsSendingPaymentNotify(false);
        }
      },
    });
  };

  // ── Payoo QR Thanh toán ──
  const parseExpiredDate = (raw: string): string => {
    // Format BE: DDMMYYYYHHmmss → "HH:mm ngày DD/MM/YYYY"
    if (!raw || raw.length < 14) return raw;
    const dd = raw.slice(0, 2);
    const mm = raw.slice(2, 4);
    const yyyy = raw.slice(4, 8);
    const HH = raw.slice(8, 10);
    const mi = raw.slice(10, 12);
    return `${HH}:${mi} ngày ${dd}/${mm}/${yyyy}`;
  };

  const handleShowQr = async (record: AdminInvoice) => {
    if (!record.customerId) {
      appMessage.error("Không tìm thấy customerId cho hóa đơn này.");
      return;
    }
    setQrModal({
      open: true,
      qrContent: null,
      qrIdentify: null,
      expiredDate: null,
      totalAmount: null,
      periods: [],
      customerName: record.customerName,
    });
    setIsLoadingQr(true);
    try {
      const res = await invoiceService.getQrCode({
        customerId: record.customerId,
        monthInvoiceIds: [record.id],
      });
      const qr = res.data?.data;
      if (!qr?.qrContent) throw new Error("Không nhận được dữ liệu QR từ máy chủ.");
      setQrModal((prev) => ({
        ...prev,
        qrContent: qr.qrContent,
        qrIdentify: qr.qrIdentify,
        expiredDate: qr.expiredDate,
        totalAmount: qr.totalAmount,
        periods: qr.periods ?? [],
      }));
    } catch (error: any) {
      const serverMsg: string = error?.response?.data?.message ?? error?.message ?? "Unknown error";
      const isAlreadyPaid = error?.response?.status === 400 && serverMsg.includes("đã được thanh toán");

      if (isAlreadyPaid) {
        appMessage.warning("Hóa đơn này vừa được thanh toán. Danh sách sẽ được cập nhật lại.");
        mutate(); // refresh bảng để sync trạng thái mới từ BE
      } else {
        appMessage.error("Lỗi sinh mã QR: " + serverMsg);
      }
      setQrModal({ open: false, qrContent: null, qrIdentify: null, expiredDate: null, totalAmount: null, periods: [], customerName: "" });
    } finally {
      setIsLoadingQr(false);
    }
  };

  const closeQrModal = () => {
    setQrModal({ open: false, qrContent: null, qrIdentify: null, expiredDate: null, totalAmount: null, periods: [], customerName: "" });
  };

  const rowSelection = {
    selectedRowKeys,
    onChange: (keys: React.Key[]) => setSelectedRowKeys(keys),
    getCheckboxProps: (record: AdminInvoice) => ({
      // Chỉ disable hóa đơn thay thế; hóa đơn đã thanh toán vẫn chọn được để gửi TB thanh toán
      disabled: record.hasReplacement === true,
    }),
  };


  const columns = [
    {
      title: "STT",
      key: "stt",
      width: 60,
      render: (_: any, __: any, index: number) =>
        (pagination.page - 1) * pagination.size + index + 1,
    },
    {
      title: "Mã KH",
      dataIndex: "digiCode",
      key: "digiCode",
      width: 140,
      render: (v: string) => <Typography variant="body2" fontWeight={500}>{v}</Typography>,
    },
    {
      title: "Khách hàng",
      dataIndex: "customerName",
      key: "customerName",
      width: 200,
    },
    {
      title: "Kỳ hóa đơn",
      dataIndex: "yearMonth",
      key: "yearMonth",
      width: 120,
      render: (v: string) => formatYearMonth(v),
    },
    {
      title: "Số hóa đơn",
      dataIndex: "blankNo",
      key: "blankNo",
      width: 180,
      render: (v: string | null) => v || <Typography variant="caption" color="text.secondary">—</Typography>,
    },

    {
      title: "Tổng tiền",
      dataIndex: "totalAmount",
      key: "totalAmount",
      width: 140,
      render: (v: number) => <Typography variant="body2" fontWeight={600} color="primary">{formatCurrency(v)}</Typography>,
    },
    {
      title: "Trạng thái",
      dataIndex: "paymentStatus",
      key: "paymentStatus",
      width: 140,
      render: (v: number) => {
        if (v === 1) return <Tag color="gold">Chưa thanh toán</Tag>;
        if (v === 2) return <Tag color="green">Đã thanh toán</Tag>;
        return <Tag>Không xác định</Tag>;
      },
    },
    {
      title: "TB hóa đơn",
      dataIndex: "isInvoiceNotified",
      key: "isInvoiceNotified",
      width: 110,
      render: (v: boolean) => v
        ? <Tag color="blue">Đã gửi</Tag>
        : <Tag color="default">Chưa gửi</Tag>,
    },

    {
      title: "Hành động",
      key: "action",
      width: 320,
      render: (_: any, record: AdminInvoice) => {
        const isDeadInvoice = record.invStatus === 6 || record.invStatus === 7 || record.invStatus === 8;
        const unpaid = record.paymentStatus === 1 && !isDeadInvoice;
        const paid = record.paymentStatus === 2 && !isDeadInvoice;

        const qrButton = record.customerId ? (
          <Button
            key="qr"
            variant="outlined"
            color="info"
            size="small"
            startIcon={<QrCodeIcon />}
            onClick={() => handleShowQr(record)}
          >
            QR Payoo
          </Button>
        ) : null;

        let actions: React.ReactNode = null;

        if (unpaid) {
          if (remindStatus === 0) {
            actions = (
              <Button
                key="remind"
                variant="outlined"
                color="warning"
                size="small"
                startIcon={<NotificationsActiveIcon />}
                onClick={() => handleSendSingleReminder(record)}
                disabled={isSendingReminder}
              >
                Nhắc nợ
              </Button>
            );
          } else if (remindStatus === 1) {
            actions = (
              <>
                <Button
                  key="remind_again"
                  variant="outlined"
                  color="success"
                  size="small"
                  startIcon={<NotificationsActiveIcon />}
                  onClick={() => handleSendSingleReminder(record)}
                  disabled={isSendingReminder}
                >
                  Nhắc lại
                </Button>
                <Button
                  key="overdue"
                  variant="outlined"
                  color="error"
                  size="small"
                  startIcon={<WarningAmberIcon />}
                  onClick={() => handleSendOverdueSingle(record)}
                  disabled={isSendingOverdue}
                >
                  Quá hạn
                </Button>
              </>
            );
          } else if (remindStatus === 2) {
            actions = (
              <Button
                key="cutoff"
                variant="outlined"
                color="error"
                size="small"
                startIcon={<WaterDropIcon />}
                onClick={() => handleOpenWaterCutoff(record)}
                disabled={isSendingCutoff}
              >
                Cúp nước
              </Button>
            );
          } else if (remindStatus === null) {
            if (record.isWaterCutoff) {
              actions = null;
            } else if (record.isOverdue) {
              actions = (
                <Button
                  key="cutoff"
                  variant="outlined"
                  color="error"
                  size="small"
                  startIcon={<WaterDropIcon />}
                  onClick={() => handleOpenWaterCutoff(record)}
                  disabled={isSendingCutoff}
                >
                  Cúp nước
                </Button>
              );
            } else if (record.isReminded) {
              actions = (
                <>
                  <Button
                    key="remind_again"
                    variant="outlined"
                    color="success"
                    size="small"
                    startIcon={<NotificationsActiveIcon />}
                    onClick={() => handleSendSingleReminder(record)}
                    disabled={isSendingReminder}
                  >
                    Nhắc lại
                  </Button>
                  <Button
                    key="overdue"
                    variant="outlined"
                    color="error"
                    size="small"
                    startIcon={<WarningAmberIcon />}
                    onClick={() => handleSendOverdueSingle(record)}
                    disabled={isSendingOverdue}
                  >
                    Quá hạn
                  </Button>
                </>
              );
            } else {
              actions = (
                <Button
                  key="remind"
                  variant="outlined"
                  color="warning"
                  size="small"
                  startIcon={<NotificationsActiveIcon />}
                  onClick={() => handleSendSingleReminder(record)}
                  disabled={isSendingReminder}
                >
                  Nhắc nợ
                </Button>
              );
            }
          }
        } else if (paid) {
          // Hóa đơn đã thanh toán — chỉ hiện nút gửi TB thanh toán nếu chưa gửi
          if (!record.isPaymentNotified) {
            actions = (
              <Button
                key="payment_notify"
                variant="outlined"
                color="success"
                size="small"
                startIcon={<SendIcon />}
                onClick={() => {
                  modal.confirm({
                    title: "Gửi thông báo thanh toán",
                    content: `Gửi thông báo xác nhận thanh toán cho khách hàng ${record.customerName}?`,
                    okText: "Gửi ngay",
                    cancelText: "Hủy",
                    onOk: async () => {
                      try {
                        setIsSendingPaymentNotify(true);
                        const res = await invoiceService.sendPaymentNotification([record.id]);
                        const result = res.data.data;
                        if (result.sentCount > 0) {
                          appMessage.success(`Đã gửi thông báo thanh toán cho ${record.customerName}.`);
                        } else {
                          appMessage.info("Thông báo đã được gửi trước đó.");
                        }
                        mutate();
                      } catch (error: any) {
                        appMessage.error("Có lỗi xảy ra: " + error.message);
                      } finally {
                        setIsSendingPaymentNotify(false);
                      }
                    },
                  });
                }}
                disabled={isSendingPaymentNotify}
              >
                Gửi TB TT
              </Button>
            );
          }
        } else if (isDeadInvoice) {
           actions = <Tag color="default">{record.invStatusLabel || "Hóa đơn bị thay thế"}</Tag>;
        }

        if (!qrButton && !actions) return null;

        return (
          <Box sx={{ display: "flex", gap: 0.5, alignItems: "center", flexWrap: "wrap" }}>
            {qrButton}
            {actions}
          </Box>
        );
      },
    },
  ];

  return (
    <Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3 }}>
        <Typography variant="h5" fontWeight={700}>
          Theo dõi thu cước
        </Typography>
        <Box sx={{ display: "flex", gap: 1 }}>
          {selectedRowKeys.length > 0 && (
            <>
              {(remindStatus === null || remindStatus === 0) && (
                <Button
                  variant="contained"
                  color="info"
                  startIcon={<NotificationsActiveIcon />}
                  onClick={handleSelectedReminder}
                  disabled={isSendingReminder}
                >
                  Nhắc nợ ({selectedRowKeys.length})
                </Button>
              )}
              {remindStatus === 1 && (
                <>
                  <Button
                    variant="contained"
                    color="success"
                    startIcon={<NotificationsActiveIcon />}
                    onClick={handleSelectedReminder}
                    disabled={isSendingReminder}
                  >
                    Nhắc lại ({selectedRowKeys.length})
                  </Button>
                  <Button
                    variant="contained"
                    color="error"
                    startIcon={<WarningAmberIcon />}
                    onClick={handleSendOverdueSelected}
                    disabled={isSendingOverdue}
                  >
                    Quá hạn ({selectedRowKeys.length})
                  </Button>
                </>
              )}
              {(remindStatus === null) && (
                <Button
                  variant="contained"
                  color="error"
                  startIcon={<WarningAmberIcon />}
                  onClick={handleSendOverdueSelected}
                  disabled={isSendingOverdue}
                >
                  Quá hạn ({selectedRowKeys.length})
                </Button>
              )}
              {remindStatus === 2 && (
                <Button
                  variant="contained"
                  color="error"
                  startIcon={<WaterDropIcon />}
                  onClick={handleSendWaterCutoffSelected}
                  disabled={isSendingCutoff}
                >
                  Cúp nước ({selectedRowKeys.length})
                </Button>
              )}
              <Button
                variant="contained"
                color="secondary"
                startIcon={<SendIcon />}
                onClick={handleSendInvoiceNotification}
                disabled={isSendingInvoiceNotify}
              >
                Gửi TB hóa đơn ({selectedRowKeys.length})
              </Button>
              {(() => {
                const paidCount = selectedRowKeys.filter((k) => {
                  const inv = invoices.find((i: AdminInvoice) => i.id === k);
                  return inv && inv.paymentStatus === 2;
                }).length;
                return paidCount > 0 ? (
                  <Button
                    variant="contained"
                    color="success"
                    startIcon={<SendIcon />}
                    onClick={handleSendPaymentNotification}
                    disabled={isSendingPaymentNotify}
                  >
                    Gửi TB thanh toán ({paidCount})
                  </Button>
                ) : null;
              })()}
            </>
          )}
          {yearMonth && (
            <Button
              variant="outlined"
              color="success"
              startIcon={<DownloadIcon />}
              onClick={handleExport}
              disabled={isExporting}
            >
              {isExporting ? "Đang xuất..." : "Xuất Excel"}
            </Button>
          )}
          {paymentStatus === 1 && yearMonth && remindStatus !== 2 && remindStatus !== 3 && (
             <>
               <Button
                 variant="contained"
                 color="warning"
                 startIcon={<NotificationsActiveIcon />}
                 onClick={handleSendReminder}
                 disabled={isSendingReminder}
               >
                 {remindStatus === 1 ? "Nhắc lại toàn bộ" : "Nhắc nợ toàn bộ"}
               </Button>
               {(remindStatus === null || remindStatus === 1) && (
                 <Button
                   variant="contained"
                   color="error"
                   startIcon={<WarningAmberIcon />}
                   onClick={handleSendOverdueAll}
                   disabled={isSendingOverdue}
                 >
                   Quá hạn toàn bộ
                 </Button>
               )}
             </>
          )}
        </Box>
      </Box>

      <Paper sx={{ p: 2 }}>
        <Box sx={{ display: "flex", gap: 2, mb: 2, flexWrap: "wrap", alignItems: "center" }}>
          <TextField
            size="small"
            placeholder="Tìm theo Mã / Tên KH..."
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
            sx={{ width: 250 }}
          />
                    <DatePicker
            picker="month"
            placeholder="Chọn kỳ (Tháng/Năm)"
            format="MM/YYYY"
            onChange={handleMonthChange}
            allowClear
            style={{ width: 180 }}
          />
          <Select
            placeholder="Trạng thái nhắc nợ"
            allowClear
            style={{ width: 180 }}
            value={remindStatus ?? ""}
            onChange={(val) => {
              setRemindStatus(val !== "" && val !== null && val !== undefined ? Number(val) : null);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
            options={[
              { label: "Tất cả nhắc nợ", value: "" },
              { label: "Đã nhắc nợ", value: 1 },
              { label: "Chưa nhắc nợ", value: 0 },
              { label: "Nhắc nợ quá hạn", value: 2 },
              { label: "Cúp nước", value: 3 },
            ]}
          />
          <Select
            placeholder="Tuyến đường"
            allowClear
            showSearch
            optionFilterProp="label"
            style={{ width: 240 }}
            popupMatchSelectWidth={false}
            value={roadId ?? undefined}
            onChange={(val) => {
              setRoadId(val !== undefined && val !== null ? Number(val) : null);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
            options={roads.map((r) => ({
              label: `${String(r.type).padStart(3, "0")} - ${r.name}`,
              value: r.id,
            }))}
          />
          <Select
            placeholder="TB hóa đơn"
            allowClear
            style={{ width: 160 }}
            value={invoiceNotifyStatus ?? ""}
            onChange={(val) => {
              setInvoiceNotifyStatus(val !== "" && val !== null && val !== undefined ? Number(val) : null);
              setPagination((p) => ({ ...p, page: 1 }));
            }}
            options={[
              { label: "Tất cả TB hóa đơn", value: "" },
              { label: "Chưa gửi TB hóa đơn", value: 0 },
              { label: "Đã gửi TB hóa đơn", value: 1 },
            ]}
          />
        </Box>

        {!yearMonth ? (
          <Box sx={{ py: 10, textAlign: "center", bgcolor: "grey.50", borderRadius: 1 }}>
            <Typography color="text.secondary">
              Vui lòng chọn <strong>Kỳ hóa đơn (Tháng/Năm)</strong> để bắt đầu xem dữ liệu.
            </Typography>
          </Box>
        ) : (
          <Table
            rowKey="id"
            rowSelection={rowSelection}
            dataSource={invoices}
            columns={columns}
            loading={isLoading}
            pagination={{
              current: pagination.page,
              pageSize: pagination.size,
              total: meta?.total ?? 0,
              showSizeChanger: true,
              pageSizeOptions: [10, 20, 50, 100],
              hideOnSinglePage: false,
              showTotal: (total) => `Tổng ${total} hóa đơn`,
            }}
            onChange={handleTableChange}
            scroll={{ x: "max-content" }}
          />
        )}
      </Paper>

      {/* Modal cúp nước */}
      <Modal
        open={waterCutoffModal.open}
        title={`Gửi thông báo cúp nước - ${waterCutoffModal.record?.customerName ?? ""}`}
        okText="Gửi ngay"
        cancelText="Hủy"
        onOk={handleSendWaterCutoff}
        onCancel={() => setWaterCutoffModal({ open: false, record: null })}
        confirmLoading={isSendingCutoff}
      >
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Thông báo sẽ được gửi cho khách hàng <strong>{waterCutoffModal.record?.customerName}</strong> (Mã KH: {waterCutoffModal.record?.digiCode}).
          </Typography>
          <TextField
            label="Tên nhân viên thực hiện"
            size="small"
            value={cutoffEmployeeName}
            onChange={(e) => setCutoffEmployeeName(e.target.value)}
            placeholder="Bỏ qua để dùng mặc định"
            fullWidth
          />
          <TextField
            label="SĐT nhân viên"
            size="small"
            value={cutoffEmployeePhone}
            onChange={(e) => setCutoffEmployeePhone(e.target.value)}
            placeholder="Bỏ qua để dùng mặc định"
            fullWidth
          />
          <Typography variant="caption" color="text.secondary">
            Tên và SĐT nhân viên sẽ tự động được ẩn khi gửi cho khách hàng (VD: Nguyễn Thị Thu → N*** T*** T***).
          </Typography>
        </Box>
      </Modal>

      {/* Modal Xem QR - Payoo */}
      <Modal
        open={qrModal.open}
        title={
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <QrCodeIcon color="primary" />
            <span>Mã QR Thanh Toán Payoo</span>
          </Box>
        }
        footer={null}
        onCancel={closeQrModal}
        width={400}
        centered
      >
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", p: 2, gap: 2 }}>
          {isLoadingQr ? (
            <Box sx={{ py: 6, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
              <Typography color="text.secondary" variant="body2">Đang sinh mã QR, vui lòng chờ...</Typography>
            </Box>
          ) : qrModal.qrContent ? (
            <>
              <Box sx={{ border: "2px solid", borderColor: "primary.main", borderRadius: 2, p: 1, bgcolor: "#fff" }}>
                <img
                  src={`data:image/png;base64,${qrModal.qrContent}`}
                  alt={`Mã QR thanh toán cho KH ${qrModal.customerName}`}
                  style={{ width: 260, height: 260, display: "block", objectFit: "contain" }}
                />
              </Box>
              <Box sx={{ width: "100%", bgcolor: "grey.50", borderRadius: 2, p: 2, display: "flex", flexDirection: "column", gap: 1 }}>
                <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                  <Typography variant="caption" color="text.secondary">Khách hàng</Typography>
                  <Typography variant="body2" fontWeight={600}>{qrModal.customerName}</Typography>
                </Box>
                {qrModal.totalAmount !== null && (
                  <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                    <Typography variant="caption" color="text.secondary">Tổng tiền</Typography>
                    <Typography variant="body2" fontWeight={700} color="error.main">
                      {formatCurrency(qrModal.totalAmount)}
                    </Typography>
                  </Box>
                )}
                {qrModal.periods.length > 0 && (
                  <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                    <Typography variant="caption" color="text.secondary">Kỳ hóa đơn</Typography>
                    <Typography variant="body2">{qrModal.periods.join(", ")}</Typography>
                  </Box>
                )}
                {qrModal.qrIdentify && (
                  <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                    <Typography variant="caption" color="text.secondary">Mã giao dịch</Typography>
                    <Typography variant="body2" sx={{ fontFamily: "monospace" }}>{qrModal.qrIdentify}</Typography>
                  </Box>
                )}
                {qrModal.expiredDate && (
                  <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                    <Typography variant="caption" color="text.secondary">Hạn QR</Typography>
                    <Typography variant="body2" color="warning.main">{parseExpiredDate(qrModal.expiredDate)}</Typography>
                  </Box>
                )}
              </Box>
              <Typography variant="caption" color="text.secondary" align="center">
                Quét mã QR bằng ứng dụng ngân hàng để thanh toán
              </Typography>
            </>
          ) : (
            <Typography color="text.secondary">Không có dữ liệu QR.</Typography>
          )}
        </Box>
      </Modal>
    </Box>
  );
}

export default function InvoicesPage() {
  return (
    <App>
      <Suspense>
        <InvoicesContent />
      </Suspense>
    </App>
  );
}
