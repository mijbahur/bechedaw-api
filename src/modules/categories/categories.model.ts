import type { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export interface Category {
    _id?: ObjectId;
    name: string; // unique
    slug: string; // unique
    description: string;
    image: string;
    isActive: boolean;
    createdAt: string; // ISO date string
    updatedAt: string; // ISO date string
}

export type PopularCategory = Category & {
    listingCount: number;
};

// What the client may send when creating a category
export type CategoryInput = Pick<Category, "name" | "description" | "image"> & {
    isActive?: boolean;
};

export const categoryCollection = db.collection<Category>("categories");
