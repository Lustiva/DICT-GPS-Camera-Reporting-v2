const express = require("express");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { body, query, param } = require("express-validator");
const User = require("../models/User");
const Project = require("../models/Project");
const Capture = require("../models/Capture");
const Designation = require("../models/Designation");
const { requireAuth, requireRole } = require("../middleware/auth");
const validateRequest = require("../middleware/validate");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.use(requireAuth, requireRole("ADMIN"));

function isValidObjectId(val) {
  return mongoose.Types.ObjectId.isValid(val);
}

function mapEmployeeRow(user) {
  return {
    id: user._id || user.id,
    role: user.role,
    employeeNo: user.employeeNo,
    fullName: user.fullName,
    email: user.email,
    cpNumber: user.cpNumber || "",
    position: user.position || "",
    projects: user.projects || "",
    branch: user.branch || "",
    status: user.status,
    createdAt: user.createdAt,
  };
}

router.post(
  "/employees",
  [
    body("employeeNo").isString().trim().notEmpty().withMessage("employeeNo required"),
    body("fullName")
      .isString()
      .trim()
      .notEmpty()
      .withMessage("fullName required")
      .matches(/^[A-Za-z\s]+$/)
      .withMessage("fullName must contain letters and spaces only"),
    body("email").isEmail().withMessage("Valid email is required"),
    body("cpNumber")
      .isString()
      .trim()
      .notEmpty()
      .withMessage("cpNumber required")
      .matches(/^09[0-9]{9}$/)
      .withMessage("cpNumber must start with 09 and be exactly 11 digits"),
    body("position").isString().trim().notEmpty().withMessage("position required"),
    body("projects").optional().isString().trim(),
    body("branch").optional().isString().trim(),
    body("role").isIn(["ADMIN", "EMPLOYEE"]).withMessage("role is required"),
    body("status").optional().isIn(["ACTIVE", "INACTIVE"]).withMessage("status must be ACTIVE or INACTIVE"),
    body("password")
      .isString()
      .notEmpty()
      .isLength({ min: 8 })
      .withMessage("Password must be at least 8 characters and is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const email = req.body.email.toLowerCase().trim();
    const existingEmail = await User.findOne({ email }).lean();
    if (existingEmail) {
      return res.status(409).json({ message: "Email already exists" });
    }

    const employeeNo = req.body.employeeNo.trim();
    const existingNo = await User.findOne({ employeeNo }).lean();
    if (existingNo) {
      return res.status(409).json({ message: "employeeNo already exists" });
    }

    const passwordHash = await bcrypt.hash(req.body.password, 10);

    const newUser = await User.create({
      role: req.body.role,
      employeeNo,
      fullName: req.body.fullName.trim(),
      email,
      cpNumber: req.body.cpNumber.trim(),
      position: req.body.position.trim(),
      projects: (req.body.projects || "").trim(),
      branch: (req.body.branch || "").trim(),
      status: req.body.status || "ACTIVE",
      passwordHash,
    });

    res.status(201).json({ employee: mapEmployeeRow(newUser) });
  })
);

router.get(
  "/employees",
  [query("q").optional().isString()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const q = (req.query.q || "").trim();
    const filter = { role: { $in: ["EMPLOYEE", "ADMIN"] } };

    if (q) {
      const regex = new RegExp(q, "i");
      filter.$or = [
        { fullName: regex },
        { employeeNo: regex },
        { email: regex },
        { cpNumber: regex },
        { position: regex },
        { role: regex },
      ];
    }

    const users = await User.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    res.json({ employees: users.map(mapEmployeeRow) });
  })
);

router.put(
  "/employees/:id",
  [
    param("id").isString().withMessage("Invalid employee id"),
    body("employeeNo").isString().trim().notEmpty().withMessage("employeeNo required"),
    body("fullName")
      .isString()
      .trim()
      .notEmpty()
      .withMessage("fullName required")
      .matches(/^[A-Za-z\s]+$/)
      .withMessage("fullName must contain letters and spaces only"),
    body("email").isEmail().withMessage("Valid email is required"),
    body("cpNumber")
      .isString()
      .trim()
      .notEmpty()
      .withMessage("cpNumber required")
      .matches(/^09[0-9]{9}$/)
      .withMessage("cpNumber must start with 09 and be exactly 11 digits"),
    body("position").isString().trim().notEmpty().withMessage("position required"),
    body("projects").optional().isString().trim(),
    body("branch").optional().isString().trim(),
    body("role").isIn(["ADMIN", "EMPLOYEE"]).withMessage("role is required"),
    body("status").optional().isIn(["ACTIVE", "INACTIVE"]).withMessage("status must be ACTIVE or INACTIVE"),
    body("password")
      .optional()
      .isString()
      .isLength({ min: 8 })
      .withMessage("Password must be at least 8 characters"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const employeeId = req.params.id;
    if (!isValidObjectId(employeeId)) {
      return res.status(400).json({ message: "Invalid employee id" });
    }

    const employee = await User.findById(employeeId).lean();
    if (!employee) {
      return res.status(404).json({ message: "Employee not found" });
    }

    const email = req.body.email.toLowerCase().trim();
    const existingEmail = await User.findOne({ email, _id: { $ne: employeeId } }).lean();
    if (existingEmail) {
      return res.status(409).json({ message: "Email already exists" });
    }

    const employeeNo = req.body.employeeNo.trim();
    const existingNo = await User.findOne({ employeeNo, _id: { $ne: employeeId } }).lean();
    if (existingNo) {
      return res.status(409).json({ message: "employeeNo already exists" });
    }

    const updateData = {
      role: req.body.role,
      employeeNo,
      fullName: req.body.fullName.trim(),
      email,
      cpNumber: req.body.cpNumber.trim(),
      position: req.body.position.trim(),
      projects: (req.body.projects || "").trim(),
      branch: (req.body.branch || "").trim(),
      status: req.body.status || "ACTIVE",
    };

    if (req.body.password && req.body.password.trim()) {
      updateData.passwordHash = await bcrypt.hash(req.body.password, 10);
    }

    const updated = await User.findByIdAndUpdate(employeeId, updateData, { new: true }).lean();

    return res.json({ employee: mapEmployeeRow(updated) });
  })
);

router.delete(
  "/employees/:id",
  [param("id").isString().withMessage("Invalid employee id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const employeeId = req.params.id;
    if (!isValidObjectId(employeeId)) {
      return res.status(400).json({ message: "Invalid employee id" });
    }

    if (String(req.user.id) === String(employeeId)) {
      return res.status(400).json({ message: "You cannot delete your own account" });
    }

    const employee = await User.findById(employeeId).lean();
    if (!employee) {
      return res.status(404).json({ message: "Employee not found" });
    }

    await User.findByIdAndDelete(employeeId);
    return res.json({ message: "Employee account deleted" });
  })
);

// --- Reports ---

router.get(
  "/reports",
  [
    query("eventType").optional().isString(),
    query("projectName").optional().isString(),
    query("employee").optional().isString(),
    query("from").optional().isISO8601().toDate(),
    query("to").optional().isISO8601().toDate(),
    query("limit").optional().isInt({ min: 1, max: 5000 }),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { projectName, employee, from, to, limit } = req.query;

    const filter = {};

    if (from || to) {
      filter.capturedAt = {};
      if (from) filter.capturedAt.$gte = new Date(from);
      if (to) filter.capturedAt.$lte = new Date(to);
    }
    if (projectName && projectName.trim()) {
      filter.projectName = projectName.trim();
    }

    let employeeIds = null;
    if (employee && employee.trim()) {
      const regex = new RegExp(employee.trim(), "i");
      const matchedUsers = await User.find({
        $or: [{ fullName: regex }, { employeeNo: regex }, { email: regex }],
      })
        .select("_id")
        .lean();
      employeeIds = matchedUsers.map((u) => u._id);
      filter.employeeId = { $in: employeeIds };
    }

    const rowLimit = limit ? Math.min(parseInt(limit, 10), 5000) : 2000;

    const captures = await Capture.find(filter)
      .sort({ capturedAt: -1, createdAt: -1 })
      .limit(rowLimit)
      .populate("employeeId", "fullName employeeNo email role branch")
      .lean();

    const reports = captures.map((c) => ({
      id: c._id,
      employee: c.employeeId
        ? {
            id: c.employeeId._id,
            fullName: c.employeeId.fullName,
            employeeNo: c.employeeId.employeeNo,
            email: c.employeeId.email,
            role: c.employeeId.role,
            branch: c.employeeId.branch || "",
          }
        : null,
      projectId: c.projectId || "",
      projectName: c.projectName || "",
      imageUrl: c.imageUrl,
      lat: Number(c.lat),
      lng: Number(c.lng),
      address: c.address,
      capturedAt: c.capturedAt,
      createdAt: c.createdAt,
    }));

    res.json({ reports });
  })
);

// Viewed report IDs for notification "mark as viewed" (persists after logout)
router.get(
  "/viewed-report-ids",
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id).select("+viewedCaptureIds").lean();
    const ids = (user && user.viewedCaptureIds) ? user.viewedCaptureIds.map((id) => String(id)) : [];
    res.json({ viewedIds: ids });
  })
);

router.post(
  "/reports/:id/viewed",
  [param("id").isString().withMessage("Invalid report id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const captureId = req.params.id;
    if (!isValidObjectId(captureId)) {
      return res.status(400).json({ message: "Invalid report id" });
    }
    const captureExists = await Capture.findById(captureId).select("_id").lean();
    if (!captureExists) {
      return res.status(404).json({ message: "Report not found" });
    }
    await User.findByIdAndUpdate(req.user.id, {
      $addToSet: { viewedCaptureIds: captureId },
    });
    res.json({ ok: true });
  })
);

router.get(
  "/reports/:id",
  [param("id").isString().withMessage("Invalid report id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const reportId = req.params.id;
    if (!isValidObjectId(reportId)) {
      return res.status(400).json({ message: "Invalid report id" });
    }

    const c = await Capture.findById(reportId)
      .populate("employeeId", "fullName employeeNo email role branch")
      .lean();

    if (!c) {
      return res.status(404).json({ message: "Report not found" });
    }

    const report = {
      id: c._id,
      employee: c.employeeId
        ? {
            id: c.employeeId._id,
            fullName: c.employeeId.fullName,
            employeeNo: c.employeeId.employeeNo,
            email: c.employeeId.email,
            role: c.employeeId.role,
            branch: c.employeeId.branch || "",
          }
        : null,
      projectId: c.projectId || "",
      projectName: c.projectName || "",
      imageUrl: c.imageUrl,
      lat: Number(c.lat),
      lng: Number(c.lng),
      address: c.address,
      capturedAt: c.capturedAt,
      createdAt: c.createdAt,
    };

    res.json({ report });
  })
);

// --- Projects ---

router.post(
  "/projects",
  [
    body("name").isString().trim().notEmpty().withMessage("name is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const name = req.body.name.trim();

    const existing = await Project.findOne({ name }).lean();
    if (existing) {
      return res.status(409).json({ message: "Project name already exists" });
    }

    const project = await Project.create({
      name,
      createdBy: req.user.id || null,
    });

    res.status(201).json({ project });
  })
);

router.get(
  "/projects",
  [query("q").optional().isString()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const q = (req.query.q || "").trim();
    const filter = {};
    if (q) {
      filter.name = new RegExp(q, "i");
    }

    const projects = await Project.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    const mapped = projects.map((p) => ({
      id: p._id,
      name: p.name,
      createdAt: p.createdAt,
    }));

    res.json({ projects: mapped });
  })
);

router.put(
  "/projects/:id",
  [
    param("id").isString().withMessage("Invalid project id"),
    body("name").isString().trim().notEmpty().withMessage("name is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const projectId = req.params.id;
    if (!isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Invalid project id" });
    }

    const project = await Project.findById(projectId).lean();
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const name = req.body.name.trim();
    const existing = await Project.findOne({ name, _id: { $ne: projectId } }).lean();
    if (existing) {
      return res.status(409).json({ message: "Project name already exists" });
    }

    const updated = await Project.findByIdAndUpdate(projectId, { name }, { new: true }).lean();
    res.json({
      project: {
        id: updated._id,
        name: updated.name,
        designation: updated.designation,
        createdBy: updated.createdBy,
        createdAt: updated.createdAt,
      },
    });
  })
);

router.delete(
  "/projects/:id",
  [param("id").isString().withMessage("Invalid project id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const projectId = req.params.id;
    if (!isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Invalid project id" });
    }

    const project = await Project.findById(projectId).lean();
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    await Project.findByIdAndDelete(projectId);
    res.json({ message: "Project deleted" });
  })
);

// --- Designations ---

router.post(
  "/designations",
  [body("name").isString().trim().notEmpty().withMessage("name is required")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const name = req.body.name.trim();
    const existing = await Designation.findOne({ name }).lean();
    if (existing) {
      return res.status(409).json({ message: "Designation already exists" });
    }

    const designation = await Designation.create({ name });
    res.status(201).json({ designation });
  })
);

router.get(
  "/designations",
  [query("q").optional().isString()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const q = (req.query.q || "").trim();
    const filter = {};
    if (q) {
      filter.name = new RegExp(q, "i");
    }

    const designations = await Designation.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    const mapped = designations.map((d) => ({
      id: d._id,
      name: d.name,
      createdAt: d.createdAt,
    }));

    res.json({ designations: mapped });
  })
);

router.put(
  "/designations/:id",
  [
    param("id").isString().withMessage("Invalid designation id"),
    body("name").isString().trim().notEmpty().withMessage("name is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const designationId = req.params.id;
    if (!isValidObjectId(designationId)) {
      return res.status(400).json({ message: "Invalid designation id" });
    }

    const designation = await Designation.findById(designationId).lean();
    if (!designation) {
      return res.status(404).json({ message: "Designation not found" });
    }

    const name = req.body.name.trim();
    const existing = await Designation.findOne({ name, _id: { $ne: designationId } }).lean();
    if (existing) {
      return res.status(409).json({ message: "Designation already exists" });
    }

    const updated = await Designation.findByIdAndUpdate(designationId, { name }, { new: true }).lean();
    res.json({
      designation: {
        id: updated._id,
        name: updated.name,
        createdAt: updated.createdAt,
      },
    });
  })
);

router.delete(
  "/designations/:id",
  [param("id").isString().withMessage("Invalid designation id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const designationId = req.params.id;
    if (!isValidObjectId(designationId)) {
      return res.status(400).json({ message: "Invalid designation id" });
    }

    const designation = await Designation.findById(designationId).lean();
    if (!designation) {
      return res.status(404).json({ message: "Designation not found" });
    }

    await Designation.findByIdAndDelete(designationId);
    res.json({ message: "Designation deleted" });
  })
);

module.exports = router;
