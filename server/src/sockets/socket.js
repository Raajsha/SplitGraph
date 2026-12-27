import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import pool from "../config/db.js";

let io;

export const initializeSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Authentication required"));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.data.userId = decoded.sub;
      next();
    } catch {
      next(new Error("Invalid or expired authentication token"));
    }
  });

  io.on("connection", (socket) => {
    console.log(`Socket connected: ${socket.data.userId}`);

    socket.on("group:join", async (groupId, acknowledge) => {
      try {
        if (typeof groupId !== "string") {
          acknowledge?.({
            success: false,
            message: "Invalid group ID",
          });
          return;
        }

        const membership = await pool.query(
          `SELECT 1
           FROM group_members
           WHERE group_id = $1
             AND user_id = $2
             AND left_at IS NULL`,
          [groupId, socket.data.userId]
        );

        if (membership.rowCount === 0) {
          acknowledge?.({
            success: false,
            message: "You are not an active member of this group",
          });
          return;
        }

        socket.join(`group:${groupId}`);
        acknowledge?.({ success: true });
      } catch (error) {
        console.error("Socket group join error:", error);

        acknowledge?.({
          success: false,
          message: "Unable to join group updates",
        });
      }
    });

    socket.on("group:leave", (groupId) => {
      if (typeof groupId === "string") {
        socket.leave(`group:${groupId}`);
      }
    });

    socket.on("disconnect", () => {
      console.log(`Socket disconnected: ${socket.data.userId}`);
    });
  });

  return io;
};

export const emitGroupUpdate = (groupId, details = {}) => {
  if (!io) return;

  io.to(`group:${groupId}`).emit("group:updated", {
    groupId,
    ...details,
    updatedAt: new Date().toISOString(),
  });
};

export const revokeGroupMemberSocket = async (
  groupId,
  userId
) => {
  if (!io) return;

  const room = `group:${groupId}`;
  const sockets = await io.in(room).fetchSockets();

  for (const socket of sockets) {
    if (socket.data.userId === userId) {
      socket.emit("group:removed", { groupId });
      socket.leave(room);
    }
  }
};

export const removeGroupSockets = async (groupId) => {
  if (!io) return;

  const room = `group:${groupId}`;
  const sockets = await io.in(room).fetchSockets();

  for (const socket of sockets) {
    socket.emit("group:deleted", { groupId });
    socket.leave(room);
  }
};
