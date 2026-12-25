import "dotenv/config";
import mongoose from "mongoose";
import { z } from "zod";
import { loadEnv } from "../src/config/env.js";
import { Customer } from "../src/models/index.js";

const email = z.string().trim().toLowerCase().email().parse(process.argv[2]);
const env = loadEnv();
await mongoose.connect(env.MONGODB_URI);
try {
  const result = await Customer.updateOne({ email }, { $set: { role: "admin" } });
  if (!result.matchedCount) throw new Error("Create this account on the storefront before granting admin access.");
  console.log(`Admin access granted to ${email}.`);
} finally {
  await mongoose.disconnect();
}
