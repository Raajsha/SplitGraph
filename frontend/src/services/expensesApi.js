
import api from "./api.js";

export const createExpense = async (groupId, expenseData) => {
  const response = await api.post(
    `/groups/${groupId}/expenses`,
    expenseData
  );

  return response.data.data;
};

export const getGroupExpenses = async (groupId) => {
  const response = await api.get(
    `/groups/${groupId}/expenses`
  );

  return response.data.data;
};

export const getExpenseDetails = async (groupId, expenseId) => {
  const response = await api.get(
    `/groups/${groupId}/expenses/${expenseId}`
  );

  return response.data.data;
};

export const updateExpense = async (
  groupId,
  expenseId,
  changes
) => {
  const response = await api.patch(
    `/groups/${groupId}/expenses/${expenseId}`,
    changes
  );

  return response.data.data;
};

export const deleteExpense = async (groupId, expenseId) => {
  const response = await api.delete(
    `/groups/${groupId}/expenses/${expenseId}`
  );

  return response.data.data;
};

export const getGlobalExpenses = async () => {
  const response = await api.get("/expenses");

  return response.data.data;
};