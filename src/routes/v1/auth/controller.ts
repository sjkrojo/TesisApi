import { Request, Response } from "express";
import bcrypt from "bcrypt";
import pool from "../../../helper/database";
import crypto from "crypto";
import config from "../../../config";

// ================== Encriptación ==================
const ENCRYPTION_KEY = crypto
  .createHash("sha256")
  .update(config.encryptionkey || "default_key") // misma clave que en createClient
  .digest();
const IV = Buffer.alloc(16, 0); // ⚠️ solo para pruebas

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

// ================== Tipos ==================
interface Usuario {
  id_usuario: number;
  primer_nombre: string;
  segundo_nombre: string | null;
  primer_apellido: string;
  segundo_apellido: string | null;
  telefono: string | null; // cifrado en BD
  correo: string; // cifrado en BD
  contrasena: string; // hash en BD
  rol: string;
  administrador: number; // 0/1
}

// ================== Login ==================
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const correoPlano: string | undefined = req.body.correo ?? req.body.email;
    const contrasenaPlano: string | undefined =
      req.body.contrasena ?? req.body.password;

    if (!correoPlano || !contrasenaPlano) {
      res.status(400).json({ error: "Correo y contraseña son requeridos" });
      return;
    }

    // 🔑 Encriptar el correo igual que cuando se guarda
    const correoEncrypted = encrypt(correoPlano);

    const sqlGetUser = `
      SELECT id_usuario, primer_nombre, segundo_nombre, primer_apellido, segundo_apellido,
             telefono, correo, contrasena, rol, administrador
      FROM usuario
      WHERE correo = ?
    `;

    const rows: Usuario[] = await pool.query<Usuario[]>(sqlGetUser, [
      correoEncrypted,
    ]);

    if (rows.length === 0) {
      res.status(404).json({ error: "Usuario no encontrado" });
      return;
    }

    const user = rows[0];

    // ✅ Comparar contraseña con bcrypt
    const ok = await bcrypt.compare(contrasenaPlano, user.contrasena);
    if (!ok) {
      res.status(401).json({ error: "Credenciales inválidas" });
      return;
    }

    res.status(200).json({
      message: "Login exitoso",
      user: {
        id_usuario: user.id_usuario,
        primer_nombre: user.primer_nombre,
        segundo_nombre: user.segundo_nombre,
        primer_apellido: user.primer_apellido,
        segundo_apellido: user.segundo_apellido,
        telefono: user.telefono ? decrypt(user.telefono) : null,
        correo: decrypt(user.correo), // <- lo devolvemos desencriptado
        rol: user.rol,
        administrador: user.administrador,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
};

// ================== Get All Users ==================
export const getAllUsers = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const sqlGetAll = `
      SELECT id_usuario, primer_nombre, segundo_nombre, primer_apellido, segundo_apellido,
             telefono, correo, rol, administrador
      FROM usuario
    `;
    const users: Omit<Usuario, "contrasena">[] = await pool.query(sqlGetAll);

    // 🔓 Desencriptar antes de devolver
    const usersDecrypted = users.map((u) => ({
      ...u,
      telefono: u.telefono ? decrypt(u.telefono) : null,
      correo: decrypt(u.correo),
    }));

    res.status(200).json({
      message: "Users retrieved successfully",
      users: usersDecrypted,
    });
  } catch (error) {
    console.error("Get all users error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
