import type { Request, Response } from "express";
import categoriesService from "./categories.service.ts";

const getAllCategories = async (req: Request, res: Response) => {
    const categories = await categoriesService.loadCategories();
    res.send({ data: categories });
};

const getPopularCategories = async (req: Request, res: Response) => {
    const categories = await categoriesService.loadPopularCategories();
    res.send({ data: categories });
};

export default { getAllCategories, getPopularCategories };
