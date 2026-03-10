const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const { body } = require("express-validator");
const User = require("../models/User");
const { requireAuth } = require("../middleware/auth");
const validateRequest = require("../middleware/validate");
const asyncHandler = require("../utils/asyncHandler");

const router = express.Router();

function signToken(user) {
  return jwt.sign(
    {
      id: user._id.toString(),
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
    const user = await User.findOne({ email: email.toLowerCase().trim() });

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
        id: user._id.toString(),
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

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.theme = theme;
    await user.save();

    res.json({ success: true, theme: user.theme });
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
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const passwordMatches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({ message: "Current password is incorrect" });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();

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

    const existingUser = await User.findOne({ email: newEmail });
    if (existingUser) {
      return res.status(409).json({ message: "Email is already in use" });
    }

    const code = String(crypto.randomInt(100000, 999999));
    const expires = new Date(Date.now() + 15 * 60 * 1000);

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.pendingEmail = newEmail;
    user.emailVerificationCode = code;
    user.emailVerificationExpires = expires;
    await user.save();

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
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (!user.pendingEmail || !user.emailVerificationCode) {
      return res.status(400).json({ message: "No email change request found" });
    }

    if (user.emailVerificationExpires && user.emailVerificationExpires < new Date()) {
      user.pendingEmail = "";
      user.emailVerificationCode = "";
      user.emailVerificationExpires = null;
      await user.save();
      return res.status(400).json({ message: "Verification code has expired. Please request a new one." });
    }

    if (user.emailVerificationCode !== code) {
      return res.status(400).json({ message: "Invalid verification code" });
    }

    const existingUser = await User.findOne({ email: user.pendingEmail, _id: { $ne: user._id } });
    if (existingUser) {
      return res.status(409).json({ message: "Email is already in use" });
    }

    user.email = user.pendingEmail;
    user.pendingEmail = "";
    user.emailVerificationCode = "";
    user.emailVerificationExpires = null;
    await user.save();

    return res.json({ message: "Email changed successfully", email: user.email });
  })
);

module.exports = router;
