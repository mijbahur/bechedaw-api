import type { Request, Response } from "express";
import { ObjectId } from 'mongodb';
import { getAuthenticatedUser } from '../../middleware/require-auth.ts';
import { ApiError } from '../../shared/api-error.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import {
    listingConditions,
    type CreateListingInput,
    type ListingCondition,
    type ListingImage,
} from './listings.model.ts';
import listingsService from './listings.service.ts';

const getAllListings = async (req: Request, res: Response) => {
    res.send('Hello from the listings controller!');
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isListingCondition(value: unknown): value is ListingCondition {
    return listingConditions.some((condition) => condition === value);
}

function parseListingInput(body: unknown): CreateListingInput {
    if (
        !isRecord(body) ||
        typeof body.title !== 'string' ||
        typeof body.description !== 'string' ||
        typeof body.price !== 'number' ||
        typeof body.categoryId !== 'string' ||
        typeof body.condition !== 'string' ||
        typeof body.location !== 'string' ||
        !Array.isArray(body.images)
    ) {
        throw ApiError.badRequest('Complete all listing fields and add images.');
    }

    const title = body.title.trim();
    const description = body.description.trim();
    const location = body.location.trim();
    const categoryId = body.categoryId.trim();

    if (
        title.length < 5 ||
        title.length > 100 ||
        description.length < 20 ||
        description.length > 2000 ||
        !Number.isInteger(body.price) ||
        body.price < 1 ||
        body.price > 100_000_000 ||
        !ObjectId.isValid(categoryId) ||
        !isListingCondition(body.condition) ||
        location.length < 1
    ) {
        throw ApiError.badRequest(
            'Check the title, description, category, condition, price, and location.',
        );
    }

    if (body.images.length < 1 || body.images.length > 6) {
        throw ApiError.badRequest('Add between 1 and 6 listing images.');
    }

    const images: ListingImage[] = body.images.map((image) => {
        if (
            !isRecord(image) ||
            typeof image.url !== 'string' ||
            typeof image.publicId !== 'string' ||
            !image.url.trim() ||
            !image.publicId.trim()
        ) {
            throw ApiError.badRequest('Each listing image must be uploaded first.');
        }
        return { url: image.url.trim(), publicId: image.publicId.trim() };
    });

    if (new Set(images.map((image) => image.publicId)).size !== images.length) {
        throw ApiError.badRequest('Remove duplicate listing images.');
    }

    return {
        title,
        description,
        price: body.price,
        categoryId,
        condition: body.condition,
        location,
        images,
    };
}

const createListing = asyncHandler(async (req: Request, res: Response) => {
    const listing = await listingsService.createListing(
        getAuthenticatedUser(req),
        parseListingInput(req.body),
    );
    res.status(201).json({ data: listing });
});

export default { createListing, getAllListings };