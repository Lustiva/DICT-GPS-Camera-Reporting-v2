const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Project = require("../models/Project");
const asyncHandler = require("../utils/asyncHandler");

const requireAuth = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  const [scheme, token] = authHeader.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.id).lean();

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (user.status === "INACTIVE") {
      return res.status(403).json({ message: "Account deactivated" });
    }

    const role = (user.role && String(user.role).toUpperCase()) === "ADMIN" ? "ADMIN" : "EMPLOYEE";
    const adminScope =
      role === "ADMIN"
        ? String(user.adminScope || "SYSTEM").toUpperCase() === "PROJECT"
          ? "PROJECT"
          : "SYSTEM"
        : undefined;

    let adminProjectIds = [];
    let allowedProjectNames = null;

    if (role === "ADMIN" && adminScope === "PROJECT") {
      const ids = user.adminProjectIds || [];
      adminProjectIds = ids.map((id) => String(id));
      if (ids.length) {
        const projects = await Project.find({ _id: { $in: ids } }).select("name").lean();
        allowedProjectNames = projects.map((p) => p.name);
      } else {
        allowedProjectNames = [];
      }
    } else if (role === "ADMIN") {
      allowedProjectNames = null;
    }

    req.user = {
      id: user._id,
      role,
      employeeNo: user.employeeNo,
      fullName: user.fullName,
      email: user.email,
      cpNumber: user.cpNumber || "",
      position: user.position || "",
      projects: user.projects || "",
      branch: user.branch || "",
      status: user.status,
      theme: user.theme || "light",
      profileImageUrl: user.profileImageUrl || "",
      adminScope,
      adminProjectIds,
      allowedProjectNames,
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

function requireSystemAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  if (req.user.role !== "ADMIN") {
    return res.status(403).json({ message: "Forbidden" });
  }
  const scope = String(req.user.adminScope || "SYSTEM").toUpperCase() === "PROJECT" ? "PROJECT" : "SYSTEM";
  if (scope !== "SYSTEM") {
    return res.status(403).json({ message: "Only a system administrator can perform this action." });
  }
  next();
}

module.exports = {
  requireAuth,
  requireRole,
  requireSystemAdmin,
};
