const express = require("express");
const bcrypt = require("bcryptjs");
const { body, query, param } = require("express-validator");
const db = require("../config/db");
const { requireAuth, requireRole } = require("../middleware/auth");
const validateRequest = require("../middleware/validate");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

router.use(requireAuth, requireRole("ADMIN"));

function mapEmployeeRow(row) {
  return {
    id: row.id,
    role: row.role,
    employeeNo: row.employeeNo,
    fullName: row.fullName,
    email: row.email,
    cpNumber: row.cpNumber || "",
    position: row.position || "",
    projects: row.projects || "",
    branch: row.branch || "",
    status: row.status,
    createdAt: row.createdAt,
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
    const [existingEmailRows] = await db.execute(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [email]
    );
    if (existingEmailRows.length) {
      return res.status(409).json({ message: "Email already exists" });
    }

    const employeeNo = req.body.employeeNo.trim();
    const [existingNoRows] = await db.execute(
      "SELECT id FROM users WHERE employeeNo = ? LIMIT 1",
      [employeeNo]
    );
    if (existingNoRows.length) {
      return res.status(409).json({ message: "employeeNo already exists" });
    }

    const plainPassword = req.body.password;
    const passwordHash = await bcrypt.hash(plainPassword, 10);
    const role = req.body.role;

    const [insertResult] = await db.execute(
      "INSERT INTO users (role, employeeNo, fullName, email, cpNumber, position, projects, branch, status, passwordHash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [
        role,
        employeeNo,
        req.body.fullName.trim(),
        email,
        req.body.cpNumber.trim(),
        req.body.position.trim(),
        (req.body.projects || "").trim(),
        (req.body.branch || "").trim(),
        req.body.status || "ACTIVE",
        passwordHash,
      ]
    );

    const [rows] = await db.execute(
      "SELECT id, role, employeeNo, fullName, email, cpNumber, position, projects, branch, status, createdAt FROM users WHERE id = ? LIMIT 1",
      [insertResult.insertId]
    );

    res.status(201).json({ employee: mapEmployeeRow(rows[0]) });
  })
);

router.get(
  "/employees",
  [query("q").optional().isString()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const q = (req.query.q || "").trim();
    const like = `%${q}%`;
    const where = q
      ? "WHERE role IN ('EMPLOYEE','ADMIN') AND (fullName LIKE ? OR employeeNo LIKE ? OR email LIKE ? OR cpNumber LIKE ? OR position LIKE ? OR role LIKE ?)"
      : "WHERE role IN ('EMPLOYEE','ADMIN')";
    const params = q ? [like, like, like, like, like, like] : [];

    const [rows] = await db.execute(
      `SELECT id, role, employeeNo, fullName, email, cpNumber, position, projects, branch, status, createdAt
       FROM users
       ${where}
       ORDER BY createdAt DESC
       LIMIT 200`,
      params
    );

    res.json({ employees: rows.map(mapEmployeeRow) });
  })
);

router.put(
  "/employees/:id",
  [
    param("id").isInt({ min: 1 }).withMessage("Invalid employee id"),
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
    const employeeId = Number(req.params.id);
    const [employeeRows] = await db.execute(
      "SELECT id FROM users WHERE id = ? LIMIT 1",
      [employeeId]
    );
    if (!employeeRows.length) {
      return res.status(404).json({ message: "Employee not found" });
    }

    const email = req.body.email.toLowerCase().trim();
    const [existingEmailRows] = await db.execute(
      "SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1",
      [email, employeeId]
    );
    if (existingEmailRows.length) {
      return res.status(409).json({ message: "Email already exists" });
    }

    const employeeNo = req.body.employeeNo.trim();
    const [existingNoRows] = await db.execute(
      "SELECT id FROM users WHERE employeeNo = ? AND id <> ? LIMIT 1",
      [employeeNo, employeeId]
    );
    if (existingNoRows.length) {
      return res.status(409).json({ message: "employeeNo already exists" });
    }

    let nextPasswordHash = null;
    if (req.body.password && req.body.password.trim()) {
      nextPasswordHash = await bcrypt.hash(req.body.password, 10);
    }

    if (nextPasswordHash) {
      await db.execute(
        "UPDATE users SET role = ?, employeeNo = ?, fullName = ?, email = ?, cpNumber = ?, position = ?, projects = ?, branch = ?, status = ?, passwordHash = ? WHERE id = ?",
        [
          req.body.role,
          employeeNo,
          req.body.fullName.trim(),
          email,
          req.body.cpNumber.trim(),
          req.body.position.trim(),
          (req.body.projects || "").trim(),
          (req.body.branch || "").trim(),
          req.body.status || "ACTIVE",
          nextPasswordHash,
          employeeId,
        ]
      );
    } else {
      await db.execute(
        "UPDATE users SET role = ?, employeeNo = ?, fullName = ?, email = ?, cpNumber = ?, position = ?, projects = ?, branch = ?, status = ? WHERE id = ?",
        [
          req.body.role,
          employeeNo,
          req.body.fullName.trim(),
          email,
          req.body.cpNumber.trim(),
          req.body.position.trim(),
          (req.body.projects || "").trim(),
          (req.body.branch || "").trim(),
          req.body.status || "ACTIVE",
          employeeId,
        ]
      );
    }

    const [rows] = await db.execute(
      "SELECT id, role, employeeNo, fullName, email, cpNumber, position, projects, branch, status, createdAt FROM users WHERE id = ? LIMIT 1",
      [employeeId]
    );

    return res.json({
      employee: mapEmployeeRow(rows[0]),
    });
  })
);

router.delete(
  "/employees/:id",
  [param("id").isInt({ min: 1 }).withMessage("Invalid employee id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const employeeId = Number(req.params.id);
    if (Number(req.user.id) === employeeId) {
      return res.status(400).json({ message: "You cannot delete your own account" });
    }

    const [employeeRows] = await db.execute(
      "SELECT id FROM users WHERE id = ? LIMIT 1",
      [employeeId]
    );
    if (!employeeRows.length) {
      return res.status(404).json({ message: "Employee not found" });
    }

    await db.execute("DELETE FROM users WHERE id = ?", [employeeId]);
    return res.json({ message: "Employee account deleted" });
  })
);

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
    const { eventType, projectName, employee, from, to, limit } = req.query;

    const whereParts = [];
    const params = [];

    // eventType was referenced in Mongo version but the schema never stored it.
    // We keep accepting it to avoid breaking clients, but it is not used.
    if (from) {
      whereParts.push("c.capturedAt >= ?");
      params.push(new Date(from));
    }
    if (to) {
      whereParts.push("c.capturedAt <= ?");
      params.push(new Date(to));
    }
    if (projectName && projectName.trim()) {
      whereParts.push("c.projectName = ?");
      params.push(projectName.trim());
    }
    if (employee && employee.trim()) {
      const like = `%${employee.trim()}%`;
      whereParts.push(
        "(u.fullName LIKE ? OR u.employeeNo LIKE ? OR u.email LIKE ?)"
      );
      params.push(like, like, like);
    }

    const whereSql = whereParts.length ? `WHERE ${whereParts.join(" AND ")}` : "";
    const rowLimit = limit ? Math.min(parseInt(limit, 10), 5000) : 2000;

    const [rows] = await db.execute(
      `SELECT
         c.id, c.employeeId, c.projectId, c.projectName, c.imageUrl, c.lat, c.lng, c.address, c.capturedAt, c.createdAt,
         u.id AS employee_id, u.fullName AS employee_fullName, u.employeeNo AS employee_employeeNo, u.email AS employee_email,
         u.role AS employee_role, u.branch AS employee_branch
       FROM captures c
       JOIN users u ON u.id = c.employeeId
       ${whereSql}
       ORDER BY c.capturedAt DESC, c.createdAt DESC
       LIMIT ${rowLimit}`,
      params
    );

    const reports = rows.map((row) => ({
      id: row.id,
      employee: {
        id: row.employee_id,
        fullName: row.employee_fullName,
        employeeNo: row.employee_employeeNo,
        email: row.employee_email,
        role: row.employee_role,
        branch: row.employee_branch || "",
      },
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

router.get(
  "/reports/:id",
  [param("id").isInt({ min: 1 }).withMessage("Invalid report id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const reportId = Number(req.params.id);
    const [rows] = await db.execute(
      `SELECT
         c.id, c.employeeId, c.projectId, c.projectName, c.imageUrl, c.lat, c.lng, c.address, c.capturedAt, c.createdAt,
         u.id AS employee_id, u.fullName AS employee_fullName, u.employeeNo AS employee_employeeNo, u.email AS employee_email,
         u.role AS employee_role, u.branch AS employee_branch
       FROM captures c
       JOIN users u ON u.id = c.employeeId
       WHERE c.id = ?
       LIMIT 1`,
      [reportId]
    );

    if (!rows.length) {
      return res.status(404).json({ message: "Report not found" });
    }

    const row = rows[0];
    const report = {
      id: row.id,
      employee: {
        id: row.employee_id,
        fullName: row.employee_fullName,
        employeeNo: row.employee_employeeNo,
        email: row.employee_email,
        role: row.employee_role,
        branch: row.employee_branch || "",
      },
      projectId: row.projectId || "",
      projectName: row.projectName || "",
      imageUrl: row.imageUrl,
      lat: Number(row.lat),
      lng: Number(row.lng),
      address: row.address,
      capturedAt: row.capturedAt,
      createdAt: row.createdAt,
    };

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

    const [existingRows] = await db.execute(
      "SELECT id FROM projects WHERE name = ? LIMIT 1",
      [name]
    );
    if (existingRows.length) {
      return res.status(409).json({ message: "Project name already exists" });
    }

    const [insertResult] = await db.execute(
      "INSERT INTO projects (name, createdBy) VALUES (?, ?)",
      [name, req.user.id || null]
    );

    const [rows] = await db.execute(
      "SELECT id, name, designation, createdBy, createdAt FROM projects WHERE id = ? LIMIT 1",
      [insertResult.insertId]
    );

    res.status(201).json({ project: rows[0] });
  })
);

router.get(
  "/projects",
  [query("q").optional().isString()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const q = (req.query.q || "").trim();
    const params = [];
    let where = "";
    if (q) {
      where = "WHERE name LIKE ?";
      params.push(`%${q}%`);
    }

    const [rows] = await db.execute(
      `SELECT id, name, createdAt FROM projects ${where} ORDER BY createdAt DESC LIMIT 200`,
      params
    );
    res.json({ projects: rows });
  })
);

router.put(
  "/projects/:id",
  [
    param("id").isInt({ min: 1 }).withMessage("Invalid project id"),
    body("name").isString().trim().notEmpty().withMessage("name is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const projectId = Number(req.params.id);
    const [projectRows] = await db.execute(
      "SELECT id FROM projects WHERE id = ? LIMIT 1",
      [projectId]
    );
    if (!projectRows.length) {
      return res.status(404).json({ message: "Project not found" });
    }

    const name = req.body.name.trim();
    const [existingRows] = await db.execute(
      "SELECT id FROM projects WHERE name = ? AND id <> ? LIMIT 1",
      [name, projectId]
    );
    if (existingRows.length) {
      return res.status(409).json({ message: "Project name already exists" });
    }

    await db.execute("UPDATE projects SET name = ? WHERE id = ?", [name, projectId]);
    const [rows] = await db.execute(
      "SELECT id, name, designation, createdBy, createdAt FROM projects WHERE id = ? LIMIT 1",
      [projectId]
    );
    res.json({ project: rows[0] });
  })
);

router.post(
  "/designations",
  [body("name").isString().trim().notEmpty().withMessage("name is required")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const name = req.body.name.trim();
    const [existingRows] = await db.execute(
      "SELECT id FROM designations WHERE name = ? LIMIT 1",
      [name]
    );
    if (existingRows.length) {
      return res.status(409).json({ message: "Designation already exists" });
    }
    const [insertResult] = await db.execute(
      "INSERT INTO designations (name) VALUES (?)",
      [name]
    );
    const [rows] = await db.execute(
      "SELECT id, name, createdAt FROM designations WHERE id = ? LIMIT 1",
      [insertResult.insertId]
    );
    res.status(201).json({ designation: rows[0] });
  })
);

router.get(
  "/designations",
  [query("q").optional().isString()],
  validateRequest,
  asyncHandler(async (req, res) => {
    const q = (req.query.q || "").trim();
    const params = [];
    let where = "";
    if (q) {
      where = "WHERE name LIKE ?";
      params.push(`%${q}%`);
    }
    const [rows] = await db.execute(
      `SELECT id, name, createdAt FROM designations ${where} ORDER BY createdAt DESC LIMIT 200`,
      params
    );
    res.json({ designations: rows });
  })
);

router.put(
  "/designations/:id",
  [
    param("id").isInt({ min: 1 }).withMessage("Invalid designation id"),
    body("name").isString().trim().notEmpty().withMessage("name is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const designationId = Number(req.params.id);
    const [designationRows] = await db.execute(
      "SELECT id FROM designations WHERE id = ? LIMIT 1",
      [designationId]
    );
    if (!designationRows.length) {
      return res.status(404).json({ message: "Designation not found" });
    }
    const name = req.body.name.trim();
    const [existingRows] = await db.execute(
      "SELECT id FROM designations WHERE name = ? AND id <> ? LIMIT 1",
      [name, designationId]
    );
    if (existingRows.length) {
      return res.status(409).json({ message: "Designation already exists" });
    }
    await db.execute("UPDATE designations SET name = ? WHERE id = ?", [
      name,
      designationId,
    ]);
    const [rows] = await db.execute(
      "SELECT id, name, createdAt FROM designations WHERE id = ? LIMIT 1",
      [designationId]
    );
    res.json({ designation: rows[0] });
  })
);

router.delete(
  "/designations/:id",
  [param("id").isInt({ min: 1 }).withMessage("Invalid designation id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const designationId = Number(req.params.id);
    const [designationRows] = await db.execute(
      "SELECT id FROM designations WHERE id = ? LIMIT 1",
      [designationId]
    );
    if (!designationRows.length) {
      return res.status(404).json({ message: "Designation not found" });
    }
    await db.execute("DELETE FROM designations WHERE id = ?", [designationId]);
    res.json({ message: "Designation deleted" });
  })
);

router.delete(
  "/projects/:id",
  [param("id").isInt({ min: 1 }).withMessage("Invalid project id")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const projectId = Number(req.params.id);
    const [projectRows] = await db.execute(
      "SELECT id FROM projects WHERE id = ? LIMIT 1",
      [projectId]
    );
    if (!projectRows.length) {
      return res.status(404).json({ message: "Project not found" });
    }
    await db.execute("DELETE FROM projects WHERE id = ?", [projectId]);
    res.json({ message: "Project deleted" });
  })
);

module.exports = router;
