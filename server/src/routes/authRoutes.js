const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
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

module.exports = router;
