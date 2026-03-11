const express = require("express");
const path = require("path");
const multer = require("multer");
const { body } = require("express-validator");
const db = require("../config/db");
const { requireAuth, requireRole } = require("../middleware/auth");
const validateRequest = require("../middleware/validate");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

const uploadsDir = path.join(__dirname, "../../uploads");

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || ".jpg";
    cb(null, `report-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Only image uploads are allowed"));
    }
    cb(null, true);
  },
});

router.post(
  "/",
  requireAuth,
  requireRole("EMPLOYEE"),
  upload.single("image"),
  [
    body("projectId").optional().isString().trim(),
    body("projectName").optional().isString().trim(),
    body("lat").isFloat({ min: -90, max: 90 }).withMessage("lat is invalid"),
    body("lng")
      .isFloat({ min: -180, max: 180 })
      .withMessage("lng is invalid"),
    body("address")
      .isString()
      .trim()
      .notEmpty()
      .withMessage("address is required"),
    body("capturedAt")
      .isISO8601()
      .toDate()
      .withMessage("capturedAt must be a valid ISO date"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ message: "Image file is required" });
    }

    const payload = {
      employeeId: req.user.id,
      projectId: (req.body.projectId || "").trim(),
      projectName: (req.body.projectName || "").trim(),
      imageUrl: `/uploads/${req.file.filename}`,
      lat: Number(req.body.lat),
      lng: Number(req.body.lng),
      address: req.body.address.trim(),
      capturedAt: new Date(req.body.capturedAt),
    };

    const [result] = await db.execute(
      "INSERT INTO captures (employeeId, projectId, projectName, imageUrl, lat, lng, address, capturedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [
        payload.employeeId,
        payload.projectId,
        payload.projectName,
        payload.imageUrl,
        payload.lat,
        payload.lng,
        payload.address,
        payload.capturedAt,
      ]
    );

    const reportId = result.insertId;
    const [rows] = await db.execute("SELECT * FROM captures WHERE id = ? LIMIT 1", [
      reportId,
    ]);
    const row = rows[0];

    const report = {
      id: row.id,
      employee: row.employeeId,
      projectId: row.projectId || "",
      projectName: row.projectName || "",
      imageUrl: row.imageUrl,
      lat: Number(row.lat),
      lng: Number(row.lng),
      address: row.address,
      capturedAt: row.capturedAt,
      createdAt: row.createdAt,
    };

    res.status(201).json({ report });
  })
);

router.get(
  "/mine",
  requireAuth,
  requireRole("EMPLOYEE"),
  asyncHandler(async (req, res) => {
    const [rows] = await db.execute(
      "SELECT * FROM captures WHERE employeeId = ? ORDER BY createdAt DESC LIMIT 500",
      [req.user.id]
    );

    const reports = rows.map((row) => ({
      id: row.id,
      employee: row.employeeId,
      projectId: row.projectId || "",
      projectName: row.projectName || "",
      imageUrl: row.imageUrl,
      lat: Number(row.lat),
      lng: Number(row.lng),
      address: row.address,
      capturedAt: row.capturedAt,
      createdAt: row.createdAt,
    }));

    res.json({ reports });
  })
);

module.exports = router;
