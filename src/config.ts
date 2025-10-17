const config = {
  env: process.env.NODE_ENV || "development",
  host: process.env.HOST_ENV || "0.0.0.0",
  user: process.env.USER_ENV || "root",
  dbport: process.env.PORT_ENV || "3306",
  password: process.env.PASSWORD_ENV || "12345",
  database: process.env.DATABASE_ENV || "body_flex",
  port: parseInt(process.env.PORT || "3000"),
  debug: process.env.APP_DEBUG === "true",
  bcrypt: process.env.BCRYPT_SALT_ROUNDS || "10",
  encryptionkey: process.env.DATA_ENCRYPTION_KEY || "Default Key",
};

export default config;
