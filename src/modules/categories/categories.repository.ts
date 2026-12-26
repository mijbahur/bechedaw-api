import { db } from "../../config/db.ts";
import type { PopularCategory } from "./categories.model.ts";

const loadPopularCategories = async (): Promise<PopularCategory[]> => {
    return db.collection("listings").aggregate<PopularCategory>([
        { $match: { status: "approved", deletedAt: null } },
        { $group: { _id: "$categoryId", listingCount: { $sum: 1 } } },
        { $sort: { listingCount: -1, _id: 1 } },
        {
            $lookup: {
                from: "categories",
                localField: "_id",
                foreignField: "_id",
                as: "category",
            },
        },
        { $unwind: "$category" },
        { $match: { "category.isActive": true } },
        {
            $project: {
                _id: "$category._id",
                name: "$category.name",
                slug: "$category.slug",
                description: "$category.description",
                image: "$category.image",
                isActive: "$category.isActive",
                createdAt: "$category.createdAt",
                updatedAt: "$category.updatedAt",
                listingCount: 1,
            },
        },
    ]).toArray();
};

export default { loadPopularCategories };