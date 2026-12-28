
import express from "express";
import cors from "cors";
import path from "node:path";
import fs from "node:fs/promises";
import router from "./routes.js";

const app = express();

const PORT = process.env.PORT || 5000;

// Local storage directory
const UPLOAD_DIR = path.resolve("uploads");

// Create storage folders automatically
await Promise.all([
  fs.mkdir(path.join(UPLOAD_DIR, "photos"), { recursive: true }),
  fs.mkdir(path.join(UPLOAD_DIR, "qr"), { recursive: true }),
  fs.mkdir(path.join(UPLOAD_DIR, "certificates"), { recursive: true }),
]);

// CORS configuration
app.use(cors({
  origin: [
    "http://localhost:5173",
    "http://localhost:3000",
    "https://certportal.web.app",
    "https://certportal.firebaseapp.com"
  ],
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

// Parse JSON requests
app.use(express.json());

// Parse URL encoded requests
app.use(express.urlencoded({ extended: true }));

// Serve locally stored photos, QR codes and PDFs
app.use("/files", express.static(UPLOAD_DIR));

// Health check
app.get("/", (req, res) => {
  res.json({
    message: "Student Certificate API is running",
    status: "OK"
  });
});

// API routes
app.use("/", router);

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    error: "API endpoint not found"
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error("API Error:", err);

  res.status(err.status || 500).json({
    error: err.status ? err.message : "Internal server error"
  });
});

// Start server
app.listen(PORT, "0.0.0.0", () => {
  console.log("--------------------------------");
  console.log("Student Certificate Backend");
  console.log(`Server: http://localhost:${PORT}`);
  console.log(`Stats: http://localhost:${PORT}/stats`);
  console.log(`Files: http://localhost:${PORT}/files/`);
  console.log("--------------------------------");
});
