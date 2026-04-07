const express = require("express");
const path = require("path");
const fs = require("fs").promises;
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const mongoose = require("mongoose");
const nodemailer = require("nodemailer");
const multer = require("multer");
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

const uploadsDir = path.join(__dirname, "../../uploads");

async function unlinkUploadedProfileImage(url) {
  if (!url || typeof url !== "string" || !url.startsWith("/uploads/")) return;
  const filename = path.basename(url);
  if (!filename.startsWith("profile-")) return;
  try {
    await fs.unlink(path.join(uploadsDir, filename));
  } catch {
    // ignore missing file
  }
}

const profileUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname) || ".jpg";
      cb(null, `profile-${req.user.id}-${Date.now()}${ext}`);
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

async function buildProfileResponse(userDoc) {
  const u = userDoc;
  if (!u) return null;
  const role = (u.role && String(u.role).toUpperCase()) === "ADMIN" ? "ADMIN" : "EMPLOYEE";
  const adminScope =
    role === "ADMIN"
      ? String(u.adminScope || "SYSTEM").toUpperCase() === "PROJECT"
        ? "PROJECT"
        : "SYSTEM"
      : undefined;
  const assignedProjects =
    role === "ADMIN" && adminScope === "PROJECT" ? await assignedProjectsForIds(u.adminProjectIds) : undefined;

  return {
    id: u._id || u.id,
    employeeNo: u.employeeNo,
    fullName: u.fullName,
    email: u.email,
    cpNumber: u.cpNumber || "",
    position: u.position || "",
    projects: u.projects || "",
    branch: u.branch || "",
    status: u.status || "ACTIVE",
    role,
    theme: u.theme || "light",
    profileImageUrl: u.profileImageUrl || "",
    ...(role === "ADMIN" ? { adminScope } : {}),
    ...(assignedProjects !== undefined ? { assignedProjects } : {}),
  };
}

function hashResetToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

function getFrontendBaseUrl() {
  const origin = process.env.FRONTEND_ORIGIN || "http://localhost:5173";
  return origin.replace(/\/$/, "");
}

function getBrandLogoUrl() {
  return `${getFrontendBaseUrl()}/dict-logo.png`;
}

function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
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
  "/forgot-password",
  [body("email").isEmail().withMessage("Valid email is required")],
  validateRequest,
  asyncHandler(async (req, res) => {
    const normalizedEmail = req.body.email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).lean();

    const generic = {
      message:
        "If an account exists for that email, you will receive a verification code shortly.",
    };

    if (!user || user.status === "INACTIVE") {
      return res.json(generic);
    }

    if (!isSmtpConfigured()) {
      console.warn(
        "[auth] forgot-password: SMTP not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS in server/.env"
      );
      return res.status(503).json({
        message:
          "Password reset email is not configured on this server. Contact your administrator.",
      });
    }

    const verificationCode = String(crypto.randomInt(100000, 999999));
    const tokenHash = hashResetToken(verificationCode);
    const expires = new Date(Date.now() + 15 * 60 * 1000);

    await User.findByIdAndUpdate(user._id, {
      passwordResetTokenHash: tokenHash,
      passwordResetExpires: expires,
    });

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
      to: user.email,
      subject: "Password Reset Verification Code - DICT GPS Camera",
      text: `Your password reset verification code is: ${verificationCode}\n\nThis code expires in 15 minutes.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
          <div style="background:#0f172a; padding:20px; text-align:center;">
            <img src="${getBrandLogoUrl()}" alt="DICT Logo" style="width:72px;height:72px;display:block;margin:0 auto 10px;" />
            <h1 style="color:#ffffff;margin:0;font-size:22px;">DICT GPS Camera</h1>
          </div>
          <div style="padding:24px;background:#ffffff;">
            <h2 style="color:#0f172a;margin:0 0 12px 0;">Password reset verification</h2>
            <p style="color:#475569;font-size:14px;line-height:1.6;">
              Use the verification code below to reset your password:
            </p>
            <div style="background:#f1f5f9;border:1px solid #e2e8f0;border-radius:8px;padding:16px;text-align:center;margin:18px 0;">
              <span style="font-family:'Courier New', monospace;font-size:34px;font-weight:700;letter-spacing:4px;color:#0f172a;">${verificationCode}</span>
            </div>
            <p style="color:#64748b;font-size:13px;line-height:1.6;">
              This code expires in <strong>15 minutes</strong>. If you did not request this, ignore this email.
            </p>
          </div>
        </div>
      `,
    });

    return res.json(generic);
  })
);

router.post(
  "/verify-reset-code",
  [
    body("email").isEmail().withMessage("Valid email is required"),
    body("code").isString().isLength({ min: 6, max: 6 }).withMessage("Verification code is required"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const normalizedEmail = req.body.email.toLowerCase().trim();
    const tokenHash = hashResetToken(String(req.body.code).trim());

    const user = await User.findOne({
      email: normalizedEmail,
      passwordResetTokenHash: tokenHash,
      passwordResetExpires: { $gt: new Date() },
    })
      .select("_id")
      .lean();

    if (!user) {
      return res.status(400).json({ message: "Invalid or expired verification code." });
    }

    return res.json({ message: "Verification code is valid." });
  })
);

router.post(
  "/reset-password",
  [
    body("email").isEmail().withMessage("Valid email is required"),
    body("code").isString().isLength({ min: 6, max: 6 }).withMessage("Verification code is required"),
    body("newPassword")
      .isString()
      .isLength({ min: 8 })
      .withMessage("New password must be at least 8 characters"),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const { email, code, newPassword } = req.body;
    const tokenHash = hashResetToken(String(code).trim());
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({
      email: normalizedEmail,
      passwordResetTokenHash: tokenHash,
      passwordResetExpires: { $gt: new Date() },
    }).lean();

    if (!user) {
      return res.status(400).json({ message: "Invalid or expired verification code." });
    }

    const nextHash = await bcrypt.hash(newPassword, 10);
    await User.findByIdAndUpdate(user._id, {
      passwordHash: nextHash,
      passwordResetTokenHash: "",
      passwordResetExpires: null,
    });

    return res.json({ message: "Password updated. You can sign in with your new password." });
  })
);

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
    const profile = await buildProfileResponse(user);

    return res.json({
      token,
      role,
      profile,
    });
  })
);

router.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id).lean();
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    res.json({ profile: await buildProfileResponse(user) });
  })
);

router.patch(
  "/me/profile",
  requireAuth,
  [
    body("fullName").isString().trim().notEmpty().withMessage("Name is required").isLength({ max: 120 }),
  ],
  validateRequest,
  asyncHandler(async (req, res) => {
    const fullName = req.body.fullName.trim();
    if (!/^[A-Za-z\s]+$/.test(fullName)) {
      return res.status(400).json({ message: "Name may only contain letters and spaces" });
    }

    const updated = await User.findByIdAndUpdate(req.user.id, { fullName }, { new: true }).lean();
    if (!updated) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ profile: await buildProfileResponse(updated) });
  })
);

router.post(
  "/me/profile-photo",
  requireAuth,
  profileUpload.single("photo"),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ message: "No image file provided" });
    }

    await unlinkUploadedProfileImage(req.user.profileImageUrl);

    const imageUrl = `/uploads/${req.file.filename}`;
    const updated = await User.findByIdAndUpdate(
      req.user.id,
      { profileImageUrl: imageUrl },
      { new: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({ profile: await buildProfileResponse(updated) });
  })
);

router.delete(
  "/me/profile-photo",
  requireAuth,
  asyncHandler(async (req, res) => {
    const existing = await User.findById(req.user.id).lean();
    if (!existing) {
      return res.status(404).json({ message: "User not found" });
    }

    await unlinkUploadedProfileImage(existing.profileImageUrl);

    const updated = await User.findByIdAndUpdate(
      req.user.id,
      { profileImageUrl: "" },
      { new: true }
    ).lean();

    res.json({ profile: await buildProfileResponse(updated) });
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
            <img src="${getBrandLogoUrl()}" alt="DICT Logo" style="width:72px;height:72px;display:block;margin:0 auto 10px;" />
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
