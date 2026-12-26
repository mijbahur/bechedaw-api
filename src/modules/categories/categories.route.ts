import express, { type Request, type Response } from "express";
import categoriesController from "./categories.controller.ts";

export const categoriesRouter = express.Router();

categoriesRouter.get("/popular", categoriesController.getPopularCategories);
categoriesRouter.get("/", categoriesController.getAllCategories);
