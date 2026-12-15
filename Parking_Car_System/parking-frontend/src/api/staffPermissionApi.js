import axiosClient from "./axiosClient";

// Quyền phụ của nhân viên: role vẫn cố định, manager/admin chỉ bật tắt từng việc.
export const staffPermissionApi = {
  mine: () => axiosClient.get("/staff-permissions/me"),
  get: (userId) => axiosClient.get(`/staff-permissions/${userId}`),
  update: (userId, changes) => axiosClient.put(`/staff-permissions/${userId}`, changes),
};
