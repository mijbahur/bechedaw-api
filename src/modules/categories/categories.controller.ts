import type { Request, Response } from "express";
import categoriesService from "./categories.service.ts";

const getAllCategories = async (req: Request, res: Response) => {
    const categories = await categoriesService.loadCategories();
    res.send({ data: categories });
};

export default { getAllCategories };
