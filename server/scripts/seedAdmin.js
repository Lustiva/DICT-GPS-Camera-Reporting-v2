const path = require("path");
const dotenv = require("dotenv");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const User = require("../src/models/User");

dotenv.config({ path: path.join(__dirname, "..", ".env") });
dotenv.config({ path: path.join(__dirname, "..", ".env.example") });

async function upsertUser({ role, employeeNo, fullName, email, password }) {
  const passwordHash = await bcrypt.hash(password, 10);

  const user = await User.findOneAndUpdate(
    { email: email.toLowerCase().trim() },
    {
      role,
      employeeNo: employeeNo.trim(),
      fullName: fullName.trim(),
      email: email.toLowerCase().trim(),
      passwordHash,
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return user;
}

async function run() {
  await connectDB();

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
    id: adminUser._id.toString(),
    email: admin.email,
    password: admin.password,
    employeeNo: admin.employeeNo,
  });
  console.log("Employee:", {
    id: employeeUser._id.toString(),
    email: employee.email,
    password: employee.password,
    employeeNo: employee.employeeNo,
  });

  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
