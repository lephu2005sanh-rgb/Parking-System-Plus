import axiosClient from "../axiosClient";

export const profileApi = {
  getMe: () => axiosClient.get("/users/me"),

  updateMe: (data) => axiosClient.put("/users/me", data),

  changePassword: (data) => axiosClient.put("/users/me/password", data),

  uploadAvatar: (file) => {
    const body = new FormData();
    body.append("image", file);
    return axiosClient.post("/users/me/avatar", body, {
      headers: { "Content-Type": undefined },
    });
  },

  deleteAvatar: () => axiosClient.delete("/users/me/avatar"),
};
