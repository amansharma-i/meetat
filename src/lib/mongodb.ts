import {
  MongoClient,
  type Db,
  type IndexDescription,
  type ObjectId,
} from "mongodb";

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

async function ensureUniqueIndexSafe(
  db: Db,
  collectionName: string,
  keys: IndexDescription["key"],
  options: {
    name: string;
    partialFilterExpression?: Record<string, unknown>;
  },
  duplicateFilter: Record<string, unknown>
): Promise<void> {
  const collection = db.collection(collectionName);
  const create = () =>
    collection.createIndex(keys, {
      name: options.name,
      unique: true,
      ...(options.partialFilterExpression
        ? { partialFilterExpression: options.partialFilterExpression }
        : {}),
    });

  try {
    await create();
    return;
  } catch (err) {
    const code = (err as { code?: number }).code;
    if (code !== 11000 && code !== 86) throw err;
  }

  // Existing duplicate rows prevent the unique index. Keep the oldest document
  // for each key and remove the duplicates before retrying.
  const groupId: Record<string, string> = {};
  for (const field of Object.keys(keys)) groupId[field] = `$${field}`;
  const duplicates = await collection
    .aggregate<{ _id: Record<string, unknown>; ids: ObjectId[]; count: number }>([
      { $match: duplicateFilter },
      { $sort: { _id: 1 } },
      {
        $group: {
          _id: groupId,
          ids: { $push: "$_id" },
          count: { $sum: 1 },
        },
      },
      { $match: { count: { $gt: 1 } } },
    ])
    .toArray();

  if (duplicates.length > 0) {
    await collection.bulkWrite(
      duplicates.map((group) => ({
        deleteMany: {
          filter: { _id: { $in: group.ids.slice(1) } },
        },
      })),
      { ordered: false }
    );
  }
  await create();
}

async function ensureIndexes(db: Db): Promise<void> {
  // Legacy non-unique indexes that conflict with the unique variants below.
  await db.collection("waitingRoom").dropIndex("roomCode_1_id_1").catch(() => {});
  await db.collection("recordings").dropIndex("egressId_1").catch(() => {});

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
    db.collection("sessions").createIndex(
      { expiresAtDate: 1 },
      { name: "ttl_sessions", expireAfterSeconds: 0 }
    ),
    db.collection("tokens").createIndex({ email: 1, purpose: 1 }),
    db.collection("tokens").createIndex(
      { expiresAtDate: 1 },
      { name: "ttl_tokens", expireAfterSeconds: 0 }
    ),
    db.collection("meetings").createIndex({ roomCode: 1 }, { unique: true }),
    db.collection("meetings").createIndex({ hostId: 1 }),
    ensureUniqueIndexSafe(
      db,
      "waitingRoom",
      { roomCode: 1, id: 1 },
      { name: "uniq_waiting_room_entry" },
      {
        roomCode: { $type: "string" },
        id: { $type: "string" },
      }
    ),
    db.collection("waitingRoom").createIndex(
      { createdAtDate: 1 },
      { name: "ttl_waiting_room", expireAfterSeconds: 7 * 24 * 60 * 60 }
    ),
    db.collection("recordings").createIndex({ hostId: 1 }),
    db.collection("recordings").createIndex({ roomCode: 1 }),
    ensureUniqueIndexSafe(
      db,
      "recordings",
      { egressId: 1 },
      {
        name: "uniq_recording_egress",
        partialFilterExpression: { egressId: { $type: "string" } },
      },
      { egressId: { $type: "string" } }
    ),
    db.collection("summaries").createIndex({ hostId: 1 }),
    db.collection("notifications").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("activityLogs").createIndex({ userId: 1, createdAt: -1 }),
    db.collection("newsletterSubscribers").createIndex({ email: 1 }, { unique: true }),
    db.collection("securityBans").createIndex({ ip: 1 }, { unique: true }),
    db.collection("securityEvents").createIndex({ timestamp: -1 }),
    db.collection("securityEvents").createIndex({ ip: 1 }),
    db.collection("securityEvents").createIndex(
      { createdAtDate: 1 },
      { name: "ttl_security_events", expireAfterSeconds: 30 * 24 * 60 * 60 }
    ),
  ]);
}

function createConnection(): MongoCache {
  const uri = process.env.MONGODB_URI?.trim() || DEFAULT_URI;
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 8_000,
    connectTimeoutMS: 8_000,
  });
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
