import { categoryCollection, type Category } from "./categories.model.ts";
import categoriesRepository from "./categories.repository.ts";
import { ApiError } from "../../shared/api-error.ts";
import { ObjectId } from "mongodb";
import { listingCollection } from "../listings/listings.model.ts";

const createCategory = async (input: {
    name: string;
    description: string;
    image: string;
    isActive: boolean;
}) => {
    const slug = input.name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    if (!slug) throw ApiError.badRequest("Category name must contain letters or numbers.");
    if (await categoryCollection.findOne({ $or: [{ name: input.name }, { slug }] })) {
        throw ApiError.conflict("A category with this name already exists.");
    }
    const now = new Date().toISOString();
    const category: Category = { ...input, slug, createdAt: now, updatedAt: now };
    const result = await categoryCollection.insertOne(category);
    return { ...category, _id: result.insertedId };
};

const loadCategories = async (): Promise<Category[]> => {
    const cursor = categoryCollection.find({ isActive: true }).sort({ name: 1 });
    const results = await cursor.toArray();
    return results;
};

const loadAdminCategories = async () => {
    const [categories, counts] = await Promise.all([
        categoryCollection.find({}).sort({ name: 1 }).toArray(),
        listingCollection.aggregate<{ _id: ObjectId; count: number }>([
            { $group: { _id: "$categoryId", count: { $sum: 1 } } },
        ]).toArray(),
    ]);
    const countById = new Map(counts.map(({ _id, count }) => [String(_id), count]));
    return categories.map((category) => ({
        ...category,
        listingCount: countById.get(String(category._id)) ?? 0,
    }));
};

const updateCategory = async (id: string, input: { name: string; description: string; image: string; isActive: boolean }) => {
    if (!ObjectId.isValid(id)) throw ApiError.notFound("Category not found.");
    const slug = input.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!slug) throw ApiError.badRequest("Category name must contain letters or numbers.");
    const conflict = await categoryCollection.findOne({ _id: { $ne: new ObjectId(id) }, $or: [{ name: input.name }, { slug }] });
    if (conflict) throw ApiError.conflict("A category with this name already exists.");
    const result = await categoryCollection.findOneAndUpdate(
        { _id: new ObjectId(id) },
        { $set: { ...input, slug, updatedAt: new Date().toISOString() } },
        { returnDocument: "after" },
    );
    if (!result) throw ApiError.notFound("Category not found.");
    return result;
};

const deleteCategory = async (id: string) => {
    if (!ObjectId.isValid(id)) throw ApiError.notFound("Category not found.");
    const categoryId = new ObjectId(id);
    if (await listingCollection.findOne({ categoryId })) throw ApiError.conflict("This category still has listings and cannot be deleted.");
    const result = await categoryCollection.deleteOne({ _id: categoryId });
    if (!result.deletedCount) throw ApiError.notFound("Category not found.");
};

const loadPopularCategories = () => categoriesRepository.loadPopularCategories();

export default {
    loadCategories,
    loadAdminCategories,
    loadPopularCategories,
    createCategory,
    updateCategory,
    deleteCategory,
};
