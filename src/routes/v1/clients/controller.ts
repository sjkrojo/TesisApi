import { Request, Response } from "express";
import pool from "../../../helper/database";
import bcrypt from "bcrypt";
import crypto from "crypto";
import config from "../../../config";

// ================== Encriptación ==================
const ENCRYPTION_KEY = crypto
  .createHash("sha256")
  .update(config.encryptionkey || "default_key") // asegúrate de que en config.ts se llame encryptionKey
  .digest();
const IV = Buffer.alloc(16, 0); // ⚠️ para pruebas únicamente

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
  correo: string | null; // cifrado en BD
  rol: string;
  administrador: number;
}

interface Cliente {
  id_cliente: number;
  id_usuario: number;
  fecha_inicio: string; // ISO date string
  id_plan: number;
  soporte_pago: string;
  id_entrenador_creador: number;
}

type ClienteCompleto = Usuario & Cliente;

interface ExecResult {
  insertId: number;
  affectedRows: number;
  warningStatus?: number;
}

// ================== Helpers sin any ==================
async function queryRows<T>(
  sql: string,
  params?: readonly unknown[],
): Promise<T[]> {
  const rows = await pool.query(sql, params);

  // en mariadb, `pool.query` devuelve:
  // - SELECT → RowDataPacket[] (array de objetos)
  // - INSERT/UPDATE/DELETE → OkPacket (objeto con insertId, affectedRows, etc.)
  return rows as T[];
}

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

// ================== CRUD ==================

// CREATE Cliente + Usuario
export const createClient = async (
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
      rol,
      administrador,
      fecha_inicio,
      id_plan,
      soporte_pago,
      id_entrenador_creador,
    } = req.body as Record<string, unknown>;

    await conn.beginTransaction();

    // Hash de contraseña
    const hashedPassword = await bcrypt.hash(String(contrasena), 10);

    // Cifrado de PII
    const encryptedTelefono = telefono ? encrypt(String(telefono)) : null;
    const encryptedCorreo = correo ? encrypt(String(correo)) : null;

    // Insertar usuario (usamos la conexión para mantener la transacción)
    const userResultUnknown = await conn.query(
      `INSERT INTO usuario 
       (primer_nombre, segundo_nombre, primer_apellido, segundo_apellido, telefono, correo, contrasena, rol, administrador) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(primer_nombre),
        segundo_nombre ? String(segundo_nombre) : null,
        String(primer_apellido),
        segundo_apellido ? String(segundo_apellido) : null,
        encryptedTelefono,
        encryptedCorreo,
        hashedPassword,
        rol ? String(rol) : "cliente",
        typeof administrador === "number" ? administrador : 0,
      ],
    );

    // Normalizar resultado de INSERT (mariadb)
    const userInsert = userResultUnknown as unknown as ExecResult;
    const userId = Number((userInsert as ExecResult).insertId ?? 0);

    // Insertar cliente
    await conn.query(
      `INSERT INTO cliente 
       (id_usuario, fecha_inicio, id_plan, soporte_pago, id_entrenador_creador) 
       VALUES (?, ?, ?, ?, ?)`,
      [
        userId,
        String(fecha_inicio),
        Number(id_plan),
        String(soporte_pago),
        Number(id_entrenador_creador),
      ],
    );

    await conn.commit();
    res.status(201).json({ message: "Cliente creado exitosamente", userId });
  } catch (error: unknown) {
    await conn.rollback();
    console.error("Create Cliente Error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  } finally {
    conn.release();
  }
};

// READ all clientes
export const getClients = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const rows = await queryRows<ClienteCompleto>(
      `SELECT u.id_usuario, u.primer_nombre, u.segundo_nombre, 
              u.primer_apellido, u.segundo_apellido, 
              u.telefono, u.correo, u.rol, u.administrador,
              c.id_cliente, c.fecha_inicio, c.id_plan, c.soporte_pago, c.id_entrenador_creador
       FROM usuario u
       INNER JOIN cliente c ON u.id_usuario = c.id_usuario`,
    );

    const clientes = rows.map((row) => ({
      ...row,
      telefono: row.telefono ? decrypt(row.telefono) : null,
      correo: row.correo ? decrypt(row.correo) : null,
    }));

    res.json(clientes);
  } catch (error: unknown) {
    console.error("Get Clientes Error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
};

// READ by ID
export const getClientById = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { id } = req.params;
    const rows = await queryRows<ClienteCompleto>(
      `SELECT u.id_usuario, u.primer_nombre, u.segundo_nombre, 
              u.primer_apellido, u.segundo_apellido, 
              u.telefono, u.correo, u.rol, u.administrador,
              c.id_cliente, c.fecha_inicio, c.id_plan, c.soporte_pago, c.id_entrenador_creador
       FROM usuario u
       INNER JOIN cliente c ON u.id_usuario = c.id_usuario
       WHERE u.id_usuario = ?`,
      [Number(id)],
    );

    if (rows.length === 0) {
      res.status(404).json({ error: "Cliente no encontrado" });
      return;
    }

    const cliente = rows[0];
    const respuesta: ClienteCompleto = {
      ...cliente,
      telefono: cliente.telefono ? decrypt(cliente.telefono) : null,
      correo: cliente.correo ? decrypt(cliente.correo) : null,
    };

    res.json(respuesta);
  } catch (error: unknown) {
    console.error("Get Cliente by ID Error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
};

// UPDATE Cliente + Usuario
export const updateClient = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const {
      primer_nombre,
      segundo_nombre,
      primer_apellido,
      segundo_apellido,
      telefono,
      rol,
      administrador,
      fecha_inicio,
      id_plan,
      soporte_pago,
      id_entrenador_creador,
    } = req.body as Record<string, unknown>;

    await conn.beginTransaction();

    const encryptedTelefono = telefono ? encrypt(String(telefono)) : null;

    // Update usuario
    await conn.query(
      `UPDATE usuario 
       SET primer_nombre=?, segundo_nombre=?, primer_apellido=?, segundo_apellido=?, 
           telefono=?, 
           rol=?, administrador=?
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

    // Update cliente
    await conn.query(
      `UPDATE cliente 
       SET fecha_inicio=?, id_plan=?, soporte_pago=?, id_entrenador_creador=?
       WHERE id_usuario=?`,
      [
        String(fecha_inicio),
        Number(id_plan),
        String(soporte_pago),
        Number(id_entrenador_creador),
        Number(id),
      ],
    );

    await conn.commit();
    res.json({ message: "Cliente actualizado correctamente" });
  } catch (error: unknown) {
    await conn.rollback();
    console.error("Update Cliente Error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  } finally {
    conn.release();
  }
};

// DELETE Cliente + Usuario
export const deleteClient = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;

    await conn.beginTransaction();
    await conn.query(`DELETE FROM cliente WHERE id_usuario=?`, [Number(id)]);
    await conn.query(`DELETE FROM usuario WHERE id_usuario=?`, [Number(id)]);
    await conn.commit();

    res.json({ message: "Cliente eliminado correctamente" });
  } catch (error: unknown) {
    await conn.rollback();
    console.error("Delete Cliente Error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  } finally {
    conn.release();
  }
};
