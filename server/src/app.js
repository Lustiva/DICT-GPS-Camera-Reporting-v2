const express = require("express");
const path = require("path");
const cors = require("cors");
const morgan = require("morgan");
const authRoutes = require("./routes/authRoutes");
const reportRoutes = require("./routes/reportRoutes");
const adminRoutes = require("./routes/adminRoutes");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

const app = express();

const defaultAllowedOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];

function parseCsv(value) {
  if (!value) {
    return [];
  }
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function wildcardToRegExp(pattern) {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  const regexPattern = `^${escaped.replace(/\*/g, ".*")}$`;
  return new RegExp(regexPattern, "i");
}

const allowedOrigins = new Set([
  ...defaultAllowedOrigins,
  ...parseCsv(process.env.FRONTEND_ORIGIN),
  ...parseCsv(process.env.FRONTEND_ORIGINS),
]);

const allowedOriginPatterns = parseCsv(
  process.env.FRONTEND_ORIGIN_PATTERNS
).map(wildcardToRegExp);

const allowTunnelOrigins = process.env.ALLOW_TUNNEL_ORIGINS !== "false";
const knownTunnelSuffixes = [
  ".ngrok-free.app",
  ".ngrok.io",
  ".trycloudflare.com",
  ".loca.lt",
];

function isOriginAllowed(origin) {\n  if (process.env.ALLOW_ALL_ORIGINS === " true\) {\n return true;\n }
  if (allowedOrigins.has(origin)) {
    return true;
  }

  if (allowedOriginPatterns.some((pattern) => pattern.test(origin))) {
    return true;
  }

  let hostname = "";
  try {
    hostname = new URL(origin).hostname.toLowerCase();
  } catch {
    return false;
  }

  if (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]"
  ) {
    return true;
  }

  if (allowTunnelOrigins) {
    return knownTunnelSuffixes.some((suffix) => hostname.endsWith(suffix));
  }

  return false;
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(new Error("CORS blocked for this origin"), false);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan("dev"));

app.use("/uploads", express.static(path.join(__dirname, "../uploads")));

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

app.use("/auth", authRoutes);
app.use("/reports", reportRoutes);
app.use("/admin", adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
