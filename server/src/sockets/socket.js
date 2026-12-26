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

  // Authenticate every socket connection.
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Authentication required"));
    }

    try {
      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET
      );

      socket.data.userId = decoded.sub;
      next();
    } catch {
      next(new Error("Invalid or expired authentication token"));
    }
  });

  io.on("connection", (socket) => {
    console.log(`Socket connected: ${socket.data.userId}`);

    // A user can join a group only if they are a member.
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
             AND user_id = $2`,
          [groupId, socket.data.userId]
        );

        if (membership.rows.length === 0) {
          acknowledge?.({
            success: false,
            message: "You are not a member of this group",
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

// Notify everyone currently connected to a group.
export const emitGroupUpdate = (groupId, details = {}) => {
  if (!io) return;

  io.to(`group:${groupId}`).emit("group:updated", {
    groupId,
    ...details,
    updatedAt: new Date().toISOString(),
  });
};