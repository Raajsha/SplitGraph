import dotenv from "dotenv";
dotenv.config();

import { createServer } from "node:http";
import app from "./app.js";
import { initializeSocket } from "./sockets/socket.js";

const PORT = process.env.PORT || 5000;

const server = createServer(app);

initializeSocket(server);

server.listen(PORT, () => {
  console.log(`SplitGraph API running on port ${PORT}`);
  console.log(`Local URL: http://localhost:${PORT}`);
});