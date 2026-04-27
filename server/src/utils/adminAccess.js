const mongoose = require("mongoose");
const Project = require("../models/Project");

function normalizeAdminScope(user) {
  if (!user || user.role !== "ADMIN") return null;
  return String(user.adminScope || "SYSTEM").toUpperCase() === "PROJECT" ? "PROJECT" : "SYSTEM";
}

function isGlobalAdmin(user) {
  return user && user.role === "ADMIN" && normalizeAdminScope(user) === "SYSTEM";
}

function projectScopedAllowedNames(user) {
  return Array.isArray(user.allowedProjectNames) ? user.allowedProjectNames : [];
}

function mergeMongoAnd(base, extra) {
  if (!base || Object.keys(base).length === 0) return extra;
  if (!extra || Object.keys(extra).length === 0) return base;
  return { $and: [base, extra] };
}

function mergeProjectsFilter(user, filter) {
  if (!user || user.role !== "ADMIN") return filter;
  if (isGlobalAdmin(user)) return filter;
  const ids = user.adminProjectIds || [];
  if (!ids.length) {
    return { _id: { $in: [] } };
  }
  const oidList = ids.filter((id) => mongoose.Types.ObjectId.isValid(id)).map((id) => new mongoose.Types.ObjectId(id));
  const scope = { _id: { $in: oidList } };
  return mergeMongoAnd(filter, scope);
}

function mergeCaptureFilter(user, filter) {
  if (!user || user.role !== "ADMIN") return filter;
  if (isGlobalAdmin(user)) return filter;
  const names = projectScopedAllowedNames(user);
  if (!names.length) {
    return { _id: { $in: [] } };
  }
  const scope = { projectName: { $in: names } };
  return mergeMongoAnd(filter, scope);
}

function canAccessProjectName(user, projectName) {
  if (!user || user.role !== "ADMIN") return false;
  if (isGlobalAdmin(user)) return true;
  const name = (projectName && String(projectName).trim()) || "";
  if (!name) return false;
  return projectScopedAllowedNames(user).includes(name);
}

async function canAccessProjectId(user, projectId) {
  if (!user || user.role !== "ADMIN") return false;
  if (isGlobalAdmin(user)) return true;
  if (!mongoose.Types.ObjectId.isValid(projectId)) return false;
  const p = await Project.findById(projectId).select("name").lean();
  if (!p || !p.name) return false;
  return projectScopedAllowedNames(user).includes(p.name);
}

function parseAdminProjectIdsFromBody(body) {
  let raw = body && body.adminProjectIds;
  if (typeof raw === "string" && raw.trim()) {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(raw)) return [];
  return raw.map((id) => String(id).trim()).filter((id) => mongoose.Types.ObjectId.isValid(id));
}

function assertEmployeeProjectsAllowed(user, projectsField) {
  if (isGlobalAdmin(user)) return { ok: true };
  const names = projectScopedAllowedNames(user);
  const value = (projectsField && String(projectsField).trim()) || "";
  if (!value) {
    return { ok: false, message: "Project is required for this account." };
  }
  if (!names.includes(value)) {
    return { ok: false, message: "You can only assign employees to projects you administer." };
  }
  return { ok: true };
}

module.exports = {
  normalizeAdminScope,
  isGlobalAdmin,
  projectScopedAllowedNames,
  mergeProjectsFilter,
  mergeCaptureFilter,
  canAccessProjectName,
  canAccessProjectId,
  parseAdminProjectIdsFromBody,
  assertEmployeeProjectsAllowed,
};
