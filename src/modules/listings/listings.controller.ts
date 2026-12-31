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
    type ListingSearchFilters,
    type ListingSort,
    listingStatuses,
    type ListingStatus,
} from './listings.model.ts';
import listingsService from './listings.service.ts';

function readQueryString(value: unknown, name: string) {
    if (value === undefined) {
        return undefined;
    }
    if (typeof value !== 'string') {
        throw ApiError.badRequest(`${name} must be a single string value.`);
    }
    return value.trim() || undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isListingCondition(value: unknown): value is ListingCondition {
    return listingConditions.some((condition) => condition === value);
}

function isListingStatus(value: string): value is ListingStatus {
    return listingStatuses.some((status) => status === value);
}

function readInteger(
    value: string | undefined,
    name: string,
    defaultValue: number,
    minimum: number,
    maximum?: number,
) {
    if (value === undefined) {
        return defaultValue;
    }
    if (!/^\d+$/.test(value)) {
        throw ApiError.badRequest(`${name} must be a whole number.`);
    }
    const number = Number(value);
    if (
        !Number.isSafeInteger(number) ||
        number < minimum ||
        (maximum !== undefined && number > maximum)
    ) {
        throw ApiError.badRequest(`${name} is outside the allowed range.`);
    }
    return number;
}

function isListingSort(value: string | undefined): value is ListingSort {
    return (
        value === 'newest' ||
        value === 'price_asc' ||
        value === 'price_desc' ||
        value === 'popular'
    );
}

function parseSearchFilters(query: Request['query']): ListingSearchFilters {
    const q = readQueryString(query.q, 'q');
    const category = readQueryString(query.category, 'category');
    const location = readQueryString(query.location, 'location');
    const condition = readQueryString(query.condition, 'condition');
    const sortValue = readQueryString(query.sort, 'sort');
    const minPriceValue = readQueryString(query.minPrice, 'minPrice');
    const maxPriceValue = readQueryString(query.maxPrice, 'maxPrice');
    const pageValue = readQueryString(query.page, 'page');
    const limitValue = readQueryString(query.limit, 'limit');

    if (q && q.length > 100) {
        throw ApiError.badRequest('Search text cannot exceed 100 characters.');
    }
    if (condition && !isListingCondition(condition)) {
        throw ApiError.badRequest('Choose a valid listing condition.');
    }
    if (sortValue && !isListingSort(sortValue)) {
        throw ApiError.badRequest('Choose a valid listing sort order.');
    }

    const minPrice =
        minPriceValue === undefined
            ? undefined
            : readInteger(minPriceValue, 'minPrice', 0, 0);
    const maxPrice =
        maxPriceValue === undefined
            ? undefined
            : readInteger(maxPriceValue, 'maxPrice', 0, 0);
    if (
        minPrice !== undefined &&
        maxPrice !== undefined &&
        minPrice > maxPrice
    ) {
        throw ApiError.badRequest('minPrice cannot be greater than maxPrice.');
    }

    return {
        ...(q ? { q } : {}),
        ...(category ? { category } : {}),
        ...(minPrice === undefined ? {} : { minPrice }),
        ...(maxPrice === undefined ? {} : { maxPrice }),
        ...(condition && isListingCondition(condition) ? { condition } : {}),
        ...(location ? { location } : {}),
        sort: sortValue && isListingSort(sortValue) ? sortValue : 'newest',
        page: readInteger(pageValue, 'page', 1, 1),
        limit: readInteger(limitValue, 'limit', 12, 1, 50),
    };
}

const getFeaturedListings = asyncHandler(async (_req: Request, res: Response) => {
    const listings = await listingsService.getFeaturedListings();
    res.json({ data: listings });
});

const getAllListings = asyncHandler(async (req: Request, res: Response) => {
    const listings = await listingsService.getListings(
        parseSearchFilters(req.query),
    );
    res.json(listings);
});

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

const getListingById = asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id;
    if (typeof id !== 'string') {
        throw ApiError.notFound('Listing not found.');
    }
    const listing = await listingsService.getListingById(id);
    res.json({ data: listing });
});

const getSellerListings = asyncHandler(async (req: Request, res: Response) => {
    const status = readQueryString(req.query.status, 'status');
    if (status && !isListingStatus(status)) {
        throw ApiError.badRequest('Choose a valid listing status.');
    }

    const listings = await listingsService.getSellerListings(
        getAuthenticatedUser(req),
        {
            ...(status && isListingStatus(status) ? { status } : {}),
            page: readInteger(
                readQueryString(req.query.page, 'page'),
                'page',
                1,
                1,
            ),
            limit: readInteger(
                readQueryString(req.query.limit, 'limit'),
                'limit',
                12,
                1,
                50,
            ),
        },
    );
    res.json(listings);
});

const getSellerListingById = asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id;
    if (typeof id !== 'string') {
        throw ApiError.notFound('Listing not found.');
    }
    const listing = await listingsService.getSellerListingById(
        getAuthenticatedUser(req),
        id,
    );
    res.json({ data: listing });
});

const updateSellerListing = asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id;
    if (typeof id !== 'string') {
        throw ApiError.notFound('Listing not found.');
    }
    const listing = await listingsService.updateSellerListing(
        getAuthenticatedUser(req),
        id,
        parseListingInput(req.body),
    );
    res.json({ data: listing });
});

const deleteSellerListing = asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id;
    if (typeof id !== 'string') {
        throw ApiError.notFound('Listing not found.');
    }
    const result = await listingsService.deleteSellerListing(
        getAuthenticatedUser(req),
        id,
    );
    res.json({ data: result });
});

export default {
    createListing,
    getFeaturedListings,
    getAllListings,
    getListingById,
    getSellerListings,
    getSellerListingById,
    updateSellerListing,
    deleteSellerListing,
};