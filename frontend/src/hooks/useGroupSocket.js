
import { useEffect } from "react";
import { io } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";

export function useGroupSocket(groupId) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    if (!groupId) return;

    const token = localStorage.getItem("splitgraph_token");

    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: { token },
    });

    const refreshGroupData = () => {
      queryClient.invalidateQueries({
        queryKey: ["group", groupId],
      });
      queryClient.invalidateQueries({
        queryKey: ["group-balances", groupId],
      });
      queryClient.invalidateQueries({
        queryKey: ["group-expenses", groupId],
      });
      queryClient.invalidateQueries({
        queryKey: ["group-settlement-plan", groupId],
      });
      queryClient.invalidateQueries({
        queryKey: ["group-settlements", groupId],
      });
      queryClient.invalidateQueries({
        queryKey: ["groups"],
      });
      queryClient.invalidateQueries({
        queryKey: ["dashboard"],
      });
      queryClient.invalidateQueries({
        queryKey: ["global-settlements"],
      });
      queryClient.invalidateQueries({
        queryKey: ["global-expenses"],
      }); 
    };

    const joinGroup = () => {
      socket.emit("group:join", groupId, (response) => {
        if (response?.success) {
          refreshGroupData();
        } else {
          console.error(
            "Unable to join group updates:",
            response?.message
          );
        }
      });
    };

    const handleGroupUpdate = (event) => {
      if (event.groupId === groupId) {
        refreshGroupData();
      }
    };

    const handleGroupDeleted = (event) => {
      if (event.groupId !== groupId) return;

      queryClient.invalidateQueries({
        queryKey: ["groups"],
      });

      navigate("/groups", { replace: true });
    };

    const handleGroupRemoved = (event) => {
      if (event.groupId !== groupId) return;

      queryClient.invalidateQueries({
        queryKey: ["groups"],
      });

      navigate("/groups", { replace: true });
    };

    socket.on("connect", joinGroup);
    socket.on("group:updated", handleGroupUpdate);
    socket.on("group:deleted", handleGroupDeleted);
    socket.on("group:removed", handleGroupRemoved);

    return () => {
      socket.emit("group:leave", groupId);

      socket.off("connect", joinGroup);
      socket.off("group:updated", handleGroupUpdate);
      socket.off("group:deleted", handleGroupDeleted);
      socket.off("group:removed", handleGroupRemoved);

      socket.disconnect();
    };
  }, [groupId, queryClient, navigate]);
}
