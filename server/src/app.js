
import express from "express";
import cors from "cors";
import helmet from "helmet";
import pool from './config/db.js';
import authRoutes from "./routes/authRoutes.js";
import authenticateToken from "./middleware/authMiddleware.js";
import groupRoutes from "./routes/groupRoutes.js";
import expenseRoutes from './routes/expenseRoutes.js';
import settlementRoutes from './routes/settlementRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import globalSettlementRoutes from './routes/globalSettlementRoutes.js';
import globalExpenseRoutes from './routes/globalExpenseRoutes.js';

const app = express();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  })
);

// Parse incoming JSON requests
app.use(express.json());

// Parse URL-encoded request bodies
app.use(express.urlencoded({ extended: true }));

// Health check endpoint
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to SplitGraph API",
    status: "Running",
  });
});

// API health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "SplitGraph server is healthy",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/health/db", async (req, res, next) => {
  try {
    const result = await pool.query("SELECT NOW()");

    res.status(200).json({
      success: true,
      message: "Database connected successfully",
      timestamp: result.rows[0].now,
    });
  } catch (error) {
    next(error);
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/groups/:groupId/expenses', expenseRoutes);
app.use("/api/groups/:groupId/settlements", settlementRoutes);
app.use('/api/settlements', globalSettlementRoutes);
app.use('/api/expenses', globalExpenseRoutes);

app.get("/api/auth/me", authenticateToken, (req,res) => {
    res.status(200).json({
        sucess: true,
        message : "Authentication successful",
        userId : req.user.id
    })
})
// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`,
  });
});

// Centralized error handler
app.use((err, req, res, next) => {
  console.error("Server Error:", err);

  res.status(err.statusCode || err.status || 500).json({
    success: false,
    message: err.message || "Internal Server Error",
    code: err.code || null,
  });
});

export default app;
