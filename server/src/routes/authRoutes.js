const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const mongoose = require("mongoose");
const nodemailer = require("nodemailer");
const { body } = require("express-validator");
const User = require("../models/User");
const Project = require("../models/Project");
const AppSetting = require("../models/AppSetting");
const { requireAuth } = require("../middleware/auth");
const validateRequest = require("../middleware/validate");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

async function assignedProjectsForIds(rawIds) {
  const oidList = (rawIds || [])
    .map((id) => String(id))
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));
  if (!oidList.length) return [];
  const rows = await Project.find({ _id: { $in: oidList } }).select("name").lean();
  return rows.map((p) => ({ id: String(p._id), name: p.name }));
}

function signToken(user) {
  return jwt.sign(
    {
      id: user._id || user.id,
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
    const user = await User.findOne({ email: normalizedEmail }).lean();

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
    const adminScope =
      role === "ADMIN"
        ? String(user.adminScope || "SYSTEM").toUpperCase() === "PROJECT"
          ? "PROJECT"
          : "SYSTEM"
        : undefined;
    const assignedProjects =
      role === "ADMIN" && adminScope === "PROJECT" ? await assignedProjectsForIds(user.adminProjectIds) : undefined;

    return res.json({
      token,
      role,
      profile: {
        id: user._id,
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
        ...(role === "ADMIN" ? { adminScope } : {}),
        ...(assignedProjects !== undefined ? { assignedProjects } : {}),
      },
    });
  })
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const role = (req.user.role && String(req.user.role).toUpperCase()) === "ADMIN" ? "ADMIN" : "EMPLOYEE";
    const adminScope =
      role === "ADMIN"
        ? String(req.user.adminScope || "SYSTEM").toUpperCase() === "PROJECT"
          ? "PROJECT"
          : "SYSTEM"
        : undefined;
    const assignedProjects =
      role === "ADMIN" && adminScope === "PROJECT"
        ? await assignedProjectsForIds(req.user.adminProjectIds)
        : undefined;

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
        ...(role === "ADMIN" ? { adminScope } : {}),
        ...(assignedProjects !== undefined ? { assignedProjects } : {}),
      },
    });
  })
);

router.get(
  "/app-settings",
  requireAuth,
  asyncHandler(async (req, res) => {
    const setting = await AppSetting.findOneAndUpdate(
      { key: "global" },
      { $setOnInsert: { key: "global", autoSendReport: false } },
      { returnDocument: "after", upsert: true }
    ).lean();

    res.json({ autoSendReport: Boolean(setting?.autoSendReport) });
  })
);

router.patch(
  "/me/theme",
  requireAuth,
  asyncHandler(async (req, res) => {
    if (req.user.role !== "ADMIN") {
      return res.status(403).json({ message: "Only admins can change theme" });
    }

    const { theme } = req.body;
    if (!theme || !["light", "dark"].includes(theme)) {
      return res.status(400).json({ message: "Invalid theme value" });
    }

    const result = await User.findByIdAndUpdate(req.user.id, { theme });
    if (!result) {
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
    const user = await User.findById(req.user.id).select("passwordHash").lean();
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const passwordMatches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({ message: "Current password is incorrect" });
    }

    const nextHash = await bcrypt.hash(newPassword, 10);
    await User.findByIdAndUpdate(req.user.id, { passwordHash: nextHash });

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

    const existing = await User.findOne({ email: newEmail }).lean();
    if (existing) {
      return res.status(409).json({ message: "Email is already in use" });
    }

    const code = String(crypto.randomInt(100000, 999999));
    const expires = new Date(Date.now() + 15 * 60 * 1000);

    const result = await User.findByIdAndUpdate(req.user.id, {
      pendingEmail: newEmail,
      emailVerificationCode: code,
      emailVerificationExpires: expires,
    });
    if (!result) {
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
    const user = await User.findById(req.user.id)
      .select("email pendingEmail emailVerificationCode emailVerificationExpires")
      .lean();
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (!user.pendingEmail || !user.emailVerificationCode) {
      return res.status(400).json({ message: "No email change request found" });
    }

    if (user.emailVerificationExpires && new Date(user.emailVerificationExpires) < new Date()) {
      await User.findByIdAndUpdate(req.user.id, {
        pendingEmail: "",
        emailVerificationCode: "",
        emailVerificationExpires: null,
      });
      return res.status(400).json({ message: "Verification code has expired. Please request a new one." });
    }

    if (user.emailVerificationCode !== code) {
      return res.status(400).json({ message: "Invalid verification code" });
    }

    const conflict = await User.findOne({ email: user.pendingEmail, _id: { $ne: req.user.id } }).lean();
    if (conflict) {
      return res.status(409).json({ message: "Email is already in use" });
    }

    await User.findByIdAndUpdate(req.user.id, {
      email: user.pendingEmail,
      pendingEmail: "",
      emailVerificationCode: "",
      emailVerificationExpires: null,
    });

    return res.json({ message: "Email changed successfully", email: user.pendingEmail });
  })
);

module.exports = router;
