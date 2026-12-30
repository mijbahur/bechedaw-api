import type { Request, Response } from 'express';
import { ApiError } from '../../shared/api-error.ts';
import { asyncHandler } from '../../shared/async-handler.ts';
import service, { type ChatMessage } from './ai.service.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 50) {
    throw ApiError.badRequest('Send a message to start chatting.');
  }
  const messages = value.map((message): ChatMessage => {
    if (!isRecord(message) || (message.role !== 'user' && message.role !== 'assistant') || typeof message.content !== 'string' || !message.content.trim() || message.content.length > 1000) {
      throw ApiError.badRequest('Each message must have a valid role and contain 1-1000 characters.');
    }
    return { role: message.role, content: message.content.trim() };
  });
  if (messages[messages.length - 1]?.role !== 'user') {
    throw ApiError.badRequest('The latest message must be from the user.');
  }
  return messages.slice(-20);
}

const chat = asyncHandler(async (req: Request, res: Response) => {
  if (!isRecord(req.body)) throw ApiError.badRequest('Send a valid chat message.');
  const result = await service.chat(readMessages(req.body.messages));
  res.json({ data: result });
});

export default { chat };
