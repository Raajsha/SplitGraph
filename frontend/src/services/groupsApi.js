
import api from "./api.js";

// Fetch all groups belonging to the logged-in user.
export const getGroups = async () => {
  const response = await api.get("/groups");
  return response.data.data;
};

// Create a new group.
export const createGroup = async (groupData) => {
  const response = await api.post("/groups", groupData);
  return response.data.data;
};

// Fetch details of a specific group.
export const getGroupDetails = async (groupId) => {
  const response = await api.get(`/groups/${groupId}`);
  return response.data.data;
};

// Add a member using their registered email.
export const addGroupMember = async (groupId, email) => {
  const response = await api.post(
    `/groups/${groupId}/members`,
    { email }
  );

  return response.data.data;
};

// Remove a member.
export const removeGroupMember = async (groupId, userId) => {
  const response = await api.delete(
    `/groups/${groupId}/members/${userId}`
  );

  return response.data.data;
};
