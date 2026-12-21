import { categoryCollection, type Category } from "./categories.model.ts";

const loadCategories = async (): Promise<Category[]> => {
    const cursor = categoryCollection.find();
    const results = await cursor.toArray();
    return results;
};

export default {
    loadCategories,
};
