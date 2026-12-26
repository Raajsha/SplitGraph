import { useEffect } from "react";
import { io } from "socket.io-client";
import { useQueryClient } from "@tanstack/react-query";

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";

export function useGroupSocket(groupId) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!groupId) return;

    const token = localStorage.getItem("splitgraph_token");

    if (!token) return;

    const socket = io(SOCKET_URL, {
      auth: {
        token,
      },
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
    };

    const joinGroup = () => {
      socket.emit("group:join", groupId, (response) => {
        if (response?.success) {
          // Fetch the latest state after connecting or reconnecting.
          refreshGroupData();
        } else {
          console.error(
            "Unable to join group updates:",
            response?.message
          );
        }
      });
    };

    socket.on("connect", joinGroup);

    socket.on("group:updated", (event) => {
      if (event.groupId === groupId) {
        refreshGroupData();
      }
    });

    return () => {
      socket.emit("group:leave", groupId);

      socket.off("connect", joinGroup);
      socket.off("group:updated");

      socket.disconnect();
    };
  }, [groupId, queryClient]);
}