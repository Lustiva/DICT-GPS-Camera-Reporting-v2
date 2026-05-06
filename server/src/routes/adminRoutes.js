const express = require("express");
const path = require("path");
const multer = require("multer");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const nodemailer = require("nodemailer");
const { body, query, param } = require("express-validator");
const User = require("../models/User");
const Project = require("../models/Project");
const Capture = require("../models/Capture");
const Designation = require("../models/Designation");
const AdminActivity = require("../models/AdminActivity");
const AppSetting = require("../models/AppSetting");
const { requireAuth, requireRole, requireSystemAdmin } = require("../middleware/auth");
const validateRequest = require("../middleware/validate");
const asyncHandler = require("../utils/asyncHandler");
const { getClientIp } = require("../utils/clientIp");
const {
  isGlobalAdmin,
  projectScopedAllowedNames,
  mergeProjectsFilter,
  mergeCaptureFilter,
  canAccessProjectName,
  canAccessProjectId,
  parseAdminProjectIdsFromBody,
  assertEmployeeProjectsAllowed,
} = require("../utils/adminAccess");

const router = express.Router();

router.use(requireAuth, requireRole("ADMIN"));

const uploadsDir = path.join(__dirname, "../../uploads");
const profileUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname) || ".jpg";
      cb(null, `employee-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Only image uploads are allowed"));
    }
    cb(null, true);
  },
});

function isValidObjectId(val) {
  return mongoose.Types.ObjectId.isValid(val);
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mapEmployeeRow(user) {
  const row = {
    id: String(user._id ?? user.id ?? ""),
    role: user.role,
    employeeNo: user.employeeNo,
    fullName: user.fullName,
    email: user.email,
    cpNumber: user.cpNumber || "",
    position: user.position || "",
    projects: user.projects || "",
    branch: user.branch || "",
    profileImageUrl: user.profileImageUrl || "",
    status: user.status,
    createdAt: user.createdAt,
  };
  if (user.role === "ADMIN") {
    row.adminScope =
      String(user.adminScope || "SYSTEM").toUpperCase() === "PROJECT" ? "PROJECT" : "SYSTEM";
    row.adminProjectIds = (user.adminProjectIds || []).map((id) => String(id));
  }
  return row;
}

function buildEmployeeListFilter(reqUser, q, projectName) {
  const names = projectScopedAllowedNames(reqUser);
  let filter = {};

  if (isGlobalAdmin(reqUser)) {
    filter.role = { $in: ["EMPLOYEE", "ADMIN"] };
    if (projectName) {
      filter.projects = projectName;
    }
  } else {
    if (!names.length) {
      return { _id: { $in: [] } };
    }
    filter.role = "EMPLOYEE";
    filter.projects = projectName ? projectName : { $in: names };
  }

  if (q) {
    const regex = new RegExp(q, "i");
    const orClause = [
      { fullName: regex },
      { employeeNo: regex },
      { email: regex },
      { cpNumber: regex },
      { position: regex },
      { role: regex },
    ];
    filter = { $and: [filter, { $or: orClause }] };
  }

  return filter;
}

router.post(
  "/employees",
  profileUpload.single("profileImage"),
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
    body("adminScope").optional().isIn(["SYSTEM", "PROJECT"]),
    body("adminProjectIds")
      .optional()
      .custom((value) => {
        if (value === undefined || value === null || value === "") return true;
        if (Array.isArray(value)) return true;
        if (typeof value === "string") {
          try {
            return Array.isArray(JSON.parse(value));
          } catch {
            return false;
          }
        }
        return false;
      })
      .withMessage("adminProjectIds must be an array or JSON array string"),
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

    const rawPassword = req.body.password;
    const passwordHash = await bcrypt.hash(rawPassword, 10);

    const isSys = isGlobalAdmin(req.user);
    let role = req.body.role;
    let adminScope = "SYSTEM";
    let adminProjectIds = [];

    if (!isSys) {
      role = "EMPLOYEE";
      const projCheck = assertEmployeeProjectsAllowed(req.user, req.body.projects);
      if (!projCheck.ok) {
        return res.status(403).json({ message: projCheck.message });
      }
    } else if (role === "ADMIN") {
      adminScope = req.body.adminScope === "PROJECT" ? "PROJECT" : "SYSTEM";
      adminProjectIds = parseAdminProjectIdsFromBody(req.body);
      if (adminScope === "PROJECT") {
        if (!adminProjectIds.length) {
          return res
            .status(400)
            .json({ message: "Project administrators must be assigned at least one project." });
        }
        const oidList = adminProjectIds.map((id) => new mongoose.Types.ObjectId(id));
        const count = await Project.countDocuments({ _id: { $in: oidList } });
        if (count !== adminProjectIds.length) {
          return res.status(400).json({ message: "One or more project ids are invalid." });
        }
      }
    }

    const newUser = await User.create({
      role,
      employeeNo,
      fullName: req.body.fullName.trim(),
      email,
      cpNumber: req.body.cpNumber.trim(),
      position: req.body.position.trim(),
      projects: (req.body.projects || "").trim(),
      branch: (req.body.branch || "").trim(),
      profileImageUrl: req.file ? `/uploads/${req.file.filename}` : "",
      status: req.body.status || "ACTIVE",
      passwordHash,
      adminScope: role === "ADMIN" ? adminScope : "SYSTEM",
      adminProjectIds: role === "ADMIN" && adminScope === "PROJECT" ? adminProjectIds : [],
    });
    res.status(201).json({ employee: mapEmployeeRow(newUser) });

    // Send welcome email with credentials (non-blocking)
    try {
      if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
        const transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT) || 587,
          secure: Number(process.env.SMTP_PORT) === 465,
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
          },
        });

        const loginIdentifier = newUser.email;
        const subject = "Your DICT GPS Camera employee account";

        const textBody = [
          `Hello ${newUser.fullName},`,
          "",
          "Your employee account has been created by the administrator.",
          "",
          `Username (email): ${loginIdentifier}`,
          `Password: ${rawPassword}`,
          "",
          "For security, please log in and change your password as soon as possible.",
        ].join("\n");

        const htmlBody = `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
            <div style="background-color: #1e293b; padding: 20px; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 22px;">DICT GPS Camera Reporting</h1>
            </div>
            <div style="padding: 24px; background-color: #ffffff;">
              <h2 style="color: #0f172a; margin-top: 0; font-size: 18px;">Your employee account is ready</h2>
              <p style="color: #475569; font-size: 14px; line-height: 1.6;">
                Hello <strong>${newUser.fullName}</strong>,
              </p>
              <p style="color: #475569; font-size: 14px; line-height: 1.6;">
                An administrator has created an account for you in the DICT GPS Camera Reporting System.
              </p>
              <div style="background-color: #f8fafc; border-radius: 6px; padding: 16px; margin: 20px 0; border: 1px solid #e2e8f0;">
                <p style="color: #0f172a; font-size: 14px; margin: 0 0 8px 0;"><strong>Login details</strong></p>
                <p style="color: #475569; font-size: 14px; margin: 0;">
                  <strong>Username (email):</strong> ${loginIdentifier}<br/>
                  <strong>Password:</strong> ${rawPassword}
                </p>
              </div>
              <p style="color: #dc2626; font-size: 13px; line-height: 1.6; margin-top: 0;">
                For your security, please log in and change your password immediately after your first sign in.
              </p>
            </div>
            <div style="background-color: #f8fafc; padding: 14px; text-align: center; border-top: 1px solid #e5e7eb;">
              <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                &copy; ${new Date().getFullYear()} DICT GPS Camera Reporting System
              </p>
            </div>
          </div>
        `;

        await transporter.sendMail({
          from: process.env.SMTP_USER,
          to: newUser.email,
          subject,
          text: textBody,
          html: htmlBody,
        });
      } else {
        console.warn("[EMAIL] SMTP environment variables are not fully configured. Skipping employee credential email.");
      }
    } catch (emailErr) {
      console.error("[EMAIL] Failed to send employee credential email:", emailErr);
    }
  })
);

router.get(
  "/employees",
  [
    query("q").optional().isString(),
    query("projectName").optional().isString(),
    query("page").optional().isInt({ min: 1 }),
    query("pageSize").optional().isInt({ min: 1, max: 100 }),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const q = (req.query.q || "").trim();
    const projectName = (req.query.projectName || "").trim();

    if (!isGlobalAdmin(req.user) && projectName) {
      const names = projectScopedAllowedNames(req.user);
      if (!names.includes(projectName)) {
        return res.status(403).json({ message: "You do not have access to that project." });
      }
    }

    const filter = buildEmployeeListFilter(req.user, q, projectName);

    const pageRaw = req.query.page;
    const pageSizeRaw = req.query.pageSize;
    const pageNum =
      pageRaw != null && pageRaw !== "" ? parseInt(String(pageRaw), 10) : null;
    const pageSizeNum =
      pageSizeRaw != null && pageSizeRaw !== ""
        ? parseInt(String(pageSizeRaw), 10)
        : null;

    if (
      pageNum != null &&
      !Number.isNaN(pageNum) &&
      pageSizeNum != null &&
      !Number.isNaN(pageSizeNum)
    ) {
      const ps = Math.min(Math.max(pageSizeNum, 1), 100);
      const pg = Math.max(pageNum, 1);
      const total = await User.countDocuments(filter);
      const skip = (pg - 1) * ps;
      const users = await User.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(ps)
        .lean();

      const projectAgg = await User.aggregate([
        { $match: filter },
        { $group: { _id: "$projects", count: { $sum: 1 } } },
      ]);
      const projectCounts = {};
      for (const row of projectAgg) {
        const key = row._id == null || row._id === "" ? "" : String(row._id);
        projectCounts[key] = row.count;
      }

      const totalPages = Math.max(1, Math.ceil(total / ps));
      return res.json({
        employees: users.map(mapEmployeeRow),
        total,
        page: pg,
        pageSize: ps,
        totalPages,
        projectCounts,
      });
    }

    const users = await User.find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    res.json({ employees: users.map(mapEmployeeRow) });
  })
);

router.get(
  "/employees/:id",
  [param("id").isString().withMessage("Invalid employee id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const employeeId = req.params.id;
    if (!isValidObjectId(employeeId)) {
      return res.status(400).json({ message: "Invalid employee id" });
    }

    const user = await User.findById(employeeId).lean();
    if (!user || !["EMPLOYEE", "ADMIN"].includes(user.role)) {
      return res.status(404).json({ message: "Employee not found" });
    }

    if (!isGlobalAdmin(req.user)) {
      if (user.role === "ADMIN") {
        return res.status(404).json({ message: "Employee not found" });
      }
      const names = projectScopedAllowedNames(req.user);
      const proj = (user.projects || "").trim();
      if (!names.includes(proj)) {
        return res.status(404).json({ message: "Employee not found" });
      }
    }

    return res.json({ employee: mapEmployeeRow(user) });
  })
);

router.put(
  "/employees/:id",
  profileUpload.single("profileImage"),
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
    body("adminScope").optional().isIn(["SYSTEM", "PROJECT"]),
    body("adminProjectIds")
      .optional()
      .custom((value) => {
        if (value === undefined || value === null || value === "") return true;
        if (Array.isArray(value)) return true;
        if (typeof value === "string") {
          try {
            return Array.isArray(JSON.parse(value));
          } catch {
            return false;
          }
        }
        return false;
      })
      .withMessage("adminProjectIds must be an array or JSON array string"),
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

    if (!isGlobalAdmin(req.user)) {
      if (employee.role === "ADMIN") {
        return res.status(403).json({ message: "You cannot modify administrator accounts." });
      }
      const names = projectScopedAllowedNames(req.user);
      const prevProj = (employee.projects || "").trim();
      if (!names.includes(prevProj)) {
        return res.status(404).json({ message: "Employee not found" });
      }
      if (req.body.role !== "EMPLOYEE") {
        return res.status(403).json({ message: "You cannot assign the administrator role." });
      }
      const projCheck = assertEmployeeProjectsAllowed(req.user, req.body.projects);
      if (!projCheck.ok) {
        return res.status(403).json({ message: projCheck.message });
      }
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

    if (isGlobalAdmin(req.user)) {
      if (req.body.role === "ADMIN") {
        const adminScope = req.body.adminScope === "PROJECT" ? "PROJECT" : "SYSTEM";
        const adminProjectIds = parseAdminProjectIdsFromBody(req.body);
        updateData.adminScope = adminScope;
        if (adminScope === "PROJECT") {
          if (!adminProjectIds.length) {
            return res
              .status(400)
              .json({ message: "Project administrators must be assigned at least one project." });
          }
          const oidList = adminProjectIds.map((id) => new mongoose.Types.ObjectId(id));
          const count = await Project.countDocuments({ _id: { $in: oidList } });
          if (count !== adminProjectIds.length) {
            return res.status(400).json({ message: "One or more project ids are invalid." });
          }
          updateData.adminProjectIds = adminProjectIds;
        } else {
          updateData.adminProjectIds = [];
        }
      } else {
        updateData.adminScope = "SYSTEM";
        updateData.adminProjectIds = [];
      }
    }

    if (req.body.password && req.body.password.trim()) {
      updateData.passwordHash = await bcrypt.hash(req.body.password, 10);
    }

    if (req.file) {
      updateData.profileImageUrl = `/uploads/${req.file.filename}`;
    }

    const updated = await User.findByIdAndUpdate(employeeId, updateData, { returnDocument: "after" }).lean();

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

    if (!isGlobalAdmin(req.user)) {
      if (employee.role === "ADMIN") {
        return res.status(403).json({ message: "You cannot delete administrator accounts." });
      }
      const names = projectScopedAllowedNames(req.user);
      const proj = (employee.projects || "").trim();
      if (!names.includes(proj)) {
        return res.status(404).json({ message: "Employee not found" });
      }
    }

    await User.findByIdAndDelete(employeeId);
    return res.json({ message: "Employee account deleted" });
  })
);

// --- Reports ---

function mapCaptureToReport(c) {
  return {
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
}

router.get(
  "/analytics",
  asyncHandler(async (req, res) => {
    const filter = mergeCaptureFilter(req.user, {});

    // 1. Reports Over Time (Last 7 days)
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(today.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const timeFilter = { ...filter, capturedAt: { $gte: sevenDaysAgo, $lte: today } };
    
    const dailyAgg = await Capture.aggregate([
      { $match: timeFilter },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$capturedAt", timezone: "Asia/Manila" }
          },
          count: { $sum: 1 }
        }
      }
    ]);

    const reportsOverTime = [];
    const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    
    // Backfill 7 days
    for (let i = 0; i < 7; i++) {
      const d = new Date(sevenDaysAgo);
      d.setDate(d.getDate() + i);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;
      const dayName = dayNames[d.getDay()];
      
      const found = dailyAgg.find(a => a._id === dateStr);
      reportsOverTime.push({
        date: dayName,
        reports: found ? found.count : 0
      });
    }

    // 2. Project Distribution — exclude captures with no real project
    const EXCLUDED_PROJECT_NAMES = ["No Active Project", "", null];
    const projectAgg = await Capture.aggregate([
      {
        $match: {
          ...filter,
          projectName: { $nin: EXCLUDED_PROJECT_NAMES, $exists: true }
        }
      },
      { $group: { _id: "$projectName", value: { $sum: 1 } } },
      { $sort: { value: -1 } },
      { $limit: 5 }
    ]);
    const projectDistribution = projectAgg.map(p => ({
      name: p._id,
      value: p.value
    }));

    // 3. Recent Activity & Map Markers
    const recentCaptures = await Capture.find(filter)
      .sort({ capturedAt: -1, createdAt: -1 })
      .limit(100) // fetch 100 for map
      .populate("employeeId", "fullName employeeNo email role branch")
      .lean();
    
    const recentActivity = [];
    const mapMarkers = [];

    // Top 5 for recent activity
    for (let i = 0; i < Math.min(5, recentCaptures.length); i++) {
      const c = recentCaptures[i];
      const userName = c.employeeId ? c.employeeId.fullName : "Unknown User";
      const projectName = c.projectName || "Unassigned";
      recentActivity.push({
        id: c._id.toString(),
        user: userName,
        project: projectName,
        time: c.capturedAt.toISOString(),
      });
    }

    // Unique locations (avoid overlapping pins)
    const seenLocations = new Set();
    for (const c of recentCaptures) {
      if (c.lat && c.lng) {
        // Rounding to 3 decimal places (~111 meters) to group closely stacked pins in the same general area
        const locKey = `${Number(c.lat).toFixed(3)},${Number(c.lng).toFixed(3)}`;
        if (!seenLocations.has(locKey)) {
          seenLocations.add(locKey);
          const userName = c.employeeId ? c.employeeId.fullName : "Unknown User";
          const projectName = c.projectName || "Unassigned";
          mapMarkers.push({
            id: c._id.toString(),
            lat: Number(c.lat),
            lng: Number(c.lng),
            title: `Report by ${userName} at ${projectName}`,
            address: c.address || "Unknown Location",
          });
        }
      }
    }

    res.json({
      reportsOverTime,
      projectDistribution,
      recentActivity,
      mapMarkers
    });
  })
);

router.get(
  "/reports",
  [
    query("eventType").optional().isString(),
    query("projectName").optional().isString(),
    query("employee").optional().isString(),
    query("employeeId").optional().isString(),
    query("from").optional().isISO8601().toDate(),
    query("to").optional().isISO8601().toDate(),
    query("limit").optional().isInt({ min: 1, max: 5000 }),
    query("page").optional().isInt({ min: 1 }),
    query("pageSize").optional().isInt({ min: 1, max: 100 }),
    query("countOnly").optional().isIn(["1", "true", "0", "false"]),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { projectName, employee, employeeId, from, to, limit, page, pageSize, countOnly } = req.query;

    const filter = {};

    if (from || to) {
      filter.capturedAt = {};
      if (from) filter.capturedAt.$gte = new Date(from);
      if (to) filter.capturedAt.$lte = new Date(to);
    }
    if (projectName && projectName.trim()) {
      const pn = projectName.trim();
      if (!canAccessProjectName(req.user, pn)) {
        return res.status(403).json({ message: "You do not have access to that project." });
      }
      filter.projectName = pn;
    }

    if (employeeId && isValidObjectId(employeeId)) {
      filter.employeeId = employeeId;
    } else if (employee && employee.trim()) {
      const regex = new RegExp(employee.trim(), "i");
      const matchedUsers = await User.find({
        $or: [{ fullName: regex }, { employeeNo: regex }, { email: regex }],
      })
        .select("_id")
        .lean();
      employeeIds = matchedUsers.map((u) => u._id);
      filter.employeeId = { $in: employeeIds };
    }

    const scopedFilter = mergeCaptureFilter(req.user, filter);

    const countOnlyFlag = countOnly === "1" || countOnly === "true";
    if (countOnlyFlag) {
      const total = await Capture.countDocuments(scopedFilter);
      return res.json({ total });
    }

    const pageNum = page != null && page !== "" ? parseInt(page, 10) : null;
    const pageSizeNum = pageSize != null && pageSize !== "" ? parseInt(pageSize, 10) : null;

    if (
      pageNum != null &&
      !Number.isNaN(pageNum) &&
      pageSizeNum != null &&
      !Number.isNaN(pageSizeNum)
    ) {
      const ps = Math.min(Math.max(pageSizeNum, 1), 100);
      const pg = Math.max(pageNum, 1);
      const total = await Capture.countDocuments(scopedFilter);
      const skip = (pg - 1) * ps;

      const captures = await Capture.find(scopedFilter)
        .sort({ capturedAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(ps)
        .populate("employeeId", "fullName employeeNo email role branch")
        .lean();

      const projectAgg = await Capture.aggregate([
        { $match: scopedFilter },
        { $group: { _id: "$projectName", count: { $sum: 1 } } },
      ]);
      const projectCounts = {};
      for (const row of projectAgg) {
        const key = row._id == null || row._id === "" ? "" : String(row._id);
        projectCounts[key] = row.count;
      }

      const employeeAgg = await Capture.aggregate([
        { $match: scopedFilter },
        { $group: { _id: "$employeeId", count: { $sum: 1 } } },
      ]);
      const employeeCounts = {};
      for (const row of employeeAgg) {
        const key = row._id == null || row._id === "" ? "" : String(row._id);
        employeeCounts[key] = row.count;
      }

      const reports = captures.map((c) => mapCaptureToReport(c));
      const totalPages = Math.max(1, Math.ceil(total / ps));

      return res.json({
        reports,
        total,
        page: pg,
        pageSize: ps,
        totalPages,
        projectCounts,
        employeeCounts,
      });
    }

    const rowLimit = limit ? Math.min(parseInt(limit, 10), 5000) : 2000;

    const captures = await Capture.find(scopedFilter)
      .sort({ capturedAt: -1, createdAt: -1 })
      .limit(rowLimit)
      .populate("employeeId", "fullName employeeNo email role branch")
      .lean();

    const reports = captures.map((c) => mapCaptureToReport(c));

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
    const captureRow = await Capture.findById(captureId).select("projectName").lean();
    if (!captureRow) {
      return res.status(404).json({ message: "Report not found" });
    }
    if (!canAccessProjectName(req.user, captureRow.projectName || "")) {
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

    if (!canAccessProjectName(req.user, c.projectName || "")) {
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

router.patch(
  "/app-settings/auto-send-report",
  requireSystemAdmin,
  [
    body("enabled").isBoolean().withMessage("enabled is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const enabled = Boolean(req.body.enabled);
    const setting = await AppSetting.findOneAndUpdate(
      { key: "global" },
      {
        $set: { autoSendReport: enabled },
        $setOnInsert: { key: "global" },
      },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true }
    ).lean();

    res.json({ autoSendReport: Boolean(setting?.autoSendReport) });
  })
);

// --- Admin Activity Log ---

router.post(
  "/activity-log",
  [body("action").isString().trim().notEmpty().withMessage("action is required")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const action = req.body.action.trim();
    const userLabel =
      (req.user && req.user.fullName) ||
      (req.user && req.user.email) ||
      "Admin";
    const employeeNo = (req.user && req.user.employeeNo) || "N/A";
    const branch = (req.user && req.user.branch) || "";
    const ipAddress = getClientIp(req);

    const entry = await AdminActivity.create({
      action,
      user: userLabel,
      employeeNo,
      branch,
      ipAddress: ipAddress || "",
    });

    res.status(201).json({
      entry: {
        id: entry._id,
        action: entry.action,
        user: entry.user,
        employeeNo: entry.employeeNo,
        branch: entry.branch,
        ipAddress: entry.ipAddress || "",
        timestamp: entry.createdAt,
      },
    });
  })
);

router.get(
  "/activity-log",
  requireSystemAdmin,
  [
    query("page").optional().isInt({ min: 1 }),
    query("pageSize").optional().isInt({ min: 1, max: 100 }),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const pageRaw = req.query.page;
    const pageSizeRaw = req.query.pageSize;
    const pageNum =
      pageRaw != null && pageRaw !== "" ? parseInt(String(pageRaw), 10) : null;
    const pageSizeNum =
      pageSizeRaw != null && pageSizeRaw !== ""
        ? parseInt(String(pageSizeRaw), 10)
        : null;

    const mapRow = (e) => ({
      id: e._id,
      action: e.action,
      user: e.user || "Admin",
      employeeNo: e.employeeNo,
      branch: e.branch || "",
      ipAddress: e.ipAddress || "",
      timestamp: e.createdAt,
    });

    if (
      pageNum != null &&
      !Number.isNaN(pageNum) &&
      pageSizeNum != null &&
      !Number.isNaN(pageSizeNum)
    ) {
      const ps = Math.min(Math.max(pageSizeNum, 1), 100);
      const pg = Math.max(pageNum, 1);
      const total = await AdminActivity.countDocuments({});
      const skip = (pg - 1) * ps;
      const rows = await AdminActivity.find({})
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(ps)
        .lean();
      const mapped = rows.map(mapRow);
      const totalPages = Math.max(1, Math.ceil(total / ps));
      return res.json({
        entries: mapped,
        total,
        page: pg,
        pageSize: ps,
        totalPages,
      });
    }

    const entries = await AdminActivity.find({})
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    const mapped = entries.map(mapRow);
    res.json({ entries: mapped });
  })
);

// --- Projects ---

router.post(
  "/projects",
  requireSystemAdmin,
  [
    body("name").isString().trim().notEmpty().withMessage("name is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const name = req.body.name.trim();

    const existingCi = await Project.findOne({
      name: new RegExp(`^${escapeRegex(name)}$`, "i"),
    }).lean();
    if (existingCi) {
      return res.status(409).json({
        message: "A project with this name already exists (matching is case-insensitive).",
      });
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
  [
    query("q").optional().isString(),
    query("page").optional().isInt({ min: 1 }),
    query("pageSize").optional().isInt({ min: 1, max: 100 }),
    query("limit").optional().isInt({ min: 1, max: 5000 }),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const q = (req.query.q || "").trim();
    let filter = {};
    if (q) {
      filter.name = new RegExp(q, "i");
    }
    filter = mergeProjectsFilter(req.user, filter);

    const pageRaw = req.query.page;
    const pageSizeRaw = req.query.pageSize;
    const pageNum =
      pageRaw != null && pageRaw !== "" ? parseInt(String(pageRaw), 10) : null;
    const pageSizeNum =
      pageSizeRaw != null && pageSizeRaw !== ""
        ? parseInt(String(pageSizeRaw), 10)
        : null;

    if (
      pageNum != null &&
      !Number.isNaN(pageNum) &&
      pageSizeNum != null &&
      !Number.isNaN(pageSizeNum)
    ) {
      const ps = Math.min(Math.max(pageSizeNum, 1), 100);
      const pg = Math.max(pageNum, 1);
      const total = await Project.countDocuments(filter);
      const skip = (pg - 1) * ps;
      const projects = await Project.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(ps)
        .lean();

      const mapped = projects.map((p) => ({
        id: String(p._id),
        name: p.name,
        createdAt: p.createdAt,
      }));
      const totalPages = Math.max(1, Math.ceil(total / ps));
      return res.json({
        projects: mapped,
        total,
        page: pg,
        pageSize: ps,
        totalPages,
      });
    }

    const limitRaw = req.query.limit;
    const rowLimit =
      limitRaw != null && limitRaw !== ""
        ? Math.min(parseInt(String(limitRaw), 10), 5000)
        : 2000;

    const projects = await Project.find(filter)
      .sort({ createdAt: -1 })
      .limit(rowLimit)
      .lean();

    const projectNames = projects.map((p) => p.name);

    const lastUpdatedAgg = await Capture.aggregate([
      { $match: { projectName: { $in: projectNames } } },
      { $group: { _id: "$projectName", lastUpdated: { $max: "$capturedAt" } } }
    ]);
    const lastUpdatedMap = {};
    lastUpdatedAgg.forEach((a) => {
      lastUpdatedMap[a._id] = a.lastUpdated;
    });

    const allEmployees = await User.find({ role: "EMPLOYEE", status: "ACTIVE", projects: { $in: projectNames } })
      .select("fullName profileImageUrl projects")
      .lean();
    
    const employeesByProject = {};
    allEmployees.forEach((e) => {
      if (e.projects) {
        if (!employeesByProject[e.projects]) employeesByProject[e.projects] = [];
        employeesByProject[e.projects].push({
          fullName: e.fullName,
          profileImageUrl: e.profileImageUrl || "",
        });
      }
    });

    const mapped = projects.map((p) => {
      const emps = employeesByProject[p.name] || [];
      return {
        id: String(p._id),
        name: p.name,
        autoSendReport: Boolean(p.autoSendReport),
        createdAt: p.createdAt,
        lastUpdated: lastUpdatedMap[p.name] || null,
        totalEmployees: emps.length,
        employees: emps.slice(0, 3),
      };
    });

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

    const allowed = await canAccessProjectId(req.user, projectId);
    if (!allowed) {
      return res.status(404).json({ message: "Project not found" });
    }

    const name = req.body.name.trim();
    const existingCi = await Project.findOne({
      name: new RegExp(`^${escapeRegex(name)}$`, "i"),
      _id: { $ne: projectId },
    }).lean();
    if (existingCi) {
      return res.status(409).json({
        message: "A project with this name already exists (matching is case-insensitive).",
      });
    }

    const updated = await Project.findByIdAndUpdate(projectId, { name }, { returnDocument: "after" }).lean();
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
  requireSystemAdmin,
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

router.patch(
  "/projects/:id/auto-send-report",
  [param("id").isString().withMessage("Invalid project id"), body("enabled").isBoolean().withMessage("enabled is required")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const projectId = req.params.id;
    if (!isValidObjectId(projectId)) {
      return res.status(400).json({ message: "Invalid project id" });
    }

    // Allow System Admins OR Project Admins assigned to this project
    const isSysAdmin = isGlobalAdmin(req.user);
    const isAssignedProjectAdmin =
      req.user.role === "ADMIN" &&
      String(req.user.adminScope || "SYSTEM").toUpperCase() === "PROJECT" &&
      (req.user.adminProjectIds || []).map(String).includes(String(projectId));

    if (!isSysAdmin && !isAssignedProjectAdmin) {
      return res.status(403).json({ message: "Access denied" });
    }

    const project = await Project.findById(projectId).lean();
    if (!project) {
      return res.status(404).json({ message: "Project not found" });
    }

    const enabled = Boolean(req.body.enabled);
    await Project.findByIdAndUpdate(projectId, { autoSendReport: enabled });
    res.json({ autoSendReport: enabled });
  })
);

// --- Designations ---

router.post(
  "/designations",
  requireSystemAdmin,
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
  [
    query("q").optional().isString(),
    query("page").optional().isInt({ min: 1 }),
    query("pageSize").optional().isInt({ min: 1, max: 100 }),
    query("limit").optional().isInt({ min: 1, max: 5000 }),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const q = (req.query.q || "").trim();
    const filter = {};
    if (q) {
      filter.name = new RegExp(q, "i");
    }

    const pageRaw = req.query.page;
    const pageSizeRaw = req.query.pageSize;
    const pageNum =
      pageRaw != null && pageRaw !== "" ? parseInt(String(pageRaw), 10) : null;
    const pageSizeNum =
      pageSizeRaw != null && pageSizeRaw !== ""
        ? parseInt(String(pageSizeRaw), 10)
        : null;

    if (
      pageNum != null &&
      !Number.isNaN(pageNum) &&
      pageSizeNum != null &&
      !Number.isNaN(pageSizeNum)
    ) {
      const ps = Math.min(Math.max(pageSizeNum, 1), 100);
      const pg = Math.max(pageNum, 1);
      const total = await Designation.countDocuments(filter);
      const skip = (pg - 1) * ps;
      const designations = await Designation.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(ps)
        .lean();

      const mapped = designations.map((d) => ({
        id: d._id,
        name: d.name,
        createdAt: d.createdAt,
      }));
      const totalPages = Math.max(1, Math.ceil(total / ps));
      return res.json({
        designations: mapped,
        total,
        page: pg,
        pageSize: ps,
        totalPages,
      });
    }

    const limitRaw = req.query.limit;
    const rowLimit =
      limitRaw != null && limitRaw !== ""
        ? Math.min(parseInt(String(limitRaw), 10), 5000)
        : 2000;

    const designations = await Designation.find(filter)
      .sort({ createdAt: -1 })
      .limit(rowLimit)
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
  requireSystemAdmin,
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

    const updated = await Designation.findByIdAndUpdate(designationId, { name }, { returnDocument: "after" }).lean();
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
  requireSystemAdmin,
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
