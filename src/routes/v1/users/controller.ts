import { NextFunction, Request, Response } from "express";
import EntityNotFoundError from "../../../errors/EntityNotFoundError";
import pool from "../../../helper/database";
import bcrypt from "bcrypt";
import crypto from "crypto";
import config from "../../../config";

// Generar clave de encriptación a partir de la ENV
const ENCRYPTION_KEY = crypto
  .createHash("sha256")
  .update(config.encryptionkey || "default_key")
  .digest();

const IV = Buffer.alloc(16, 0); // ⚠️ Solo para pruebas, en prod usa IV aleatorio y guárdalo junto al dato

function encrypt(text: string): string {
  const cipher = crypto.createCipheriv("aes-256-cbc", ENCRYPTION_KEY, IV);
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  return encrypted;
}

function decrypt(encrypted: string): string {
  const decipher = crypto.createDecipheriv("aes-256-cbc", ENCRYPTION_KEY, IV);
  let decrypted = decipher.update(encrypted, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      primer_nombre,
      segundo_nombre,
      primer_apellido,
      segundo_apellido,
      telefono,
      correo,
      contrasena,
      rol,
      administrador,
    } = req.body;

    // 1. Validar campos obligatorios
    if (!primer_nombre || !primer_apellido || !correo || !contrasena) {
      res.status(400).json({ error: "Faltan campos obligatorios" });
      return;
    }

    // 2. Hashear contraseña (nunca reversible)
    const hashedPassword = await bcrypt.hash(contrasena, 10);

    // 3. Cifrar datos sensibles (PII)
    const encryptedTelefono = telefono ? encrypt(telefono) : null;
    const encryptedCorreo = correo ? encrypt(correo) : null;

    // 4. Insertar en BD
    const sqlInsert = `
      INSERT INTO usuario 
      (primer_nombre, segundo_nombre, primer_apellido, segundo_apellido, telefono, correo, contrasena, rol, administrador) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    await pool.query(sqlInsert, [
      primer_nombre,
      segundo_nombre || null,
      primer_apellido,
      segundo_apellido || null,
      encryptedTelefono,
      encryptedCorreo,
      hashedPassword,
      rol || "cliente",
      administrador || 0,
    ]);

    res.status(201).json({ message: "Usuario registrado exitosamente" });
  } catch (error) {
    console.error("Register error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
};

// UPDATE Usuario (sin contraseña ni cliente)
export const updateUser = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params; // id_usuario
    const {
      primer_nombre,
      segundo_nombre,
      primer_apellido,
      segundo_apellido,
      telefono,
      rol,
      administrador,
    } = req.body;

    await conn.beginTransaction();

    // Encriptar PII si viene en el body
    const encryptedTelefono = telefono ? encrypt(String(telefono)) : null;

    // Update usuario (sin contraseña)
    await conn.query(
      `UPDATE usuario 
       SET primer_nombre=?, segundo_nombre=?, primer_apellido=?, segundo_apellido=?, 
           telefono=?, rol=?, administrador=?
       WHERE id_usuario=?`,
      [
        String(primer_nombre),
        segundo_nombre ? String(segundo_nombre) : null,
        String(primer_apellido),
        segundo_apellido ? String(segundo_apellido) : null,
        encryptedTelefono,
        rol ? String(rol) : "cliente",
        typeof administrador === "number" ? administrador : 0,
        Number(id),
      ],
    );

    await conn.commit();
    res.json({ message: "Usuario actualizado correctamente" });
  } catch (error: unknown) {
    await conn.rollback();
    console.error("Update Usuario Error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  } finally {
    conn.release();
  }
};

// ================== Tipos ==================
interface ExecResult {
  insertId: number;
  affectedRows: number;
  warningStatus?: number;
}

// ================== Helpers sin any ==================
async function exec(
  sql: string,
  params?: readonly unknown[],
): Promise<ExecResult> {
  const result = await pool.query(sql, params);

  const { insertId, affectedRows, warningStatus } = result as {
    insertId?: number | bigint;
    affectedRows?: number;
    warningStatus?: number;
  };

  return {
    insertId: insertId ? Number(insertId) : 0,
    affectedRows: affectedRows ?? 0,
    warningStatus,
  };
}

// ================== Crear Entrenador ==================
export const createTrainer = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const conn = await pool.getConnection();
  try {
    const {
      primer_nombre,
      segundo_nombre,
      primer_apellido,
      segundo_apellido,
      telefono,
      correo,
      contrasena,
      especialidad,
      contratado_desde,
    } = req.body as Record<string, unknown>;

    await conn.beginTransaction();

    // 🔑 Hash de la contraseña
    const hashedPassword = await bcrypt.hash(String(contrasena), 10);

    // 🔐 Cifrado de PII
    const encryptedTelefono = telefono ? encrypt(String(telefono)) : null;
    const encryptedCorreo = correo ? encrypt(String(correo)) : null;

    // Insertar en usuario
    const userResult = await conn.query(
      `INSERT INTO usuario 
       (primer_nombre, segundo_nombre, primer_apellido, segundo_apellido, telefono, correo, contrasena, rol, administrador) 
       VALUES (?, ?, ?, ?, ?, ?, ?, 'entrenador', 0)`,
      [
        String(primer_nombre),
        segundo_nombre ? String(segundo_nombre) : null,
        String(primer_apellido),
        segundo_apellido ? String(segundo_apellido) : null,
        encryptedTelefono,
        encryptedCorreo,
        hashedPassword,
      ],
    );

    const userInsert: ExecResult = userResult as unknown as ExecResult;
    const userId = Number(userInsert.insertId ?? 0);

    // Insertar en entrenador
    await conn.query(
      `INSERT INTO entrenador (id_usuario, especialidad, contratado_desde) 
       VALUES (?, ?, ?)`,
      [
        userId,
        especialidad ? String(especialidad) : "No especificada",
        contratado_desde
          ? String(contratado_desde)
          : new Date().toISOString().split("T")[0],
      ],
    );

    await conn.commit();
    res.status(201).json({
      message: "Entrenador creado exitosamente",
      id_usuario: userId,
    });
  } catch (error) {
    await conn.rollback();
    console.error("Create Trainer Error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  } finally {
    conn.release();
  }
};
