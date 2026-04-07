/**
 * Creates sample projects plus:
 * - System administrator (full access) — same env vars as seedAdmin.js
 * - Two project-scoped administrators (one project each)
 *
 * Run: npm run seed:rbac
 * Requires: MONGODB_URI in .env
 */
const path = require("path");
const dotenv = require("dotenv");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

dotenv.config({ path: path.join(__dirname, "..", ".env") });
dotenv.config({ path: path.join(__dirname, "..", ".env.example") });

const User = require("../src/models/User");
const Project = require("../src/models/Project");

async function ensureProject(name) {
  let doc = await Project.findOne({ name }).lean();
  if (!doc) {
    const created = await Project.create({ name });
    doc = created.toObject();
  }
  return doc;
}

async function upsertSystemAdmin() {
  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD || "Admin123!", 10);
  const email = (process.env.ADMIN_EMAIL || "admin@dict.local").toLowerCase().trim();
  return User.findOneAndUpdate(
    { email },
    {
      role: "ADMIN",
      adminScope: "SYSTEM",
      adminProjectIds: [],
      employeeNo: (process.env.ADMIN_EMPLOYEE_NO || "ADM-001").trim(),
      fullName: (process.env.ADMIN_FULL_NAME || "System Administrator").trim(),
      email,
      passwordHash,
      status: "ACTIVE",
    },
    { upsert: true, returnDocument: "after" }
  ).lean();
}

async function upsertProjectAdmin({ employeeNo, fullName, email, password, projectId }) {
  const passwordHash = await bcrypt.hash(password, 10);
  const normalizedEmail = email.toLowerCase().trim();
  return User.findOneAndUpdate(
    { email: normalizedEmail },
    {
      role: "ADMIN",
      adminScope: "PROJECT",
      adminProjectIds: [projectId],
      employeeNo: employeeNo.trim(),
      fullName: fullName.trim(),
      email: normalizedEmail,
      passwordHash,
      status: "ACTIVE",
      projects: "",
    },
    { upsert: true, returnDocument: "after" }
  ).lean();
}

async function run() {
  if (!process.env.MONGODB_URI) {
    console.error("Missing MONGODB_URI in .env");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGODB_URI);
  console.log("MongoDB connected (seed:rbac).\n");

  const lt = await ensureProject(
    process.env.DEMO_PROJECT_LEARNING_TOGETHER || "Learning Together"
  );
  const bs = await ensureProject(process.env.DEMO_PROJECT_BAYANIHAN || "Bayanihan Sim");

  await upsertSystemAdmin();

  await upsertProjectAdmin({
    employeeNo: process.env.DEMO_LT_ADMIN_NO || "ADM-LT-001",
    fullName: process.env.DEMO_LT_ADMIN_NAME || "Queen Cel Ann Capalaran",
    email: process.env.DEMO_LT_ADMIN_EMAIL || "queen.learning@dict.local",
    password: process.env.DEMO_LT_ADMIN_PASSWORD || "ProjectAdmin123!",
    projectId: lt._id,
  });

  await upsertProjectAdmin({
    employeeNo: process.env.DEMO_BAYANIHAN_ADMIN_NO || "ADM-BS-001",
    fullName: process.env.DEMO_BAYANIHAN_ADMIN_NAME || "Coy",
    email: process.env.DEMO_BAYANIHAN_ADMIN_EMAIL || "coy.bayanihan@dict.local",
    password: process.env.DEMO_BAYANIHAN_ADMIN_PASSWORD || "ProjectAdmin123!",
    projectId: bs._id,
  });

  console.log("Projects ensured:");
  console.log("  -", lt.name, `(${lt._id})`);
  console.log("  -", bs.name, `(${bs._id})`);
  console.log("\n--- System administrator (all projects & settings) ---");
  console.log({
    email: process.env.ADMIN_EMAIL || "admin@dict.local",
    password: process.env.ADMIN_PASSWORD || "Admin123!",
    adminScope: "SYSTEM",
  });
  console.log("\n--- Project admin: Learning Together only ---");
  console.log({
    email: process.env.DEMO_LT_ADMIN_EMAIL || "queen.learning@dict.local",
    password: process.env.DEMO_LT_ADMIN_PASSWORD || "ProjectAdmin123!",
    adminScope: "PROJECT",
    project: lt.name,
  });
  console.log("\n--- Project admin: Bayanihan Sim only ---");
  console.log({
    email: process.env.DEMO_BAYANIHAN_ADMIN_EMAIL || "coy.bayanihan@dict.local",
    password: process.env.DEMO_BAYANIHAN_ADMIN_PASSWORD || "ProjectAdmin123!",
    adminScope: "PROJECT",
    project: bs.name,
  });
  console.log("\nDone. Change passwords before production.\n");

  await mongoose.disconnect();
  process.exit(0);
}

run().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
