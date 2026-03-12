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

    const role = (user.role && String(user.role).toUpperCase()) === "ADMIN" ? "ADMIN" : "EMPLOYEE";
    const token = signToken({ ...user, role });
    return res.json({
      token,
      role,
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
        role,
        theme: user.theme || "light",
      },
    });
  })
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const role = (req.user.role && String(req.user.role).toUpperCase()) === "ADMIN" ? "ADMIN" : "EMPLOYEE";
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
        role,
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
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
          <div style="background-color: #1e293b; padding: 20px; text-align: center;">
            <h1 style="color: #ffffff; margin: 0; font-size: 24px;">DICT GPS Camera</h1>
          </div>
          <div style="padding: 30px; background-color: #ffffff;">
            <h2 style="color: #334155; margin-top: 0;">Verify your new email address</h2>
            <p style="color: #64748b; font-size: 16px; line-height: 1.5;">
              You requested to change your email address. Please use the verification code below to complete the process.
            </p>
            <div style="background-color: #f1f5f9; border-radius: 6px; padding: 20px; text-align: center; margin: 25px 0;">
              <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: bold; letter-spacing: 4px; color: #0f172a;">${code}</span>
            </div>
            <p style="color: #64748b; font-size: 14px;">
              This code will expire in <strong>15 minutes</strong>.
            </p>
            <p style="color: #64748b; font-size: 14px; margin-top: 20px;">
              If you didn't request this change, you can safely ignore this email.
            </p>
          </div>
          <div style="background-color: #f8fafc; padding: 15px; text-align: center; border-top: 1px solid #e0e0e0;">
            <p style="color: #94a3b8; font-size: 12px; margin: 0;">
              &copy; ${new Date().getFullYear()} DICT GPS Camera Reporting System
            </p>
          </div>
        </div>
      `,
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
