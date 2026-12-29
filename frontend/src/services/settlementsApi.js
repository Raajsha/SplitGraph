
import api from "./api.js";

export const getGlobalSettlements = async () => {
  const response = await api.get("/settlements");
  return response.data.data;
};
