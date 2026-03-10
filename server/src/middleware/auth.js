const jwt = require("jsonwebtoken");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");

const requireAuth = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  const [scheme, token] = authHeader.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.id).select(
      "_id role employeeNo fullName email cpNumber position projects branch status theme"
    );

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (user.status === "INACTIVE") {
      return res.status(403).json({ message: "Account deactivated" });
    }

    req.user = {
      id: user._id.toString(),
      role: user.role,
      employeeNo: user.employeeNo,
      fullName: user.fullName,
      email: user.email,
      cpNumber: user.cpNumber || "",
      position: user.position || "",
      projects: user.projects || "",
      branch: user.branch || "",
      status: user.status,
      theme: user.theme || "light",
    };

    next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
});

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }

    next();
  };
}

module.exports = {
  requireAuth,
  requireRole,
};
