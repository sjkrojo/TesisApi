import express, { Router } from "express";
import { login, getAllUsers } from "./controller";

const auth: Router = express.Router();

auth.post("/login", login);
auth.get("/GetAllUsers", getAllUsers);

export default auth;
