import { categoryCollection, type Category } from "./categories.model.ts";
import categoriesRepository from "./categories.repository.ts";

const loadCategories = async (): Promise<Category[]> => {
    const cursor = categoryCollection.find({ isActive: true }).sort({ name: 1 });
    const results = await cursor.toArray();
    return results;
};

const loadPopularCategories = () => categoriesRepository.loadPopularCategories();

export default {
    loadCategories,
    loadPopularCategories,
};
