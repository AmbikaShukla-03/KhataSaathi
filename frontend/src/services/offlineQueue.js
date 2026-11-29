import { openDB } from "idb";

const DB_NAME = "khatasaathi-offline";
const STORE_NAME = "pending-transactions";

const dbPromise = openDB(DB_NAME, 1, {
  upgrade(db) {
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      db.createObjectStore(STORE_NAME, {
        keyPath: "clientId"
      });
    }
  }
});

export async function savePendingTransaction(transaction) {
  const db = await dbPromise;
  await db.put(STORE_NAME, transaction);
}

export async function getPendingTransactions() {
  const db = await dbPromise;
  return db.getAll(STORE_NAME);
}

export async function removePendingTransaction(clientId) {
  const db = await dbPromise;
  await db.delete(STORE_NAME, clientId);
}

export async function getPendingTransactionCount() {
  const db = await dbPromise;
  return db.count(STORE_NAME);
}
