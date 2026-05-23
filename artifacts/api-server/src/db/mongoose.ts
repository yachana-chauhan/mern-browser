import mongoose from "mongoose";
import { logger } from "../lib/logger";

export async function connectMongoDB(): Promise<void> {
  const uri = process.env["MONGO_URI"];
  if (!uri) {
    throw new Error("MONGO_URI environment variable is required but was not provided.");
  }
  await mongoose.connect(uri);
  logger.info("Connected to MongoDB");
}

export { mongoose };
