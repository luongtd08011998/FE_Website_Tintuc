"use client";

import { useState, useMemo } from "react";
import {
  Box,
  Typography,
  Grid,
  Paper,
  TextField,
  MenuItem,
  Button,
  Pagination,
  Stack,
  InputAdornment,
  CircularProgress,
  Breadcrumbs,
  Link,
  IconButton,
  Menu,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Chip,
  Tooltip,
  Divider,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import CreateNewFolderIcon from "@mui/icons-material/CreateNewFolder";
import FolderIcon from "@mui/icons-material/Folder";
import HomeIcon from "@mui/icons-material/Home";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import DriveFileMoveIcon from "@mui/icons-material/DriveFileMove";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SelectAllIcon from "@mui/icons-material/SelectAll";
import ClearAllIcon from "@mui/icons-material/ClearAll";
import useSWR from "swr";
import { mediaService } from "@/services/media";
import MediaCard from "@/components/media/MediaCard";
import UploadMediaModal from "@/components/media/UploadMediaModal";
import { App } from "antd";
import { useAuthStore } from "@/lib/store";
import type { Media, MediaFolder } from "@/types";

const FILE_TYPE_OPTIONS = [
  { value: "", label: "Tất cả định dạng" },
  { value: "jpg", label: "Hình ảnh (JPG)" },
  { value: "png", label: "Hình ảnh (PNG)" },
  { value: "webp", label: "Hình ảnh (WEBP)" },
  { value: "pdf", label: "Tài liệu (PDF)" },
  { value: "docx", label: "Tài liệu (Word)" },
];

export default function MediaPage() {
  const { notification, modal } = App.useApp();
  const user = useAuthStore((s) => s.user);

  // State điều hướng thư mục & lọc
  const [currentFolderId, setCurrentFolderId] = useState<number | null>(null);
  const [showAllFilesInRoot, setShowAllFilesInRoot] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(12);
  const [title, setTitle] = useState("");
  const [fileType, setFileType] = useState("");

  // Modal upload
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  // Modal Tạo / Đổi tên thư mục
  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<MediaFolder | null>(null);
  const [folderNameInput, setFolderNameInput] = useState("");
  const [folderSubmitting, setFolderSubmitting] = useState(false);

  // Menu thao tác trên từng Folder Card
  const [folderMenuAnchor, setFolderMenuAnchor] = useState<null | HTMLElement>(
    null,
  );
  const [activeMenuFolder, setActiveMenuFolder] = useState<MediaFolder | null>(
    null,
  );

  // Chọn nhiều ảnh & Di chuyển vào thư mục
  const [selectedMediaIds, setSelectedMediaIds] = useState<number[]>([]);
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [movingMediaIds, setMovingMediaIds] = useState<number[]>([]);
  const [moveTargetFolderId, setMoveTargetFolderId] = useState<
    number | "ROOT"
  >("ROOT");
  const [moveSubmitting, setMoveSubmitting] = useState(false);
  const [dragOverFolderId, setDragOverFolderId] = useState<number | null>(null);

  // Lấy toàn bộ danh sách thư mục để dựng cây & breadcrumb
  const {
    data: foldersRes,
    mutate: mutateFolders,
  } = useSWR(["/media/folders", "all"], () =>
    mediaService.getFolders({ all: true }),
  );

  const allFolders: MediaFolder[] = useMemo(
    () => foldersRes?.data?.data ?? [],
    [foldersRes],
  );

  const folderMap = useMemo(() => {
    const map = new Map<number, MediaFolder>();
    for (const f of allFolders) {
      map.set(f.id, f);
    }
    return map;
  }, [allFolders]);

  // Chuỗi Breadcrumb từ gốc tới thư mục hiện tại
  const breadcrumbs = useMemo(() => {
    const trail: MediaFolder[] = [];
    let pointer = currentFolderId != null ? folderMap.get(currentFolderId) : undefined;
    const visited = new Set<number>();
    while (pointer && !visited.has(pointer.id)) {
      visited.add(pointer.id);
      trail.unshift(pointer);
      pointer =
        pointer.parentId != null ? folderMap.get(pointer.parentId) : undefined;
    }
    return trail;
  }, [currentFolderId, folderMap]);

  // Danh sách thư mục con thuộc cấp đang mở (hoặc lọc theo từ khóa tìm kiếm)
  const visibleFolders = useMemo(() => {
    const keyword = title.trim().toLowerCase();
    if (keyword) {
      return allFolders.filter((f) => f.name.toLowerCase().includes(keyword));
    }
    return allFolders.filter(
      (f) => (f.parentId ?? null) === (currentFolderId ?? null),
    );
  }, [allFolders, currentFolderId, title]);

  const isSearching = title.trim().length > 0;

  // Fetch danh sách file media
  const { data, error, isLoading, mutate: mutateMedia } = useSWR(
    [
      `/media`,
      page,
      title,
      fileType,
      currentFolderId,
      showAllFilesInRoot,
    ],
    () =>
      mediaService.getAll({
        page,
        pageSize,
        size: pageSize,
        title: title.trim() || undefined,
        fileType: fileType || undefined,
        folderId: currentFolderId != null ? currentFolderId : undefined,
        rootOnly:
          currentFolderId == null && !isSearching && !showAllFilesInRoot
            ? true
            : undefined,
      }),
  );

  const mediaList = data?.data?.data?.result ?? [];
  const meta = data?.data?.data?.meta;

  const refreshAll = () => {
    mutateMedia();
    mutateFolders();
  };

  // ─── Điều hướng thư mục ─────────────────────────────────────────────────────
  const handleNavigateFolder = (folderId: number | null) => {
    setCurrentFolderId(folderId);
    setPage(1);
    setSelectedMediaIds([]);
  };

  // ─── Tạo / Đổi tên / Xóa thư mục ────────────────────────────────────────────
  const handleOpenCreateFolder = () => {
    setEditingFolder(null);
    setFolderNameInput("");
    setFolderDialogOpen(true);
  };

  const handleOpenRenameFolder = (folder: MediaFolder) => {
    setEditingFolder(folder);
    setFolderNameInput(folder.name);
    setFolderDialogOpen(true);
    setFolderMenuAnchor(null);
  };

  const handleSubmitFolderDialog = async () => {
    const trimmed = folderNameInput.trim();
    if (!trimmed) return;

    setFolderSubmitting(true);
    try {
      if (editingFolder) {
        await mediaService.updateFolder(editingFolder.id, {
          name: trimmed,
          parentId: editingFolder.parentId,
        });
        notification.success({
          title: "Thành công",
          description: `Đã đổi tên thư mục thành "${trimmed}"`,
        });
      } else {
        await mediaService.createFolder({
          name: trimmed,
          parentId: currentFolderId,
        });
        notification.success({
          title: "Thành công",
          description: `Đã tạo thư mục "${trimmed}"`,
        });
      }
      setFolderDialogOpen(false);
      refreshAll();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      notification.error({
        title: "Thất bại",
        description:
          axiosErr.response?.data?.message ?? "Không thể lưu thư mục",
      });
    } finally {
      setFolderSubmitting(false);
    }
  };

  const handleDeleteFolder = (folder: MediaFolder) => {
    setFolderMenuAnchor(null);
    modal.confirm({
      title: `Xóa thư mục "${folder.name}"?`,
      content:
        folder.itemCount > 0
          ? `Thư mục này đang có ${folder.itemCount} tệp. Khi xóa thư mục, các tệp bên trong sẽ được giữ an toàn và chuyển ra thư mục ngoài.`
          : `Bạn có chắc chắn muốn xóa thư mục "${folder.name}"?`,
      okText: "Xóa thư mục",
      okType: "danger",
      cancelText: "Hủy",
      onOk: async () => {
        try {
          await mediaService.deleteFolder(folder.id);
          notification.success({
            title: "Thành công",
            description: `Đã xóa thư mục "${folder.name}"`,
          });
          if (currentFolderId === folder.id) {
            setCurrentFolderId(folder.parentId ?? null);
          }
          refreshAll();
        } catch (err: unknown) {
          const axiosErr = err as {
            response?: { data?: { message?: string } };
          };
          notification.error({
            title: "Thất bại",
            description:
              axiosErr.response?.data?.message ?? "Không thể xóa thư mục này",
          });
        }
      },
    });
  };

  // ─── Xóa & Di chuyển Media ─────────────────────────────────────────────────
  const handleDeleteMedia = async (id: number) => {
    try {
      await mediaService.delete(id);
      notification.success({
        title: "Thành công",
        description: "Đã xóa media thành công",
      });
      setSelectedMediaIds((prev) => prev.filter((item) => item !== id));
      refreshAll();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      notification.error({
        title: "Thất bại",
        description:
          axiosErr.response?.data?.message ?? "Không thể xóa file này",
      });
    }
  };

  const handleToggleSelectMedia = (id: number) => {
    setSelectedMediaIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleOpenMoveSingle = (media: Media) => {
    setMovingMediaIds([media.id]);
    setMoveTargetFolderId(media.folderId != null ? media.folderId : "ROOT");
    setMoveDialogOpen(true);
  };

  const handleOpenMoveSelected = () => {
    if (selectedMediaIds.length === 0) return;
    setMovingMediaIds(selectedMediaIds);
    setMoveTargetFolderId("ROOT");
    setMoveDialogOpen(true);
  };

  const handleConfirmMoveMedia = async () => {
    if (movingMediaIds.length === 0) return;
    setMoveSubmitting(true);
    try {
      const targetId =
        moveTargetFolderId === "ROOT" ? null : moveTargetFolderId;
      await mediaService.moveMedia({
        mediaIds: movingMediaIds,
        folderId: targetId,
      });
      notification.success({
        title: "Thành công",
        description: `Đã di chuyển ${movingMediaIds.length} tệp`,
      });
      setMoveDialogOpen(false);
      setSelectedMediaIds([]);
      refreshAll();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string } } };
      notification.error({
        title: "Thất bại",
        description:
          axiosErr.response?.data?.message ?? "Không thể di chuyển tệp",
      });
    } finally {
      setMoveSubmitting(false);
    }
  };

  // Kéo thả nhanh 1 thẻ MediaCard vào 1 Folder Card
  const handleDropMediaOnFolder = async (
    e: React.DragEvent,
    targetFolder: MediaFolder,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverFolderId(null);

    const mediaIdStr = e.dataTransfer.getData("application/x-media-id");
    if (!mediaIdStr) return;
    const mediaId = Number(mediaIdStr);
    if (!mediaId) return;

    const idsToMove = selectedMediaIds.includes(mediaId)
      ? selectedMediaIds
      : [mediaId];

    try {
      await mediaService.moveMedia({
        mediaIds: idsToMove,
        folderId: targetFolder.id,
      });
      notification.success({
        title: "Đã di chuyển",
        description: `Đã chuyển ${idsToMove.length} tệp vào thư mục "${targetFolder.name}"`,
      });
      setSelectedMediaIds([]);
      refreshAll();
    } catch {
      notification.error({
        title: "Thất bại",
        description: "Không thể di chuyển tệp vào thư mục này",
      });
    }
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTitle(e.target.value);
    setPage(1);
  };

  const handleFileTypeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFileType(e.target.value);
    setPage(1);
  };

  return (
    <Box>
      {/* Header */}
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "flex-start", sm: "center" }}
        spacing={2}
        mb={2.5}
      >
        <Box>
          <Typography variant="h5" fontWeight={700}>
            Thư viện Media
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Quản lý hình ảnh, tài liệu theo thư mục và tải lên hàng loạt
          </Typography>
        </Box>

        {user && (
          <Stack direction="row" spacing={1.5}>
            <Button
              variant="outlined"
              startIcon={<CreateNewFolderIcon />}
              onClick={handleOpenCreateFolder}
            >
              Tạo thư mục
            </Button>
            <Button
              variant="contained"
              startIcon={<CloudUploadIcon />}
              onClick={() => setUploadModalOpen(true)}
            >
              Tải lên
            </Button>
          </Stack>
        )}
      </Stack>

      {/* Thanh điều hướng Breadcrumb */}
      <Paper
        elevation={0}
        sx={{
          px: 2.5,
          py: 1.5,
          mb: 2.5,
          borderRadius: 2.5,
          border: "1px solid",
          borderColor: "divider",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 1.5,
        }}
      >
        <Stack direction="row" alignItems="center" spacing={1}>
          {currentFolderId != null && (
            <Tooltip title="Quay lại cấp trước">
              <IconButton
                size="small"
                onClick={() => {
                  const current = folderMap.get(currentFolderId);
                  handleNavigateFolder(current?.parentId ?? null);
                }}
              >
                <ArrowBackIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}

          <Breadcrumbs aria-label="breadcrumb">
            <Link
              component="button"
              underline="hover"
              color={currentFolderId == null ? "text.primary" : "inherit"}
              onClick={() => handleNavigateFolder(null)}
              sx={{
                display: "flex",
                alignItems: "center",
                fontWeight: currentFolderId == null ? 700 : 500,
                cursor: "pointer",
              }}
            >
              <HomeIcon sx={{ mr: 0.5, fontSize: 18 }} />
              Tất cả Media
            </Link>

            {breadcrumbs.map((folder, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <Link
                  key={folder.id}
                  component="button"
                  underline={isLast ? "none" : "hover"}
                  color={isLast ? "primary.main" : "inherit"}
                  onClick={() => handleNavigateFolder(folder.id)}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    fontWeight: isLast ? 700 : 500,
                    cursor: "pointer",
                  }}
                >
                  <FolderIcon sx={{ mr: 0.5, fontSize: 18, color: "#F59E0B" }} />
                  {folder.name}
                </Link>
              );
            })}
          </Breadcrumbs>
        </Stack>

        {/* Tùy chọn hiển thị ở ngoài gốc */}
        {currentFolderId == null && !isSearching && (
          <Chip
            label={
              showAllFilesInRoot
                ? "Đang hiện: Tất cả file mọi thư mục"
                : "Đang hiện: Thư mục & File ngoài gốc"
            }
            color={showAllFilesInRoot ? "primary" : "default"}
            variant={showAllFilesInRoot ? "filled" : "outlined"}
            size="small"
            onClick={() => {
              setShowAllFilesInRoot((prev) => !prev);
              setPage(1);
            }}
          />
        )}
      </Paper>

      {/* Thanh tìm kiếm & bộ lọc */}
      <Paper
        elevation={0}
        sx={{
          p: 2.5,
          mb: 3,
          borderRadius: 3,
          bgcolor: "rgba(255, 255, 255, 0.85)",
          backdropFilter: "blur(10px)",
          border: "1px solid",
          borderColor: "divider",
          boxShadow: "0 4px 20px 0 rgba(0,0,0,0.04)",
        }}
      >
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={2}
          alignItems="center"
        >
          <TextField
            fullWidth
            size="small"
            placeholder={
              currentFolderId != null
                ? `Tìm kiếm trong thư mục "${folderMap.get(currentFolderId)?.name ?? ""}"...`
                : "Tìm kiếm thư mục hoặc tiêu đề media..."
            }
            value={title}
            onChange={handleSearchChange}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon color="action" />
                </InputAdornment>
              ),
              sx: { borderRadius: 2 },
            }}
          />
          <TextField
            select
            size="small"
            label="Loại file"
            value={fileType}
            onChange={handleFileTypeChange}
            sx={{ minWidth: { xs: "100%", md: 220 } }}
            InputProps={{
              sx: { borderRadius: 2 },
            }}
          >
            {FILE_TYPE_OPTIONS.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </TextField>
        </Stack>
      </Paper>

      {/* Thanh công cụ khi đang chọn nhiều ảnh */}
      {selectedMediaIds.length > 0 && (
        <Paper
          elevation={0}
          sx={{
            px: 2.5,
            py: 1.5,
            mb: 3,
            borderRadius: 2,
            bgcolor: "primary.50",
            border: "1px solid",
            borderColor: "primary.main",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 1.5,
          }}
        >
          <Typography variant="body2" fontWeight={600} color="primary.main">
            Đã chọn {selectedMediaIds.length} tệp
          </Typography>
          <Stack direction="row" spacing={1}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<SelectAllIcon />}
              onClick={() =>
                setSelectedMediaIds(mediaList.map((m) => m.id))
              }
            >
              Chọn cả trang
            </Button>
            <Button
              size="small"
              variant="contained"
              startIcon={<DriveFileMoveIcon />}
              onClick={handleOpenMoveSelected}
            >
              Chuyển vào thư mục...
            </Button>
            <Button
              size="small"
              color="inherit"
              startIcon={<ClearAllIcon />}
              onClick={() => setSelectedMediaIds([])}
            >
              Bỏ chọn
            </Button>
          </Stack>
        </Paper>
      )}

      {/* Khu vực Danh sách Thư mục (Folders) */}
      {visibleFolders.length > 0 && (
        <Box sx={{ mb: 4 }}>
          <Typography
            variant="subtitle2"
            color="text.secondary"
            sx={{ mb: 1.5, fontWeight: 700, textTransform: "uppercase" }}
          >
            Thư mục ({visibleFolders.length})
          </Typography>
          <Grid container spacing={2}>
            {visibleFolders.map((folder) => {
              const isDragTarget = dragOverFolderId === folder.id;
              return (
                <Grid
                  size={{ xs: 12, sm: 6, md: 4, lg: 3 }}
                  key={folder.id}
                >
                  <Paper
                    elevation={0}
                    onClick={() => handleNavigateFolder(folder.id)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverFolderId(folder.id);
                    }}
                    onDragLeave={() => setDragOverFolderId(null)}
                    onDrop={(e) => handleDropMediaOnFolder(e, folder)}
                    sx={{
                      p: 2,
                      borderRadius: 2.5,
                      border: "1.5px solid",
                      borderColor: isDragTarget ? "primary.main" : "divider",
                      bgcolor: isDragTarget
                        ? "primary.50"
                        : "background.paper",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      transition: "all 0.15s ease",
                      "&:hover": {
                        borderColor: "primary.main",
                        boxShadow: "0 4px 12px rgba(0,0,0,0.06)",
                      },
                    }}
                  >
                    <Stack
                      direction="row"
                      spacing={1.5}
                      alignItems="center"
                      sx={{ minWidth: 0, flexGrow: 1 }}
                    >
                      <FolderIcon sx={{ fontSize: 38, color: "#F59E0B" }} />
                      <Box sx={{ minWidth: 0 }}>
                        <Typography
                          variant="subtitle2"
                          noWrap
                          fontWeight={700}
                          title={folder.name}
                        >
                          {folder.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {folder.itemCount} tệp
                          {folder.subfolderCount > 0
                            ? ` • ${folder.subfolderCount} thư mục con`
                            : ""}
                        </Typography>
                      </Box>
                    </Stack>

                    {user && (
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveMenuFolder(folder);
                          setFolderMenuAnchor(e.currentTarget);
                        }}
                      >
                        <MoreVertIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Paper>
                </Grid>
              );
            })}
          </Grid>
        </Box>
      )}

      {/* Khu vực Danh sách Tệp / Hình ảnh */}
      <Box>
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          sx={{ mb: 1.5 }}
        >
          <Typography
            variant="subtitle2"
            color="text.secondary"
            sx={{ fontWeight: 700, textTransform: "uppercase" }}
          >
            {currentFolderId != null
              ? `Tệp trong "${folderMap.get(currentFolderId)?.name ?? ""}"`
              : showAllFilesInRoot
                ? "Tất cả tệp"
                : "Tệp ngoài thư mục gốc"}{" "}
            {meta ? `(${meta.total})` : ""}
          </Typography>
        </Stack>

        {isLoading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
            <CircularProgress />
          </Box>
        ) : error ? (
          <Paper sx={{ p: 4, textAlign: "center", color: "error.main" }}>
            <Typography>
              Có lỗi xảy ra khi tải dữ liệu. Vui lòng thử lại sau.
            </Typography>
          </Paper>
        ) : mediaList.length > 0 ? (
          <>
            <Grid container spacing={3}>
              {mediaList.map((media) => (
                <Grid size={{ xs: 12, sm: 6, md: 4, lg: 3 }} key={media.id}>
                  <MediaCard
                    media={media}
                    onDelete={handleDeleteMedia}
                    onMove={handleOpenMoveSingle}
                    canDelete={!!user}
                    selected={selectedMediaIds.includes(media.id)}
                    onToggleSelect={
                      user ? handleToggleSelectMedia : undefined
                    }
                    folderName={
                      (showAllFilesInRoot || isSearching) &&
                      media.folderId != null
                        ? folderMap.get(media.folderId)?.name ?? null
                        : null
                    }
                  />
                </Grid>
              ))}
            </Grid>

            {/* Pagination */}
            {meta && meta.pages > 1 && (
              <Box sx={{ display: "flex", justifyContent: "center", mt: 4 }}>
                <Pagination
                  count={meta.pages}
                  page={page}
                  onChange={(_, value) => setPage(value)}
                  color="primary"
                  shape="rounded"
                />
              </Box>
            )}
          </>
        ) : (
          <Paper
            elevation={0}
            sx={{
              p: 6,
              textAlign: "center",
              borderRadius: 3,
              border: "1px dashed",
              borderColor: "divider",
            }}
          >
            <Typography variant="subtitle1" color="text.secondary">
              {currentFolderId != null
                ? "Thư mục này chưa có hình ảnh hay tài liệu nào."
                : "Chưa có tệp nào ở ngoài thư mục gốc."}
            </Typography>
            {user && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<CloudUploadIcon />}
                onClick={() => setUploadModalOpen(true)}
                sx={{ mt: 2 }}
              >
                Tải file hoặc thư mục lên đây
              </Button>
            )}
          </Paper>
        )}
      </Box>

      {/* Menu thao tác Thư mục */}
      <Menu
        anchorEl={folderMenuAnchor}
        open={Boolean(folderMenuAnchor)}
        onClose={() => setFolderMenuAnchor(null)}
      >
        <MenuItem
          onClick={() =>
            activeMenuFolder && handleOpenRenameFolder(activeMenuFolder)
          }
        >
          <EditOutlinedIcon fontSize="small" sx={{ mr: 1 }} />
          Đổi tên thư mục
        </MenuItem>
        <Divider />
        <MenuItem
          sx={{ color: "error.main" }}
          onClick={() =>
            activeMenuFolder && handleDeleteFolder(activeMenuFolder)
          }
        >
          <DeleteOutlineIcon fontSize="small" sx={{ mr: 1 }} />
          Xóa thư mục
        </MenuItem>
      </Menu>

      {/* Dialog Tạo / Đổi tên Thư mục */}
      <Dialog
        open={folderDialogOpen}
        onClose={() => !folderSubmitting && setFolderDialogOpen(false)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editingFolder ? "Đổi tên thư mục" : "Tạo thư mục mới"}
        </DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Tên thư mục"
            fullWidth
            size="small"
            value={folderNameInput}
            onChange={(e) => setFolderNameInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSubmitFolderDialog();
              }
            }}
            placeholder="Nhập tên thư mục..."
            disabled={folderSubmitting}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button
            onClick={() => setFolderDialogOpen(false)}
            disabled={folderSubmitting}
          >
            Hủy
          </Button>
          <Button
            variant="contained"
            onClick={handleSubmitFolderDialog}
            disabled={!folderNameInput.trim() || folderSubmitting}
          >
            {editingFolder ? "Lưu thay đổi" : "Tạo thư mục"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dialog Di chuyển Media sang Thư mục khác */}
      <Dialog
        open={moveDialogOpen}
        onClose={() => !moveSubmitting && setMoveDialogOpen(false)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle sx={{ fontWeight: 700 }}>
          Di chuyển {movingMediaIds.length} tệp vào thư mục
        </DialogTitle>
        <DialogContent>
          <TextField
            select
            label="Chọn thư mục đích"
            fullWidth
            size="small"
            value={moveTargetFolderId}
            onChange={(e) => {
              const val = e.target.value;
              setMoveTargetFolderId(val === "ROOT" ? "ROOT" : Number(val));
            }}
            disabled={moveSubmitting}
            sx={{ mt: 1.5 }}
          >
            <MenuItem value="ROOT">📁 Thư viện gốc (Ngoài cùng)</MenuItem>
            {allFolders.map((f) => (
              <MenuItem key={f.id} value={f.id}>
                📁 {f.name} ({f.itemCount} tệp)
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button
            onClick={() => setMoveDialogOpen(false)}
            disabled={moveSubmitting}
          >
            Hủy
          </Button>
          <Button
            variant="contained"
            onClick={handleConfirmMoveMedia}
            disabled={moveSubmitting}
            startIcon={<DriveFileMoveIcon />}
          >
            Di chuyển
          </Button>
        </DialogActions>
      </Dialog>

      {/* Upload Modal */}
      <UploadMediaModal
        open={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onSuccess={refreshAll}
        currentFolderId={currentFolderId}
        folders={allFolders}
      />
    </Box>
  );
}
