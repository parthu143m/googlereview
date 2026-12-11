import { MongoClient } from "mongodb";

const options = {};

let clientPromise;

function getClientPromise() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("Please add MONGODB_URI to .env.local");
  }

  if (process.env.NODE_ENV === "development") {
    if (!globalThis._mongoClientPromise) {
      const client = new MongoClient(uri, options);
      globalThis._mongoClientPromise = client.connect();
    }
    return globalThis._mongoClientPromise;
  }

  if (!clientPromise) {
    const client = new MongoClient(uri, options);
    clientPromise = client.connect();
  }
  return clientPromise;
}

export async function getDb() {
  const client = await getClientPromise();
  const dbName = process.env.MONGODB_DB || "googlereview";
  return client.db(dbName);
}

export async function getQrCollection() {
  const db = await getDb();
  const collection = db.collection("qrcodes");
  await collection.createIndex({ code: 1 }, { unique: true });
  return collection;
}

export async function getAuthorizedUsersCollection() {
  const db = await getDb();
  const collection = db.collection("authorized_users");
  await collection.createIndex({ email: 1 }, { unique: true });
  return collection;
}

export async function getUnauthorizedUsersCollection() {
  const db = await getDb();
  return db.collection("unauthorized_users");
}
