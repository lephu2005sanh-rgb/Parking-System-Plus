import axiosClient from "../axiosClient";

const scope = (buildingId) => (buildingId ? { params: { buildingId } } : {});

export const pricingRuleApi = {
  list: (buildingId) => axiosClient.get("/pricing-rules", scope(buildingId)),
  update: (key, body, buildingId) => axiosClient.put(`/pricing-rules/${key}`, body, scope(buildingId)),
  reset: (key, buildingId) => axiosClient.delete(`/pricing-rules/${key}`, scope(buildingId)),
  simulate: (body) => axiosClient.post("/pricing-rules/simulate", body),
};
