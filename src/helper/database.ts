import mariadb, { Pool } from "mariadb";
import config from "../config"; // if config is also TS, rename it to config.ts

// create pool with proper typing
const pool: Pool = mariadb.createPool({
  host: config.host,
  user: config.user,
  port: parseInt(config.dbport, 10),
  password: config.password,
  database: config.database,
  connectionLimit: 5,
});

// test connection once at startup
(async () => {
  try {
    const connection = await pool.getConnection();
    console.log("Database connection successful!");
    connection.release();
  } catch (err: unknown) {
    if (err instanceof Error) {
      console.error("Database connection error:", err.message);
    } else {
      console.error("Unexpected error:", err);
    }
  }
})();

export default pool;
