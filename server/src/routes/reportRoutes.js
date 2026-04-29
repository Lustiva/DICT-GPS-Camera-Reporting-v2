const express = require("express");
const path = require("path");
const multer = require("multer");
const { body } = require("express-validator");
const Capture = require("../models/Capture");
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

    const capture = await Capture.create({
      employeeId: req.user.id,
      projectId: (req.body.projectId || "").trim(),
      projectName: (req.body.projectName || "").trim(),
      imageUrl: `/uploads/${req.file.filename}`,
      lat: Number(req.body.lat),
      lng: Number(req.body.lng),
      address: req.body.address.trim(),
      capturedAt: new Date(req.body.capturedAt),
    });

    const report = {
      id: capture._id,
      employee: capture.employeeId,
      projectId: capture.projectId || "",
      projectName: capture.projectName || "",
      imageUrl: capture.imageUrl,
      lat: capture.lat,
      lng: capture.lng,
      address: capture.address,
      capturedAt: capture.capturedAt,
      createdAt: capture.createdAt,
    };

    res.status(201).json({ report });
  })
);

router.get(
  "/mine",
  requireAuth,
  requireRole("EMPLOYEE"),
  asyncHandler(async (req, res) => {
    const captures = await Capture.find({ employeeId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();

    const reports = captures.map((row) => ({
      id: row._id,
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

router.delete(
  "/:id",
  requireAuth,
  requireRole("EMPLOYEE"),
  asyncHandler(async (req, res) => {
    const reportId = req.params.id;
    const capture = await Capture.findOne({ _id: reportId, employeeId: req.user.id });
    
    if (!capture) {
      return res.status(404).json({ message: "Report not found or unauthorized" });
    }
    
    // In a real production app we'd delete the image file from /uploads too
    // fs.unlink(path.join(uploadsDir, path.basename(capture.imageUrl)), () => {});

    await Capture.deleteOne({ _id: reportId });
    res.json({ message: "Report deleted successfully" });
  })
);

module.exports = router;
