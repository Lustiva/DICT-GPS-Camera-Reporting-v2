const mysql = require("mysql2/promise");

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "gps_camera_db",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  namedPlaceholders: false,
});

async function connectDB() {
  const connection = await pool.getConnection();
  try {
    await connection.ping();
    console.log("MySQL connected.");
  } finally {
    connection.release();
  }
}

module.exports = connectDB;
module.exports.pool = pool;
module.exports.execute = (sql, params) => pool.execute(sql, params);
