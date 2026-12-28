
import express from "express";
import cors from "cors";
import router from "./routes.js";

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({
  origin: [
    "http://localhost:5173",
    "http://localhost:3000",
    "https://certportal.web.app",
    "https://certportal.firebaseapp.com",
  ],
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => {
  res.json({
    message: "Student Certificate API is running",
    status: "OK",
  });
});

app.use("/", router);

app.use((req, res) => {
  res.status(404).json({
    error: "API endpoint not found",
  });
});

app.use((err, req, res, next) => {
  console.error("API Error:", err);

  res.status(err.status || 500).json({
    error: err.status
      ? err.message
      : "Internal server error",
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("Student Certificate Backend");
  console.log(`Server listening on port ${PORT}`);
});
