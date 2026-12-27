import { listingCollection, type CreatedListing, type Listing } from './listings.model.ts';

const create = async (listing: Listing): Promise<CreatedListing> => {
  const result = await listingCollection.insertOne(listing);
  return {
    id: result.insertedId.toHexString(),
    title: listing.title,
    status: 'pending',
    createdAt: listing.createdAt,
  };
};

export default { create };