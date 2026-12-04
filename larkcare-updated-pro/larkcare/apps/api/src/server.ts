import "dotenv/config";
import mongoose from "mongoose";
import { loadEnv } from "./config/env.js";
import { createApp } from "./app.js";
import { createRazorpayGateway } from "./services/razorpay.js";

const env = loadEnv();
await mongoose.connect(env.MONGODB_URI);
const gateway = createRazorpayGateway(env);
if (!gateway) console.warn("[payments] RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET not set: online payments are disabled.");
if (gateway && !env.RAZORPAY_WEBHOOK_SECRET) console.warn("[payments] RAZORPAY_WEBHOOK_SECRET not set: webhooks will be rejected.");

const server = createApp({ env, gateway }).listen(env.PORT, () => console.log(`Lark Care API listening on :${env.PORT} (${env.NODE_ENV})`));
const shutdown = () => { server.close(() => { void mongoose.disconnect().then(() => process.exit(0)); }); };
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
