require("dotenv").config();
const mongoose = require("mongoose");
const { randomUUID } = require("crypto");

async function migrate() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing from backend/.env");
    }

    await mongoose.connect(process.env.MONGO_URI);
    console.log("Connected to MongoDB.");

    const transactions = mongoose.connection.collection("transactions");

    const cursor = transactions.find(
      { clientId: { $exists: false } },
      { projection: { _id: 1 } }
    );

    let updated = 0;

    for await (const transaction of cursor) {
      const result = await transactions.updateOne(
        {
          _id: transaction._id,
          clientId: { $exists: false }
        },
        {
          $set: { clientId: `legacy-${randomUUID()}` }
        }
      );

      updated += result.modifiedCount;
    }

    await transactions.createIndex(
      { clientId: 1 },
      { unique: true, name: "clientId_unique" }
    );

    console.log(`Migration complete. Updated ${updated} old transactions.`);
    console.log("Unique clientId index created successfully.");
  } catch (error) {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

migrate();
