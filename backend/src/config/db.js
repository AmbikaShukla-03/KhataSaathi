const mongoose = require("mongoose");

const connectDB = async () => {
  if (!process.env.MONGO_URI) {
    console.warn("MONGO_URI not set. Starting without database.");
    return false;
  }

  try {
    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 5000
    });
    console.log("MongoDB Atlas connected successfully!");
    return true;
  } catch (error) {
    console.error("MongoDB unavailable:", error.message);
    console.warn("Starting API without database. Database features may be unavailable.");
    return false;
  }
};

module.exports = connectDB;
