const express = require("express");
const bcrypt = require("bcryptjs");
const { body, query, param } = require("express-validator");
const User = require("../models/User");
const Report = require("../models/Report");
const { requireAuth, requireRole } = require("../middleware/auth");
const validateRequest = require("../middleware/validate");
const asyncHandler = require("../utils/asyncHandler");
const generateEmployeeNo = require("../utils/generateEmployeeNo");

const router = express.Router();

router.use(requireAuth, requireRole("ADMIN"));

async function findUniqueEmployeeNo(basePrefix = "EMP") {
  for (let i = 0; i < 10; i += 1) {
    const employeeNo = generateEmployeeNo(basePrefix);
    const exists = await User.exists({ employeeNo });
    if (!exists) {
      return employeeNo;
    }
  }
  return `EMP-${Date.now()}`;
}

function generateTempPassword() {
  return `Emp!${Math.random().toString(36).slice(2, 9)}${Math.floor(
    10 + Math.random() * 90
  )}`;
}

router.post(
  "/employees",
  [
    body("employeeNo").optional().isString().trim().notEmpty(),
    body("fullName").isString().trim().notEmpty().withMessage("fullName required"),
    body("email").isEmail().withMessage("Valid email is required"),
    body("password")
      .optional()
      .isLength({ min: 8 })
      .withMessage("Password must be at least 8 characters"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const email = req.body.email.toLowerCase().trim();
    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
      return res.status(409).json({ message: "Email already exists" });
    }

    let employeeNo = req.body.employeeNo ? req.body.employeeNo.trim() : "";
    if (!employeeNo) {
      employeeNo = await findUniqueEmployeeNo("EMP");
    } else {
      const existingNo = await User.findOne({ employeeNo });
      if (existingNo) {
        return res.status(409).json({ message: "employeeNo already exists" });
      }
    }

    const tempPasswordGenerated = !req.body.password;
    const plainPassword = req.body.password || generateTempPassword();
    const passwordHash = await bcrypt.hash(plainPassword, 10);

    const employee = await User.create({
      role: "EMPLOYEE",
      employeeNo,
      fullName: req.body.fullName.trim(),
      email,
      passwordHash,
    });

    const response = {
      employee: {
        id: employee._id.toString(),
        role: employee.role,
        employeeNo: employee.employeeNo,
        fullName: employee.fullName,
        email: employee.email,
        createdAt: employee.createdAt,
      },
      tempPasswordGenerated,
    };

    if (tempPasswordGenerated) {
      response.tempPassword = plainPassword;
    }

    res.status(201).json(response);
  })
);

router.get(
  "/employees",
  [query("q").optional().isString()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const q = (req.query.q || "").trim();
    const filter = { role: "EMPLOYEE" };

    if (q) {
      const regex = new RegExp(q, "i");
      filter.$or = [{ fullName: regex }, { employeeNo: regex }, { email: regex }];
    }

    const employees = await User.find(filter)
      .select("_id employeeNo fullName email role createdAt")
      .sort({ createdAt: -1 })
      .limit(200);

    res.json({ employees });
  })
);

router.get(
  "/reports",
  [
    query("eventType").optional().isString(),
    query("employee").optional().isString(),
    query("from").optional().isISO8601().toDate(),
    query("to").optional().isISO8601().toDate(),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const filter = {};
    const { eventType, employee, from, to } = req.query;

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

    const reports = await Report.find(filter)
      .populate("employee", "fullName employeeNo email role")
      .sort({ capturedAt: -1, createdAt: -1 });

    res.json({ reports });
  })
);

router.get(
  "/reports/:id",
  [param("id").isMongoId().withMessage("Invalid report id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const report = await Report.findById(req.params.id).populate(
      "employee",
      "fullName employeeNo email role"
    );

    if (!report) {
      return res.status(404).json({ message: "Report not found" });
    }

    res.json({ report });
  })
);

module.exports = router;
