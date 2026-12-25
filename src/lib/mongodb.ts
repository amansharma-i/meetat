import { MongoClient, type Db } from "mongodb";

const DEFAULT_URI = "mongodb://127.0.0.1:27017/meetat";
const DEFAULT_DB_NAME = "meetat";

type MongoCache = {
  client: MongoClient;
  dbPromise: Promise<Db>;
};

declare global {
  var __meetatMongo: MongoCache | undefined;
}

function resolveDbName(uri: string): string {
  if (process.env.MONGODB_DB?.trim()) return process.env.MONGODB_DB.trim();
  try {
    const parsed = new URL(uri);
    const fromUri = parsed.pathname.replace(/^\//, "").split("/")[0];
    if (fromUri) return decodeURIComponent(fromUri);
  } catch {
    // Ignore malformed URL; fall back to default db name.
  }
  return DEFAULT_DB_NAME;
}

async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("users").createIndex(
      { "providers.provider": 1, "providers.providerAccountId": 1 },
      { name: "providers_lookup" }
    ),
    db.collection("passkeys").createIndex({ credentialId: 1 }, { unique: true }),
    db.collection("passkeys").createIndex({ userId: 1 }),
    db.collection("sessions").createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection("sessions").createIndex({ userId: 1 }),
    db.collection("tokens").createIndex({ email: 1, purpose: 1 }),
    db.collection("meetings").createIndex({ roomCode: 1 }, { unique: true }),
    db.collection("meetings").createIndex({ hostId: 1 }),
    db.collection("waitingRoom").createIndex({ roomCode: 1, id: 1 }),
    db.collection("recordings").createIndex({ hostId: 1 }),
    db.collection("recordings").createIndex({ roomCode: 1 }),
    db.collection("recordings").createIndex({ egressId: 1 }),
    db.collection("summaries").createIndex({ hostId: 1 }),
    db.collection("notifications").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("activityLogs").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("newsletterSubscribers").createIndex({ email: 1 }, { unique: true }),
    db.collection("securityBans").createIndex({ ip: 1 }, { unique: true }),
    db.collection("securityEvents").createIndex({ timestamp: -1 }),
    db.collection("securityEvents").createIndex({ ip: 1 }),
  ]);
}

function createConnection(): MongoCache {
  const uri = process.env.MONGODB_URI?.trim() || DEFAULT_URI;
  const client = new MongoClient(uri);
  const dbPromise = client
    .connect()
    .then(async (connected) => {
      const db = connected.db(resolveDbName(uri));
      await ensureIndexes(db);
      return db;
    })
    .catch((err) => {
      // Allow the next call to retry connecting instead of caching a rejected promise.
      if (globalThis.__meetatMongo?.client === client) {
        globalThis.__meetatMongo = undefined;
      }
      void client.close().catch(() => undefined);
      throw err;
    });

  return { client, dbPromise };
}

export function getMongoClient(): MongoClient {
  if (!globalThis.__meetatMongo) {
    globalThis.__meetatMongo = createConnection();
  }
  return globalThis.__meetatMongo.client;
}

export async function getDb(): Promise<Db> {
  if (!globalThis.__meetatMongo) {
    globalThis.__meetatMongo = createConnection();
  }
  return globalThis.__meetatMongo.dbPromise;
}
