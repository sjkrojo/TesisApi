import express, { Router } from "express";
import { register, createTrainer, updateUser } from "./controller";

const users: Router = express.Router();

users.post("/register", register);
users.post("/createTrainer", createTrainer);
users.put("/updateUser/:id", updateUser);

export default users;
