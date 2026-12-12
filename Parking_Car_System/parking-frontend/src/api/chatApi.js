import axiosClient from "./axiosClient";

export const chatApi = {
  ask: (payload) => axiosClient.post("/chat", payload),
};
