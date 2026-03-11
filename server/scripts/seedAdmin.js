const path = require("path");
const dotenv = require("dotenv");
const bcrypt = require("bcryptjs");
const connectDB = require("../src/config/db");
const db = require("../src/config/db");

dotenv.config({ path: path.join(__dirname, "..", ".env") });
dotenv.config({ path: path.join(__dirname, "..", ".env.example") });

async function upsertUser({ role, employeeNo, fullName, email, password }) {
  const passwordHash = await bcrypt.hash(password, 10);

  const normalizedEmail = email.toLowerCase().trim();

  await db.execute(
    `INSERT INTO users (role, employeeNo, fullName, email, passwordHash, status)
     VALUES (?, ?, ?, ?, ?, 'ACTIVE')
     ON DUPLICATE KEY UPDATE
       role = VALUES(role),
       employeeNo = VALUES(employeeNo),
       fullName = VALUES(fullName),
       passwordHash = VALUES(passwordHash),
       status = 'ACTIVE'`,
    [role, employeeNo.trim(), fullName.trim(), normalizedEmail, passwordHash]
  );

  const [rows] = await db.execute(
    "SELECT id, email, employeeNo FROM users WHERE email = ? LIMIT 1",
    [normalizedEmail]
  );

  return rows[0];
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
    id: adminUser.id,
    email: admin.email,
    password: admin.password,
    employeeNo: admin.employeeNo,
  });
  console.log("Employee:", {
    id: employeeUser.id,
    email: employee.email,
    password: employee.password,
    employeeNo: employee.employeeNo,
  });
}

run().catch(async (error) => {
  console.error(error);
  process.exit(1);
});
