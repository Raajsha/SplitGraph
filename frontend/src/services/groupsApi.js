
import api from "./api.js";

export const getGroups = async () => {
  const response = await api.get("/groups");
  return response.data.data;
};

export const createGroup = async (groupData) => {
  const response = await api.post("/groups", groupData);
  return response.data.data;
};

export const getGroupDetails = async (groupId) => {
  const response = await api.get(`/groups/${groupId}`);
  return response.data.data;
};

export const addGroupMember = async (groupId, email) => {
  const response = await api.post(
    `/groups/${groupId}/members`,
    { email }
  );

  return response.data.data;
};

export const removeGroupMember = async (groupId, userId) => {
  const response = await api.delete(
    `/groups/${groupId}/members/${userId}`
  );

  return response.data.data;
};

export const getGroupBalances = async (groupId) => {
  const response = await api.get(
    `/groups/${groupId}/balances`
  );

  return response.data.data;
};

export const getGroupExpenses = async (groupId) => {
  const response = await api.get(
    `/groups/${groupId}/expenses`
  );

  return response.data.data;
};
