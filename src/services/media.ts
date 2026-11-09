import axiosInstance from "@/lib/axios";
import type {
  ApiResponse,
  PaginatedData,
  Media,
  MediaFolder,
  MediaParams,
} from "@/types";

export const mediaService = {
  upload: (file: File, title?: string, folderId?: number | null) => {
    const formData = new FormData();
    formData.append("file", file);
    if (title) {
      formData.append("title", title);
    }
    if (folderId != null) {
      formData.append("folderId", String(folderId));
    }
    return axiosInstance.post<ApiResponse<Media>>("/media", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },

  getAll: (params: MediaParams) => {
    return axiosInstance.get<ApiResponse<PaginatedData<Media>>>("/media", {
      params,
    });
  },

  getById: (id: number) => {
    return axiosInstance.get<ApiResponse<Media>>(`/media/${id}`);
  },

  delete: (id: number) => {
    return axiosInstance.delete<ApiResponse<null>>(`/media/${id}`);
  },

  moveMedia: (body: { mediaIds: number[]; folderId: number | null }) => {
    return axiosInstance.patch<ApiResponse<null>>("/media/move", body);
  },

  getFolders: (params?: { parentId?: number | null; all?: boolean }) => {
    return axiosInstance.get<ApiResponse<MediaFolder[]>>("/media/folders", {
      params,
    });
  },

  createFolder: (body: { name: string; parentId?: number | null }) => {
    return axiosInstance.post<ApiResponse<MediaFolder>>("/media/folders", body);
  },

  updateFolder: (
    id: number,
    body: { name: string; parentId?: number | null },
  ) => {
    return axiosInstance.put<ApiResponse<MediaFolder>>(
      `/media/folders/${id}`,
      body,
    );
  },

  deleteFolder: (id: number) => {
    return axiosInstance.delete<ApiResponse<null>>(`/media/folders/${id}`);
  },
};
