"use client";

import { useState, useRef, useEffect } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Box,
  Typography,
  LinearProgress,
  Stack,
  MenuItem,
  IconButton,
  Chip,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Divider,
} from "@mui/material";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
import InsertDriveFileIcon from "@mui/icons-material/InsertDriveFile";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import CreateNewFolderIcon from "@mui/icons-material/CreateNewFolder";
import { App } from "antd";
import { mediaService } from "@/services/media";
import type { MediaFolder } from "@/types";
import { formatFileSize } from "@/lib/utils";

interface UploadMediaModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  currentFolderId?: number | null;
  folders?: MediaFolder[];
}

interface QueuedFileItem {
  id: string;
  file: File;
  title: string;
  /** Đường dẫn thư mục tương đối nếu chọn/kéo thả cả thư mục (VD: "KQXN" hoặc "KQXN/Thang11") */
  relativeFolderPath: string;
}

// WebKit FileSystem Entry types cho tính năng kéo thả nhiều thư mục
interface WebKitEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
}

interface WebKitFileEntry extends WebKitEntry {
  isFile: true;
  file: (
    successCallback: (file: File) => void,
    errorCallback?: (err: unknown) => void,
  ) => void;
}

interface WebKitDirectoryReader {
  readEntries: (
    successCallback: (entries: WebKitEntry[]) => void,
    errorCallback?: (err: unknown) => void,
  ) => void;
}

interface WebKitDirectoryEntry extends WebKitEntry {
  isDirectory: true;
  createReader: () => WebKitDirectoryReader;
}

const ALLOWED_EXTENSIONS = [
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "pdf",
  "doc",
  "docx",
];
const MAX_SIZE_MB = 10;

function getFileNameWithoutExt(fileName: string): string {
  const dotIdx = fileName.lastIndexOf(".");
  return dotIdx > 0 ? fileName.substring(0, dotIdx) : fileName;
}

function getFileExtension(fileName: string): string {
  const dotIdx = fileName.lastIndexOf(".");
  return dotIdx > 0 ? fileName.substring(dotIdx + 1).toLowerCase() : "";
}

export default function UploadMediaModal({
  open,
  onClose,
  onSuccess,
  currentFolderId = null,
  folders = [],
}: UploadMediaModalProps) {
  const { notification } = App.useApp();
  const [queue, setQueue] = useState<QueuedFileItem[]>([]);
  const [targetFolderId, setTargetFolderId] = useState<number | "ROOT">("ROOT");
  const [newFolderName, setNewFolderName] = useState("");
  const [creatingNewFolder, setCreatingNewFolder] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [progressPercent, setProgressPercent] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTargetFolderId(currentFolderId != null ? currentFolderId : "ROOT");
      setNewFolderName("");
      setCreatingNewFolder(false);
    }
  }, [open, currentFolderId]);

  const validateAndBuildItems = (
    rawList: { file: File; relativeFolderPath: string }[],
  ): QueuedFileItem[] => {
    const validItems: QueuedFileItem[] = [];
    const skippedReasons: string[] = [];

    for (const { file, relativeFolderPath } of rawList) {
      // Bỏ qua các file ẩn hệ thống (.DS_Store, Thumbs.db)
      if (file.name.startsWith(".") || file.name === "Thumbs.db") {
        continue;
      }

      const ext = getFileExtension(file.name);
      if (!ext || !ALLOWED_EXTENSIONS.includes(ext)) {
        skippedReasons.push(`${file.name} (sai định dạng)`);
        continue;
      }

      if (file.size > MAX_SIZE_MB * 1024 * 1024) {
        skippedReasons.push(`${file.name} (> ${MAX_SIZE_MB}MB)`);
        continue;
      }

      validItems.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        title: getFileNameWithoutExt(file.name),
        relativeFolderPath,
      });
    }

    if (skippedReasons.length > 0) {
      notification.warning({
        title: `Đã bỏ qua ${skippedReasons.length} file không hợp lệ`,
        description:
          skippedReasons.slice(0, 3).join(", ") +
          (skippedReasons.length > 3 ? "..." : ""),
      });
    }

    return validItems;
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const rawList: { file: File; relativeFolderPath: string }[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      // Nếu chọn qua nút "Chọn thư mục", webkitRelativePath có dạng "TenThuMuc/TenThuMucCon/file.jpg"
      const rel = (f as File & { webkitRelativePath?: string })
        .webkitRelativePath;
      let folderPath = "";
      if (rel && rel.includes("/")) {
        const parts = rel.split("/");
        parts.pop(); // Bỏ tên file ở cuối
        folderPath = parts.filter(Boolean).join("/");
      }
      rawList.push({ file: f, relativeFolderPath: folderPath });
    }

    const items = validateAndBuildItems(rawList);
    if (items.length > 0) {
      setQueue((prev) => [...prev, ...items]);
    }
    e.target.value = "";
  };

  // Đệ quy đọc tất cả file trong các thư mục được kéo thả vào
  const readEntryRecursive = async (
    entry: WebKitEntry,
    parentPath = "",
  ): Promise<{ file: File; relativeFolderPath: string }[]> => {
    if (entry.isFile) {
      const fileEntry = entry as WebKitFileEntry;
      return new Promise((resolve) => {
        fileEntry.file(
          (file) => resolve([{ file, relativeFolderPath: parentPath }]),
          () => resolve([]),
        );
      });
    }

    if (entry.isDirectory) {
      const dirEntry = entry as WebKitDirectoryEntry;
      const reader = dirEntry.createReader();
      const nextPath = parentPath
        ? `${parentPath}/${dirEntry.name}`
        : dirEntry.name;

      const readAllEntries = async (): Promise<WebKitEntry[]> => {
        const all: WebKitEntry[] = [];
        while (true) {
          const batch = await new Promise<WebKitEntry[]>((resolve) => {
            reader.readEntries(
              (entries) => resolve(entries),
              () => resolve([]),
            );
          });
          if (!batch || batch.length === 0) break;
          all.push(...batch);
        }
        return all;
      };

      const children = await readAllEntries();
      const results: { file: File; relativeFolderPath: string }[] = [];
      for (const child of children) {
        const childFiles = await readEntryRecursive(child, nextPath);
        results.push(...childFiles);
      }
      return results;
    }

    return [];
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (uploading) return;

    const items = e.dataTransfer.items;
    if (items && items.length > 0) {
      const entries: WebKitEntry[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i] as DataTransferItem & {
          webkitGetAsEntry?: () => WebKitEntry | null;
        };
        const entry = item.webkitGetAsEntry ? item.webkitGetAsEntry() : null;
        if (entry) {
          entries.push(entry);
        }
      }

      if (entries.length > 0) {
        const collected: { file: File; relativeFolderPath: string }[] = [];
        for (const entry of entries) {
          const res = await readEntryRecursive(entry, "");
          collected.push(...res);
        }
        const valid = validateAndBuildItems(collected);
        if (valid.length > 0) {
          setQueue((prev) => [...prev, ...valid]);
        }
        return;
      }
    }

    // Fallback nếu trình duyệt không hỗ trợ webkitGetAsEntry
    const droppedFiles = e.dataTransfer.files;
    if (droppedFiles && droppedFiles.length > 0) {
      const rawList = Array.from(droppedFiles).map((file) => ({
        file,
        relativeFolderPath: "",
      }));
      const valid = validateAndBuildItems(rawList);
      if (valid.length > 0) {
        setQueue((prev) => [...prev, ...valid]);
      }
    }
  };

  const handleRemoveQueueItem = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpload = async () => {
    if (queue.length === 0) return;

    setUploading(true);
    setProgressPercent(0);

    try {
      let baseFolderId: number | null =
        targetFolderId === "ROOT" ? null : targetFolderId;

      // Nếu người dùng nhập tên thư mục mới ngay trong modal
      if (creatingNewFolder && newFolderName.trim()) {
        setProgressText(`Đang tạo thư mục "${newFolderName.trim()}"...`);
        const res = await mediaService.createFolder({
          name: newFolderName.trim(),
          parentId: baseFolderId,
        });
        baseFolderId = res.data.data.id;
      }

      // Cache tạo chuỗi thư mục cho các file có relativeFolderPath (VD: kéo thả nhiều thư mục)
      const folderPathCache = new Map<string, number>();

      const resolveFolderPath = async (
        relPath: string,
      ): Promise<number | null> => {
        if (!relPath) return baseFolderId;
        const segments = relPath.split("/").filter(Boolean);
        let currentParent: number | null = baseFolderId;
        let accumulatedPath = "";

        for (const seg of segments) {
          accumulatedPath = accumulatedPath ? `${accumulatedPath}/${seg}` : seg;
          const cacheKey = `${baseFolderId ?? "ROOT"}::${accumulatedPath.toLowerCase()}`;
          if (folderPathCache.has(cacheKey)) {
            currentParent = folderPathCache.get(cacheKey)!;
          } else {
            const folderRes = await mediaService.createFolder({
              name: seg,
              parentId: currentParent,
            });
            const createdId = folderRes.data.data.id;
            folderPathCache.set(cacheKey, createdId);
            currentParent = createdId;
          }
        }
        return currentParent;
      };

      let successCount = 0;
      let failCount = 0;

      for (let i = 0; i < queue.length; i++) {
        const item = queue[i];
        setProgressText(
          `Đang tải lên (${i + 1}/${queue.length}): ${item.file.name}`,
        );
        setProgressPercent(Math.round((i / queue.length) * 100));

        try {
          const destFolderId = await resolveFolderPath(item.relativeFolderPath);
          await mediaService.upload(item.file, item.title, destFolderId);
          successCount++;
        } catch {
          failCount++;
        }
      }

      setProgressPercent(100);

      if (failCount === 0) {
        notification.success({
          title: "Thành công",
          description: `Đã tải lên thành công ${successCount} file`,
        });
      } else {
        notification.warning({
          title: "Hoàn tất",
          description: `Thành công ${successCount} file, thất bại ${failCount} file`,
        });
      }

      onSuccess();
      handleClose(true);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      notification.error({
        title: "Thất bại",
        description:
          axiosErr.response?.data?.message ?? "Có lỗi xảy ra khi tải lên",
      });
    } finally {
      setUploading(false);
      setProgressText("");
    }
  };

  const handleClose = (force = false) => {
    if (uploading && !force) return;
    setQueue([]);
    setNewFolderName("");
    setCreatingNewFolder(false);
    setProgressPercent(0);
    setProgressText("");
    onClose();
  };

  // Thống kê các thư mục con được phát hiện trong danh sách kéo thả
  const detectedFolders = Array.from(
    new Set(queue.map((q) => q.relativeFolderPath).filter(Boolean)),
  );

  return (
    <Dialog open={open} onClose={() => handleClose()} fullWidth maxWidth="md">
      <DialogTitle sx={{ fontWeight: 700 }}>
        Tải lên Hình ảnh / Thư mục
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ mt: 1 }}>
          {/* Chọn thư mục lưu trữ đích */}
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={1.5}
            alignItems={{ xs: "stretch", sm: "center" }}
          >
            <TextField
              select
              label="Thư mục lưu trữ đích"
              size="small"
              fullWidth
              value={targetFolderId}
              onChange={(e) => {
                const val = e.target.value;
                setTargetFolderId(val === "ROOT" ? "ROOT" : Number(val));
              }}
              disabled={uploading}
            >
              <MenuItem value="ROOT">
                📁 Thư viện gốc (Ngoài cùng)
              </MenuItem>
              {folders.map((f) => (
                <MenuItem key={f.id} value={f.id}>
                  📁 {f.name} ({f.itemCount} tệp)
                </MenuItem>
              ))}
            </TextField>

            <Button
              variant={creatingNewFolder ? "contained" : "outlined"}
              size="small"
              startIcon={<CreateNewFolderIcon />}
              onClick={() => setCreatingNewFolder((prev) => !prev)}
              disabled={uploading}
              sx={{ whiteSpace: "nowrap", minWidth: 165, height: 40 }}
            >
              {creatingNewFolder ? "Hủy tạo mới" : "+ Thư mục mới"}
            </Button>
          </Stack>

          {creatingNewFolder && (
            <TextField
              label="Tên thư mục mới (sẽ được tạo tự động khi tải lên)"
              size="small"
              fullWidth
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Nhập tên thư mục mới..."
              disabled={uploading}
            />
          )}

          {/* Vùng Kéo thả File hoặc nhiều Thư mục */}
          <Box
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!uploading) setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(false);
            }}
            onDrop={handleDrop}
            sx={{
              border: "2px dashed",
              borderColor: isDragging
                ? "primary.main"
                : queue.length > 0
                  ? "success.main"
                  : "grey.300",
              borderRadius: 2.5,
              p: 3.5,
              textAlign: "center",
              bgcolor: isDragging
                ? "primary.50"
                : queue.length > 0
                  ? "rgba(46, 125, 50, 0.04)"
                  : "grey.50",
              transition: "all 0.2s",
            }}
          >
            {/* Input chọn nhiều file lẻ */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFilesSelected}
              multiple
              style={{ display: "none" }}
              accept={ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(",")}
            />

            {/* Input chọn nguyên thư mục từ máy tính */}
            <input
              type="file"
              ref={folderInputRef}
              onChange={handleFilesSelected}
              multiple
              style={{ display: "none" }}
              {...({ webkitdirectory: "", directory: "" } as Record<
                string,
                string
              >)}
            />

            <CloudUploadIcon
              sx={{
                fontSize: 48,
                color: isDragging ? "primary.main" : "text.secondary",
              }}
            />
            <Typography variant="subtitle1" sx={{ mt: 1, fontWeight: 600 }}>
              Kéo thả nhiều Hình ảnh hoặc nhiều Thư mục vào đây
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block">
              Hỗ trợ kéo thả cùng lúc nhiều thư mục từ máy tính — hệ thống sẽ tự
              động tạo thư mục tương ứng và tải toàn bộ ảnh bên trong (JPG, PNG,
              GIF, WEBP, PDF, DOCX - Tối đa {MAX_SIZE_MB}MB/file)
            </Typography>

            <Stack
              direction="row"
              spacing={2}
              justifyContent="center"
              sx={{ mt: 2 }}
            >
              <Button
                variant="contained"
                size="small"
                startIcon={<InsertDriveFileIcon />}
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                Chọn nhiều file
              </Button>
              <Button
                variant="outlined"
                size="small"
                startIcon={<FolderOpenIcon />}
                onClick={() => folderInputRef.current?.click()}
                disabled={uploading}
              >
                Chọn thư mục từ máy
              </Button>
            </Stack>
          </Box>

          {/* Hiển thị các thư mục tự động nhận diện từ kéo thả */}
          {detectedFolders.length > 0 && (
            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ fontWeight: 600, display: "block", mb: 0.5 }}
              >
                Thư mục sẽ được tạo tự động ({detectedFolders.length}):
              </Typography>
              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                {detectedFolders.map((folderPath) => (
                  <Chip
                    key={folderPath}
                    icon={<FolderOpenIcon />}
                    label={folderPath}
                    size="small"
                    color="primary"
                    variant="outlined"
                  />
                ))}
              </Stack>
            </Box>
          )}

          {/* Nếu chỉ chọn 1 file thì cho phép sửa nhanh tiêu đề */}
          {queue.length === 1 && (
            <TextField
              label="Tiêu đề hiển thị"
              fullWidth
              size="small"
              value={queue[0].title}
              onChange={(e) => {
                const val = e.target.value;
                setQueue((prev) =>
                  prev.map((item, idx) =>
                    idx === 0 ? { ...item, title: val } : item,
                  ),
                );
              }}
              disabled={uploading}
            />
          )}

          {/* Danh sách file đang chờ tải lên */}
          {queue.length > 0 && (
            <Box
              sx={{
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
                maxHeight: 220,
                overflowY: "auto",
              }}
            >
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                sx={{ px: 2, py: 1, bgcolor: "grey.100" }}
              >
                <Typography variant="caption" fontWeight={700}>
                  Danh sách chờ tải lên ({queue.length} file)
                </Typography>
                {!uploading && (
                  <Button
                    size="small"
                    color="error"
                    onClick={() => setQueue([])}
                    sx={{ textTransform: "none", py: 0 }}
                  >
                    Xóa tất cả
                  </Button>
                )}
              </Stack>
              <Divider />
              <List dense disablePadding>
                {queue.map((item) => (
                  <ListItem
                    key={item.id}
                    secondaryAction={
                      !uploading && (
                        <IconButton
                          edge="end"
                          size="small"
                          color="error"
                          onClick={() => handleRemoveQueueItem(item.id)}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      )
                    }
                  >
                    <ListItemIcon sx={{ minWidth: 32 }}>
                      <InsertDriveFileIcon fontSize="small" color="action" />
                    </ListItemIcon>
                    <ListItemText
                      primary={item.file.name}
                      secondary={
                        item.relativeFolderPath
                          ? `📁 ${item.relativeFolderPath} • ${formatFileSize(item.file.size)}`
                          : formatFileSize(item.file.size)
                      }
                      primaryTypographyProps={{ noWrap: true, variant: "body2" }}
                      secondaryTypographyProps={{
                        noWrap: true,
                        variant: "caption",
                      }}
                    />
                  </ListItem>
                ))}
              </List>
            </Box>
          )}

          {/* Thanh tiến trình upload */}
          {uploading && (
            <Box sx={{ width: "100%" }}>
              <Stack
                direction="row"
                justifyContent="space-between"
                sx={{ mb: 0.5 }}
              >
                <Typography variant="caption" color="text.secondary">
                  {progressText || "Đang xử lý..."}
                </Typography>
                <Typography variant="caption" fontWeight={600}>
                  {progressPercent}%
                </Typography>
              </Stack>
              <LinearProgress
                variant="determinate"
                value={progressPercent}
                sx={{ borderRadius: 1, height: 6 }}
              />
            </Box>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 3 }}>
        <Button onClick={() => handleClose()} disabled={uploading}>
          Hủy
        </Button>
        <Button
          variant="contained"
          onClick={handleUpload}
          disabled={queue.length === 0 || uploading}
          startIcon={<CloudUploadIcon />}
        >
          Tải lên {queue.length > 0 ? `(${queue.length} file)` : ""}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
