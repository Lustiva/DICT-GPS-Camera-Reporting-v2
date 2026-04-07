const path = require("path");
const dotenv = require("dotenv");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

dotenv.config({ path: path.join(__dirname, "..", ".env") });
dotenv.config({ path: path.join(__dirname, "..", ".env.example") });

const User = require("../src/models/User");

async function upsertUser({ role, employeeNo, fullName, email, password }) {
  const passwordHash = await bcrypt.hash(password, 10);
  const normalizedEmail = email.toLowerCase().trim();

  const user = await User.findOneAndUpdate(
    { email: normalizedEmail },
    {
      role,
      employeeNo: employeeNo.trim(),
      fullName: fullName.trim(),
      email: normalizedEmail,
      passwordHash,
      status: "ACTIVE",
      ...(role === "ADMIN" ? { adminScope: "SYSTEM", adminProjectIds: [] } : {}),
    },
    { upsert: true, returnDocument: "after" }
  ).lean();

  return user;
}

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log("MongoDB connected for seeding.");

  const admin = {
    role: "ADMIN",
    employeeNo: process.env.ADMIN_EMPLOYEE_NO || "ADM-001",
    fullName: process.env.ADMIN_FULL_NAME || "System Administrator",
    email: process.env.ADMIN_EMAIL || "admin@dict.local",
    password: process.env.ADMIN_PASSWORD || "Admin123!",
  };

  const employee = {
    role: "EMPLOYEE",
    employeeNo: process.env.SEED_EMPLOYEE_NO || "EMP-001",
    fullName: process.env.SEED_EMPLOYEE_NAME || "Juan Dela Cruz",
    email: process.env.SEED_EMPLOYEE_EMAIL || "employee@dict.local",
    password: process.env.SEED_EMPLOYEE_PASSWORD || "Employee123!",
  };

  const adminUser = await upsertUser(admin);
  const employeeUser = await upsertUser(employee);

  console.log("Seed complete.");
  console.log("Admin:", {
    id: adminUser._id,
    email: admin.email,
    password: admin.password,
    employeeNo: admin.employeeNo,
  });
  console.log("Employee:", {
    id: employeeUser._id,
    email: employee.email,
    password: employee.password,
    employeeNo: employee.employeeNo,
  });

  await mongoose.disconnect();
  process.exit(0);
}

run().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
