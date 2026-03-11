const mysql = require("mysql2/promise");

const pool = mysql.createPool({
  host: "localhost",
  user: "root",
  password: "",
  database: "gps_camera_db",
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
