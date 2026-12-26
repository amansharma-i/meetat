/**
 * One-time migration from the legacy `.meetat-data/*.json` files to MongoDB.
 *
 * Usage:
 *   MONGODB_URI="mongodb://127.0.0.1:27017/meetat" node scripts/migrate-json-to-mongo.mjs
 *   (or put MONGODB_URI / MONGODB_DB in .env.local and run `npm run migrate:json`)
 *
 * Safe to re-run: documents are upserted by their natural key.
 */
import fs from "fs";
import path from "path";
import { MongoClient } from "mongodb";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, ".meetat-data");

function loadEnvLocal() {
  const file = path.join(ROOT, ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!(key in process.env)) process.env[key] = value;
  }
}

function readJson(name) {
  const file = path.join(DATA_DIR, name);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    console.error(`Could not parse ${file}:`, err.message);
    throw new Error(`Aborting migration: invalid JSON in ${file}`);
  }
}

function resolveDbName(uri) {
  if (process.env.MONGODB_DB?.trim()) return process.env.MONGODB_DB.trim();
  try {
    const parsed = new URL(uri);
    const fromUri = parsed.pathname.replace(/^\//, "").split("/")[0];
    if (fromUri) return decodeURIComponent(fromUri);
  } catch {
    // ignore
  }
  return "meetat";
}

function normalizeDoc(collectionName, doc) {
  const normalized = { ...doc };
  if (
    (collectionName === "users" ||
      collectionName === "newsletterSubscribers" ||
      collectionName === "securityBans") &&
    typeof normalized.email === "string"
  ) {
    normalized.email = normalized.email.trim().toLowerCase();
  }
  return normalized;
}

async function upsertMany(db, collectionName, docs, keyFields) {
  if (!Array.isArray(docs) || docs.length === 0) return 0;
  const collection = db.collection(collectionName);

  // Deduplicate by natural key so case-variant/duplicate legacy rows don't
  // violate unique indexes or race within the unordered bulk write.
  const deduped = new Map();
  for (const raw of docs) {
    if (!raw || typeof raw !== "object") continue;
    const doc = normalizeDoc(collectionName, raw);
    const key = keyFields
      .map((field) => JSON.stringify(doc[field] ?? null))
      .join("|");
    deduped.set(key, doc);
  }

  const ops = Array.from(deduped.values()).map((doc) => {
    const filter = {};
    for (const field of keyFields) filter[field] = doc[field];
    const replacement = { ...doc };
    delete replacement._id;
    return { replaceOne: { filter, replacement, upsert: true } };
  });
  if (ops.length === 0) return 0;

  const res = await collection.bulkWrite(ops, { ordered: false });
  // matchedCount includes modified documents, so this is the total number of
  // source documents written (inserted or matched for replacement).
  return res.upsertedCount + res.matchedCount;
}

async function run() {
  loadEnvLocal();
  const uri = process.env.MONGODB_URI?.trim() || "mongodb://127.0.0.1:27017/meetat";
  const dbName = resolveDbName(uri);
  console.log(`Migrating ${DATA_DIR} -> ${uri.replace(/\/\/[^@]+@/, "//***@")} (db: ${dbName})`);

  if (!fs.existsSync(DATA_DIR)) {
    console.log("No .meetat-data directory found; nothing to migrate.");
    return;
  }

  const client = new MongoClient(uri);
  await client.connect();
  try {
    const db = client.db(dbName);
    const store = readJson("store.json");
    if (store) {
      const plan = [
        ["users", store.users, ["email"]],
        ["passkeys", store.passkeys, ["credentialId"]],
        ["sessions", store.sessions, ["tokenHash"]],
        ["tokens", store.tokens, ["id"]],
        ["meetings", store.meetings, ["roomCode"]],
        ["waitingRoom", store.waitingRoom, ["roomCode", "id"]],
        ["recordings", store.recordings, ["id"]],
        ["summaries", store.summaries, ["id"]],
        ["notifications", store.notifications, ["id"]],
        ["activityLogs", store.activityLogs, ["id"]],
      ];
      for (const [name, docs, keys] of plan) {
        const count = await upsertMany(db, name, docs ?? [], keys);
        console.log(`  ${name}: ${count} document(s) written`);
      }
    }

    const newsletter = readJson("newsletter.json");
    if (Array.isArray(newsletter)) {
      const count = await upsertMany(db, "newsletterSubscribers", newsletter, ["email"]);
      console.log(`  newsletterSubscribers: ${count} document(s) written`);
    }

    const security = readJson("security.json");
    if (security) {
      const bans = await upsertMany(db, "securityBans", security.bans ?? [], ["ip"]);
      const events = await upsertMany(db, "securityEvents", security.events ?? [], ["id"]);
      console.log(`  securityBans: ${bans} document(s) written`);
      console.log(`  securityEvents: ${events} document(s) written`);
    }

    console.log("Migration complete.");
  } finally {
    await client.close();
  }
}

run().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
