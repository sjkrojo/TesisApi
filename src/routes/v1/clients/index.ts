import express, { Router } from "express";
import {
  createClient,
  getClients,
  deleteClient,
  getClientById,
  updateClient,
} from "./controller";

const clients: Router = express.Router();

clients.post("/createClient", createClient);
clients.put("/updateClient/:id", updateClient);
clients.delete("/deleteClient/:id", deleteClient);
clients.get("/getClients", getClients);
clients.get("/getClientById/:id", getClientById);

export default clients;
