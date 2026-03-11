const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const { body } = require("express-validator");
const db = require("../config/db");
const { requireAuth } = require("../middleware/auth");
const validateRequest = require("../middleware/validate");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
}

router.post(
  "/login",
  [
    body("email").isEmail().withMessage("Valid email is required"),
    body("password").isString().notEmpty().withMessage("Password is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();
    const [rows] = await db.execute(
      "SELECT id, role, employeeNo, fullName, email, cpNumber, position, projects, branch, status, passwordHash, theme FROM users WHERE email = ? LIMIT 1",
      [normalizedEmail]
    );
    const user = rows[0];

    if (!user) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    if (user.status === "INACTIVE") {
      return res.status(403).json({ message: "Account has been deactivated. Contact your administrator." });
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const token = signToken(user);
    return res.json({
      token,
      role: user.role,
      profile: {
        id: user.id,
        employeeNo: user.employeeNo,
        fullName: user.fullName,
        email: user.email,
        cpNumber: user.cpNumber || "",
        position: user.position || "",
        projects: user.projects || "",
        branch: user.branch || "",
        status: user.status || "ACTIVE",
        role: user.role,
        theme: user.theme || "light",
      },
    });
  })
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({
      profile: {
        id: req.user.id,
        employeeNo: req.user.employeeNo,
        fullName: req.user.fullName,
        email: req.user.email,
        cpNumber: req.user.cpNumber || "",
        position: req.user.position || "",
        projects: req.user.projects || "",
        branch: req.user.branch || "",
        status: req.user.status || "ACTIVE",
        role: req.user.role,
        theme: req.user.theme || "light",
      },
    });
  })
);

router.patch(
  "/me/theme",
  requireAuth,
  asyncHandler(async (req, res) => {
    // Only admins can change theme
    if (req.user.role !== "ADMIN") {
      return res.status(403).json({ message: "Only admins can change theme" });
    }

    const { theme } = req.body;
    if (!theme || !["light", "dark"].includes(theme)) {
      return res.status(400).json({ message: "Invalid theme value" });
    }

    const [result] = await db.execute("UPDATE users SET theme = ? WHERE id = ?", [
      theme,
      req.user.id,
    ]);
    if (!result.affectedRows) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ success: true, theme });
  })
);

router.post(
  "/change-password",
  requireAuth,
  [
    body("currentPassword").isString().notEmpty().withMessage("Current password is required"),
    body("newPassword")
      .isString()
      .isLength({ min: 8 })
      .withMessage("New password must be at least 8 characters"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    const [rows] = await db.execute(
      "SELECT id, passwordHash FROM users WHERE id = ? LIMIT 1",
      [req.user.id]
    );
    const user = rows[0];
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const passwordMatches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({ message: "Current password is incorrect" });
    }

    const nextHash = await bcrypt.hash(newPassword, 10);
    await db.execute("UPDATE users SET passwordHash = ? WHERE id = ?", [nextHash, req.user.id]);

    return res.json({ message: "Password changed successfully" });
  })
);

router.post(
  "/request-email-change",
  requireAuth,
  [
    body("newEmail").isEmail().withMessage("Valid email is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const newEmail = req.body.newEmail.toLowerCase().trim();

    if (newEmail === req.user.email) {
      return res.status(400).json({ message: "New email is the same as your current email" });
    }

    const [existingRows] = await db.execute(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [newEmail]
    );
    if (existingRows.length) {
      return res.status(409).json({ message: "Email is already in use" });
    }

    const code = String(crypto.randomInt(100000, 999999));
    const expires = new Date(Date.now() + 15 * 60 * 1000);

    const [updateResult] = await db.execute(
      "UPDATE users SET pendingEmail = ?, emailVerificationCode = ?, emailVerificationExpires = ? WHERE id = ?",
      [newEmail, code, expires, req.user.id]
    );
    if (!updateResult.affectedRows) {
      return res.status(404).json({ message: "User not found" });
    }

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    await transporter.sendMail({
      from: process.env.SMTP_USER,
      to: newEmail,
      subject: "Email Verification Code - DICT Reporting",
      text: `Your verification code is: ${code}\n\nThis code expires in 15 minutes.`,
      html: `<p>Your verification code is: <strong>${code}</strong></p><p>This code expires in 15 minutes.</p>`,
    });

    return res.json({ message: "Verification code sent to your new email" });
  })
);

router.post(
  "/verify-email-change",
  requireAuth,
  [
    body("code").isString().notEmpty().withMessage("Verification code is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { code } = req.body;
    const [rows] = await db.execute(
      "SELECT id, email, pendingEmail, emailVerificationCode, emailVerificationExpires FROM users WHERE id = ? LIMIT 1",
      [req.user.id]
    );
    const user = rows[0];
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (!user.pendingEmail || !user.emailVerificationCode) {
      return res.status(400).json({ message: "No email change request found" });
    }

    if (user.emailVerificationExpires && new Date(user.emailVerificationExpires) < new Date()) {
      await db.execute(
        "UPDATE users SET pendingEmail = '', emailVerificationCode = '', emailVerificationExpires = NULL WHERE id = ?",
        [req.user.id]
      );
      return res.status(400).json({ message: "Verification code has expired. Please request a new one." });
    }

    if (user.emailVerificationCode !== code) {
      return res.status(400).json({ message: "Invalid verification code" });
    }

    const [conflictRows] = await db.execute(
      "SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1",
      [user.pendingEmail, req.user.id]
    );
    if (conflictRows.length) {
      return res.status(409).json({ message: "Email is already in use" });
    }

    await db.execute(
      "UPDATE users SET email = ?, pendingEmail = '', emailVerificationCode = '', emailVerificationExpires = NULL WHERE id = ?",
      [user.pendingEmail, req.user.id]
    );

    return res.json({ message: "Email changed successfully", email: user.pendingEmail });
  })
);

module.exports = router;
