import axiosClient from "../axiosClient";

// Danh mục dùng chung mọi bãi — chỉ ADMIN được ghi.
export const shiftTemplateApi = {
  getAll: () => axiosClient.get("/shifts"),
  create: (data) => axiosClient.post("/shifts", data),
  update: (id, data) => axiosClient.put(`/shifts/${id}`, data),
  deactivate: (id) => axiosClient.delete(`/shifts/${id}`),
};

export const adminBuildingApi = {
  getAll: () => axiosClient.get("/parking-buildings", { params: { includeInactive: true } }),
  availability: () => axiosClient.get("/parking-buildings/availability"),
  create: (data) => axiosClient.post("/parking-buildings", data),
  deactivate: (id) => axiosClient.delete(`/parking-buildings/${id}`),
  activate: (id) => axiosClient.patch(`/parking-buildings/${id}/activate`),
};
