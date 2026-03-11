const express = require("express");
const bcrypt = require("bcryptjs");
const { body, query, param } = require("express-validator");
const User = require("../models/User");
const Report = require("../models/Report");
const Project = require("../models/Project");
const Designation = require("../models/Designation");
const { requireAuth, requireRole } = require("../middleware/auth");
const validateRequest = require("../middleware/validate");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.use(requireAuth, requireRole("ADMIN"));

router.post(
  "/employees",
  [
    body("employeeNo").isString().trim().notEmpty().withMessage("employeeNo required"),
    body("fullName").isString().trim().notEmpty().withMessage("fullName required"),
    body("email").isEmail().withMessage("Valid email is required"),
    body("cpNumber").isString().trim().notEmpty().withMessage("cpNumber required"),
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
    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
      return res.status(409).json({ message: "Email already exists" });
    }

    const employeeNo = req.body.employeeNo.trim();
    const existingNo = await User.findOne({ employeeNo });
    if (existingNo) {
      return res.status(409).json({ message: "employeeNo already exists" });
    }

    const plainPassword = req.body.password;
    const passwordHash = await bcrypt.hash(plainPassword, 10);
    const role = req.body.role;

    const employee = await User.create({
      role,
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

    const response = {
      employee: {
        id: employee._id.toString(),
        role: employee.role,
        employeeNo: employee.employeeNo,
        fullName: employee.fullName,
        email: employee.email,
        cpNumber: employee.cpNumber || "",
        position: employee.position || "",
        projects: employee.projects || "",
        branch: employee.branch || "",
        status: employee.status,
        createdAt: employee.createdAt,
      },
    };

    res.status(201).json(response);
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

    const employees = await User.find(filter)
      .select("_id employeeNo fullName email cpNumber position role projects branch status createdAt")
      .sort({ createdAt: -1 })
      .limit(200);

    res.json({ employees });
  })
);

router.put(
  "/employees/:id",
  [
    param("id").isMongoId().withMessage("Invalid employee id"),
    body("employeeNo").isString().trim().notEmpty().withMessage("employeeNo required"),
    body("fullName").isString().trim().notEmpty().withMessage("fullName required"),
    body("email").isEmail().withMessage("Valid email is required"),
    body("cpNumber").isString().trim().notEmpty().withMessage("cpNumber required"),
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
    const employee = await User.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ message: "Employee not found" });
    }

    const email = req.body.email.toLowerCase().trim();
    const existingEmail = await User.findOne({ email, _id: { $ne: employee._id } });
    if (existingEmail) {
      return res.status(409).json({ message: "Email already exists" });
    }

    const employeeNo = req.body.employeeNo.trim();
    const existingNo = await User.findOne({
      employeeNo,
      _id: { $ne: employee._id },
    });
    if (existingNo) {
      return res.status(409).json({ message: "employeeNo already exists" });
    }

    employee.role = req.body.role;
    employee.employeeNo = employeeNo;
    employee.fullName = req.body.fullName.trim();
    employee.email = email;
    employee.cpNumber = req.body.cpNumber.trim();
    employee.position = req.body.position.trim();
    employee.projects = (req.body.projects || "").trim();
    employee.branch = (req.body.branch || "").trim();
    if (req.body.status) {
      employee.status = req.body.status;
    }

    if (req.body.password && req.body.password.trim()) {
      employee.passwordHash = await bcrypt.hash(req.body.password, 10);
    }

    await employee.save();

    return res.json({
      employee: {
        id: employee._id.toString(),
        role: employee.role,
        employeeNo: employee.employeeNo,
        fullName: employee.fullName,
        email: employee.email,
        cpNumber: employee.cpNumber || "",
        position: employee.position || "",
        projects: employee.projects || "",
        branch: employee.branch || "",
        status: employee.status,
        createdAt: employee.createdAt,
      },
    });
  })
);

router.delete(
  "/employees/:id",
  [param("id").isMongoId().withMessage("Invalid employee id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    if (req.user.id === req.params.id) {
      return res.status(400).json({ message: "You cannot delete your own account" });
    }

    const employee = await User.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ message: "Employee not found" });
    }

    await employee.deleteOne();
    return res.json({ message: "Employee account deleted" });
  })
);

router.get(
  "/reports",
  [
    query("eventType").optional().isString(),
    query("employee").optional().isString(),
    query("from").optional().isISO8601().toDate(),
    query("to").optional().isISO8601().toDate(),
    query("limit").optional().isInt({ min: 1, max: 50 }),
    query("unviewed").optional().isString(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const filter = {};
    const { eventType, employee, from, to, limit, unviewed } = req.query;

    if (eventType && eventType.trim()) {
      filter.eventType = eventType.trim();
    }

    if (from || to) {
      filter.capturedAt = {};
      if (from) {
        filter.capturedAt.$gte = new Date(from);
      }
      if (to) {
        filter.capturedAt.$lte = new Date(to);
      }
    }

    if (unviewed === "true") {
      filter.viewedBy = { $ne: req.user.id };
    }

    if (employee && employee.trim()) {
      const regex = new RegExp(employee.trim(), "i");
      const matchingEmployees = await User.find({
        role: "EMPLOYEE",
        $or: [{ fullName: regex }, { employeeNo: regex }, { email: regex }],
      }).select("_id");

      if (!matchingEmployees.length) {
        return res.json({ reports: [] });
      }

      filter.employee = { $in: matchingEmployees.map((e) => e._id) };
    }

    let query = Report.find(filter)
      .populate("employee", "fullName employeeNo email role branch")
      .sort({ capturedAt: -1, createdAt: -1 });

    if (limit) {
      query = query.limit(parseInt(limit, 10));
    }

    const reports = await query;
    res.json({ reports });
  })
);

router.patch(
  "/reports/:id/view",
  [param("id").isMongoId().withMessage("Invalid report id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const report = await Report.findById(req.params.id);
    if (!report) {
      return res.status(404).json({ message: "Report not found" });
    }

    if (!report.viewedBy.some((uid) => uid.toString() === req.user.id)) {
      report.viewedBy.push(req.user.id);
      await report.save();
    }

    res.json({ message: "Report marked as viewed" });
  })
);

router.get(
  "/reports/:id",
  [param("id").isMongoId().withMessage("Invalid report id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const report = await Report.findById(req.params.id).populate(
      "employee",
      "fullName employeeNo email role branch"
    );

    if (!report) {
      return res.status(404).json({ message: "Report not found" });
    }

    res.json({ report });
  })
);

router.post(
  "/projects",
  [
    body("name").isString().trim().notEmpty().withMessage("name is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const name = req.body.name.trim();

    const existing = await Project.findOne({ name });
    if (existing) {
      return res.status(409).json({ message: "Project name already exists" });
    }

    const project = await Project.create({
      name,
      createdBy: req.user.id || undefined,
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
      const regex = new RegExp(q, "i");
      filter.name = regex;
    }

    const projects = await Project.find(filter)
      .select("_id name createdAt")
      .sort({ createdAt: -1 })
      .limit(200);

    res.json({ projects });
  })
);

router.put(
  "/projects/:id",
  [
    param("id").isMongoId().withMessage("Invalid project id"),
    body("name").isString().trim().notEmpty().withMessage("name is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const name = req.body.name.trim();
    const existing = await Project.findOne({
      name,
      _id: { $ne: project._id },
    });
    if (existing) {
      return res.status(409).json({ message: "Project name already exists" });
    }

    project.name = name;
    await project.save();

    res.json({ project });
  })
);

router.post(
  "/designations",
  [body("name").isString().trim().notEmpty().withMessage("name is required")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const name = req.body.name.trim();
    const existing = await Designation.findOne({ name });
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
      const regex = new RegExp(q, "i");
      filter.name = regex;
    }
    const designations = await Designation.find(filter)
      .select("_id name createdAt")
      .sort({ createdAt: -1 })
      .limit(200);
    res.json({ designations });
  })
);

router.put(
  "/designations/:id",
  [
    param("id").isMongoId().withMessage("Invalid designation id"),
    body("name").isString().trim().notEmpty().withMessage("name is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const designation = await Designation.findById(req.params.id);
    if (!designation) {
      return res.status(404).json({ message: "Designation not found" });
    }
    const name = req.body.name.trim();
    const existing = await Designation.findOne({
      name,
      _id: { $ne: designation._id },
    });
    if (existing) {
      return res.status(409).json({ message: "Designation already exists" });
    }
    designation.name = name;
    await designation.save();
    res.json({ designation });
  })
);

router.delete(
  "/designations/:id",
  [param("id").isMongoId().withMessage("Invalid designation id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const designation = await Designation.findById(req.params.id);
    if (!designation) {
      return res.status(404).json({ message: "Designation not found" });
    }
    await designation.deleteOne();
    res.json({ message: "Designation deleted" });
  })
);

router.delete(
  "/projects/:id",
  [param("id").isMongoId().withMessage("Invalid project id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }
    await project.deleteOne();
    res.json({ message: "Project deleted" });
  })
);

module.exports = router;
