import "dotenv/config";
import mongoose from "mongoose";
import { loadEnv } from "../src/config/env.js";
import { seedCatalog } from "../src/services/seed.js";

const env = loadEnv();
await mongoose.connect(env.MONGODB_URI);
const result = await seedCatalog(env.CATALOG_PATH);
console.log(`Seeded ${result.categories} categories and ${result.products} products from ${env.CATALOG_PATH}`);
await mongoose.disconnect();
