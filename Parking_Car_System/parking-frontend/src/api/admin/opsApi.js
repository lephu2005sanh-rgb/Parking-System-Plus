import axiosClient from "../axiosClient";

export const opsApi = {
  health: (force = false) => axiosClient.get("/admin/health", { params: force ? { force: true } : {} }),
  operations: () => axiosClient.get("/admin/operations"),
};
