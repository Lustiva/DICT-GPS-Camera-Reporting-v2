const express = require("express");
const path = require("path");
const multer = require("multer");
const { body } = require("express-validator");
const Report = require("../models/Report");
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
    body("eventType")
      .isString()
      .trim()
      .notEmpty()
      .withMessage("eventType is required"),
    body("description").optional().isString().trim().isLength({ max: 1000 }),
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

    const report = await Report.create({
      employee: req.user.id,
      eventType: req.body.eventType.trim(),
      description: req.body.description ? req.body.description.trim() : "",
      imageUrl: `/uploads/${req.file.filename}`,
      lat: Number(req.body.lat),
      lng: Number(req.body.lng),
      address: req.body.address.trim(),
      capturedAt: new Date(req.body.capturedAt),
    });

    res.status(201).json({ report });
  })
);

router.get(
  "/mine",
  requireAuth,
  requireRole("EMPLOYEE"),
  asyncHandler(async (req, res) => {
    const reports = await Report.find({ employee: req.user.id }).sort({
      createdAt: -1,
    });
    res.json({ reports });
  })
);

module.exports = router;
