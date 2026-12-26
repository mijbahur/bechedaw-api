import { MongoClient } from 'mongodb';
import { env } from './env.ts';

export const client = new MongoClient(env.MONGODB_URI);

export async function connectToMongoDB() {
  try {
    await client.connect();
    console.log('You successfully connected to MongoDB!');
    return client;
  } catch (err) {
    console.error('Failed to connect to MongoDB');
    console.dir(err);
    throw err;
  }
}

export const db = client.db('bechedawDB');

// Call this only when your application terminates
export async function disconnectFromMongoDB() {
  await client.close();
}