import { ObjectId } from 'mongodb';
import { db } from '../../config/db.ts';
import type { IdentityProfile, IdentityProfileUpdate } from './identity.model.ts';

const users = db.collection<IdentityProfile>('users');

function databaseUserId(userId: string): ObjectId | string {
  return /^[a-f\d]{24}$/i.test(userId) ? new ObjectId(userId) : userId;
}

const findById = (userId: string) =>
  users.findOne({ _id: databaseUserId(userId) });

async function updateById(userId: string, updates: IdentityProfileUpdate) {
  await users.updateOne(
    { _id: databaseUserId(userId) },
    { $set: { ...updates, updatedAt: new Date() } },
  );
  return findById(userId);
}

export default { findById, updateById };
