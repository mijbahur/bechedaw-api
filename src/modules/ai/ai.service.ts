import { FunctionCallingConfigMode, GoogleGenAI, Type, type Content } from '@google/genai';
import { env } from '../../config/env.ts';
import { ApiError } from '../../shared/api-error.ts';
import type { ListingCondition } from '../listings/listings.model.ts';
import listingsService from '../listings/listings.service.ts';

export type ChatMessage = { role: 'user' | 'assistant'; content: string };
type SearchArgs = {
  q?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  condition?: ListingCondition;
  location?: string;
};

const conditions: ListingCondition[] = ['new', 'like-new', 'used', 'refurbished'];
const systemInstruction = `You are Bechedaw Assistant, the shopping and marketplace help assistant for Bechedaw, a Bangladesh marketplace for pre-owned goods. Be concise, friendly, and clear.

For any question about current listings, availability, prices, sellers, or recommendations, use searchListings. Make recommendations only from the exact results returned by the tool. Never invent listing details, prices, seller identity, condition, or availability. If the search returns no matches, say that no matching listings were found and offer a useful way to broaden the search. Do not claim a listing is available unless it appears in the current tool results.

You may answer general marketplace questions from these facts: buyers browse a listing, confirm shipping details, pay through the secure payment provider, and the marketplace verifies payment before confirming the order. Sellers then ship. Buyers confirm delivery and can review the seller after delivery. Sellers need marketplace approval before listing. Do not invent fees, guarantees, or policies not stated here.

If asked about anything outside Bechedaw, marketplace help, or shopping, briefly say you can help with Bechedaw listings, categories, buying, selling, payment, and reviews.`;

const searchTool = {
  functionDeclarations: [{
    name: 'searchListings',
    description: 'Search currently public Bechedaw listings using user-provided filters.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        q: { type: Type.STRING, description: 'Words from the requested listing title or description.' },
        category: { type: Type.STRING, description: 'Category name or slug.' },
        minPrice: { type: Type.NUMBER, description: 'Minimum price in BDT.' },
        maxPrice: { type: Type.NUMBER, description: 'Maximum price in BDT.' },
        condition: { type: Type.STRING, enum: conditions },
        location: { type: Type.STRING, description: 'Requested city or location.' },
      },
    },
  }],
};

function readSearchArgs(value: Record<string, unknown> | undefined): SearchArgs {
  const args = value ?? {};
  return {
    ...(typeof args.q === 'string' ? { q: args.q.slice(0, 100) } : {}),
    ...(typeof args.category === 'string' ? { category: args.category.slice(0, 100) } : {}),
    ...(typeof args.minPrice === 'number' && Number.isSafeInteger(args.minPrice) && args.minPrice >= 0 ? { minPrice: args.minPrice } : {}),
    ...(typeof args.maxPrice === 'number' && Number.isSafeInteger(args.maxPrice) && args.maxPrice >= 0 ? { maxPrice: args.maxPrice } : {}),
    ...(typeof args.condition === 'string' && conditions.includes(args.condition as ListingCondition) ? { condition: args.condition as ListingCondition } : {}),
    ...(typeof args.location === 'string' ? { location: args.location.slice(0, 100) } : {}),
  };
}

async function searchListings(args: SearchArgs) {
  const result = await listingsService.getListings({ ...args, sort: 'newest', page: 1, limit: 6 });
  return result.data.map((listing) => ({
    id: listing.id,
    title: listing.title,
    price: listing.price,
    image: listing.image,
    condition: listing.condition,
    location: listing.location,
    categoryName: listing.categoryName,
  }));
}

function getClient() {
  if (!env.GEMINI_API_KEY || !env.GEMINI_AI_MODEL) {
    throw new ApiError(503, 'INTERNAL', 'The assistant is not configured yet. Please try again later.');
  }
  return new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
}

async function chat(messages: ChatMessage[]) {
  const ai = getClient();
  const contents: Content[] = messages.map((message) => ({
    role: message.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: message.content }],
  }));
  const config = {
    systemInstruction,
    tools: [searchTool],
    toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY, allowedFunctionNames: ['searchListings'] } },
    temperature: 0.2,
    maxOutputTokens: 600,
  };
  try {
    const firstResponse = await ai.models.generateContent({ model: env.GEMINI_AI_MODEL, contents, config });
    const functionCalls = firstResponse.functionCalls ?? [];
    if (!functionCalls.length) throw new Error('The assistant did not search marketplace data.');
    const results = await Promise.all(functionCalls.map(async (call) => {
      if (call.name !== 'searchListings') return [];
      return searchListings(readSearchArgs(call.args));
    }));
    const listings = [...new Map(results.flat().map((listing) => [listing.id, listing] as const)).values()];
    const modelContent = firstResponse.candidates?.[0]?.content;
    const functionResponses: Content = {
      role: 'user',
      parts: functionCalls.map((call, index) => ({
        functionResponse: {
          name: call.name ?? 'searchListings',
          response: { listings: results[index] },
        },
      })),
    };
    const finalResponse = await ai.models.generateContent({
      model: env.GEMINI_AI_MODEL,
      contents: [...contents, ...(modelContent ? [modelContent] : []), functionResponses],
      config: { systemInstruction, temperature: 0.2, maxOutputTokens: 600 },
    });
    const reply = finalResponse.text?.trim();
    if (!reply) throw new Error('The assistant returned an empty reply.');
    return { reply, listings };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, 'INTERNAL', 'The assistant is temporarily unavailable. Please try again.');
  }
}

export default { chat };
