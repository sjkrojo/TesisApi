import express, { Router } from "express";
import {
  createPlan,
  getPlans,
  getPlanById,
  updatePlan,
  deletePlan,
} from "./controller";

const plans: Router = express.Router();

plans.post("/createPlan", createPlan);
plans.get("/getPlans", getPlans);
plans.get("/getPlan/:id", getPlanById);
plans.put("/updatePlan/:id", updatePlan);
plans.delete("/deletePlan/:id", deletePlan);

export default plans;
