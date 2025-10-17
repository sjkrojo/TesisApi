import { Request, Response } from "express";
import pool from "../../../helper/database";

// ================== Tipos ==================
interface Plan {
  id_plan: number;
  precio: number;
  duracion_dias: number;
  descripcion: string;
  beneficios: string | null;
  estado: "activo" | "inactivo";
}

interface ExecResult {
  insertId: number;
  affectedRows: number;
  warningStatus?: number;
}

// ================== Helpers ==================
async function queryRows<T>(
  sql: string,
  params?: readonly unknown[],
): Promise<T[]> {
  const rows = await pool.query(sql, params);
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

// CREATE Plan
export const createPlan = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { precio, duracion_dias, descripcion, beneficios, estado } =
      req.body as Record<string, unknown>;

    const result = await exec(
      `INSERT INTO planes (precio, duracion_dias, descripcion, beneficios, estado) 
       VALUES (?, ?, ?, ?, ?)`,
      [
        Number(precio),
        Number(duracion_dias),
        String(descripcion),
        beneficios ? String(beneficios) : null,
        estado ? String(estado) : "activo",
      ],
    );

    res
      .status(201)
      .json({ message: "Plan creado exitosamente", id_plan: result.insertId });
  } catch (error: unknown) {
    console.error("Create Plan Error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
};

// READ all Plans
export const getPlans = async (req: Request, res: Response): Promise<void> => {
  try {
    const rows = await queryRows<Plan>(`SELECT * FROM planes`);
    res.json(rows);
  } catch (error: unknown) {
    console.error("Get Plans Error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
};

// READ Plan by ID
export const getPlanById = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { id } = req.params;
    const rows = await queryRows<Plan>(
      `SELECT * FROM planes WHERE id_plan = ?`,
      [Number(id)],
    );

    if (rows.length === 0) {
      res.status(404).json({ error: "Plan no encontrado" });
      return;
    }

    res.json(rows[0]);
  } catch (error: unknown) {
    console.error("Get Plan By ID Error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
};

// UPDATE Plan
export const updatePlan = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { id } = req.params;
    const { precio, duracion_dias, descripcion, beneficios, estado } =
      req.body as Record<string, unknown>;

    await exec(
      `UPDATE planes 
       SET precio=?, duracion_dias=?, descripcion=?, beneficios=?, estado=? 
       WHERE id_plan=?`,
      [
        Number(precio),
        Number(duracion_dias),
        String(descripcion),
        beneficios ? String(beneficios) : null,
        estado ? String(estado) : "activo",
        Number(id),
      ],
    );

    res.json({ message: "Plan actualizado correctamente" });
  } catch (error: unknown) {
    console.error("Update Plan Error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
};

// DELETE Plan
export const deletePlan = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const { id } = req.params;
    await exec(`DELETE FROM planes WHERE id_plan=?`, [Number(id)]);
    res.json({ message: "Plan eliminado correctamente" });
  } catch (error: unknown) {
    console.error("Delete Plan Error:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
};
