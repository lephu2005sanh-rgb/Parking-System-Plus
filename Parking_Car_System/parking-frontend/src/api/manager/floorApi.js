import axiosClient from "../axiosClient";

export const floorApi = {
  getAll: () => axiosClient.get("/floors"),
  getByBuilding: (buildingId) => axiosClient.get(`/floors/building/${buildingId}`),
  getById: (id) => axiosClient.get(`/floors/${id}`),
  create: (data) => axiosClient.post("/floors", data),
  update: (id, data) => axiosClient.put(`/floors/${id}`, data),
  delete: (id) => axiosClient.delete(`/floors/${id}`),
};

/** Bản vẽ mặt bằng tầng (nhập từ CAD DXF). Xem: công khai; nhập / gỡ: ADMIN. */
export const floorLayoutApi = {
  get: (floorId) => axiosClient.get(`/floors/${floorId}/layout`),
  import: (floorId, data) => axiosClient.post(`/floors/${floorId}/layout`, data),
  remove: (floorId) => axiosClient.delete(`/floors/${floorId}/layout`),
};
