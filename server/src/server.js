import dotenv from "dotenv";
dotenv.config();

import app from "./app.js";

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`SplitGraph API running on port ${PORT}`);
  console.log(`Local URL: http://localhost:${PORT}`);
});
