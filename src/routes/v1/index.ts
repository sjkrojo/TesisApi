import express, { Router } from "express";
import users from "./users";
import auth from "./auth";
import clients from "./clients";
import plans from "./plans";

const v1: Router = express.Router();

v1.use("/users", users);
v1.use("/auth", auth);
v1.use("/clients", clients);
v1.use("/plans", plans);

export default v1;
