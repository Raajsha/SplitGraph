
import api from "./api.js";

export const getDashboardData = async () => {
  const response = await api.get("/dashboard");
  return response.data.data;
};

export const getDashboardSpendingYears = async () => {
  const response = await api.get("/dashboard/spending/years");
  return response.data.data;
};

export const getDashboardSpending = async (months) => {
  const params = new URLSearchParams();

  months.forEach((month) => {
    params.append("months", month);
  });

  const response = await api.get(
    `/dashboard/spending?${params.toString()}`
  );

  return response.data.data;
};
