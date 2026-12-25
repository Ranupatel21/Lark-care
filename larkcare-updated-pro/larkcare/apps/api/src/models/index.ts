import mongoose, { Schema, type InferSchemaType, type Types } from "mongoose";

const addressSchema = new Schema({
  label: { type: String, default: "" },
  fullName: { type: String, required: true },
  phone: { type: String, required: true },
  line1: { type: String, required: true },
  line2: { type: String, default: "" },
  city: { type: String, required: true },
  state: { type: String, required: true },
  postalCode: { type: String, required: true },
  country: { type: String, default: "IN" },
  isDefaultShipping: { type: Boolean, default: false },
  isDefaultBilling: { type: Boolean, default: false },
});
const orderAddress = new Schema({}, { strict: false, _id: false });

const categorySchema = new Schema({
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  shortName: String,
  description: { type: String, default: null },
  sourceUrl: { type: String, default: null },
  subcategories: [{ slug: String, name: String, _id: false }],
  brands: { type: [{ slug: String, name: String, aliases: [String], _id: false }], default: undefined },
});

const productSchema = new Schema({
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true, index: "text" },
  category: { type: String, required: true, index: true },
  subcategory: { type: String, default: null },
  description: { type: String, default: null },
  specifications: [{ label: String, value: String, _id: false }],
  moq: { type: Number, default: null },
  unit: { type: String, default: null },
  price: { type: Number, default: null }, // INR, major units. null => quote only
  currency: { type: String, default: "INR" },
  quoteOnly: { type: Boolean, default: true },
  active: { type: Boolean, default: true },
  sourceUrl: { type: String, default: null },
  imageSources: [String],
  storefrontImages: { type: [{ src: String, alt: String, _id: false }], default: undefined },
  adminManaged: { type: Boolean, default: false, index: true },
  revision: { type: Number, default: 0 },
});

const customerSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  name: { type: String, required: true },
  phone: String,
  company: String,
  role: { type: String, enum: ["customer", "admin"], default: "customer" },
  addresses: [addressSchema],
  cartItems: [{ slug: String, quantity: Number, _id: false }],
  cartRevision: { type: Number, default: 0 },
}, { timestamps: true });

const orderLine = new Schema({
  productSlug: String, name: String, unit: String, quantity: Number, unitPricePaise: Number, lineTotalPaise: Number,
}, { _id: false });

const orderSchema = new Schema({
  orderNumber: { type: String, required: true, unique: true },
  customer: { type: Schema.Types.ObjectId, ref: "Customer", index: true },
  accessTokenHash: { type: String, required: true },
  contact: { name: String, email: { type: String, lowercase: true }, phone: String, company: String, gstin: String },
  shippingAddress: orderAddress,
  billingAddress: orderAddress,
  lines: [orderLine],
  subtotalPaise: Number, shippingPaise: Number, taxPaise: Number, totalPaise: Number,
  currency: { type: String, default: "INR" },
  status: { type: String, enum: ["pending_payment", "paid", "payment_failed", "cancelled"], default: "pending_payment", index: true },
  paymentStatus: { type: String, enum: ["pending", "paid", "failed"], default: "pending" },
  payment: { type: Schema.Types.ObjectId, ref: "Payment" },
  paidAt: Date,
  fulfillmentStatus: { type: String, enum: ["unfulfilled", "processing", "shipped", "delivered"], default: "unfulfilled" },
  trackingNumber: String,
  adminNote: { type: String, select: false },
}, { timestamps: true });

const paymentSchema = new Schema({
  order: { type: Schema.Types.ObjectId, ref: "Order", required: true, index: true },
  provider: { type: String, enum: ["razorpay"], default: "razorpay" },
  razorpayOrderId: { type: String, required: true, unique: true },
  razorpayPaymentId: { type: String, unique: true, sparse: true },
  amountPaise: { type: Number, required: true },
  currency: { type: String, default: "INR" },
  status: { type: String, enum: ["created", "authorized", "captured", "failed"], default: "created" },
  failureReason: String,
  attempts: [{ paymentId: String, status: String, error: String, at: Date, _id: false }],
}, { timestamps: true });

const webhookEventSchema = new Schema({
  eventId: { type: String, required: true, unique: true },
  event: String,
  receivedAt: { type: Date, default: Date.now },
});

const rfqSchema = new Schema({
  reference: { type: String, required: true, unique: true },
  type: { type: String, enum: ["rfq", "contact"], default: "rfq" },
  customer: { type: Schema.Types.ObjectId, ref: "Customer" },
  contact: { name: String, email: String, phone: String, company: String, country: String },
  items: [{ productSlug: String, name: String, quantity: Number, _id: false }],
  message: String,
  status: { type: String, enum: ["new", "in_review", "quoted", "closed"], default: "new" },
}, { timestamps: true });

export const Category = mongoose.model("Category", categorySchema);
export const Product = mongoose.model("Product", productSchema);
export const Customer = mongoose.model("Customer", customerSchema);
export const AdminSession = mongoose.model("AdminSession", new Schema({
  tokenHash: { type: String, required: true, unique: true },
  customer: { type: Schema.Types.ObjectId, ref: "Customer", required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}));
export const Order = mongoose.model("Order", orderSchema);
export const Payment = mongoose.model("Payment", paymentSchema);
export const WebhookEvent = mongoose.model("WebhookEvent", webhookEventSchema);
export const Rfq = mongoose.model("Rfq", rfqSchema);
export const ProductImageAsset = mongoose.model("ProductImageAsset", new Schema({
  contentType: { type: String, required: true },
  data: { type: Buffer, required: true },
}));

export type OrderDoc = InferSchemaType<typeof orderSchema> & { _id: Types.ObjectId };
export type ProductDoc = InferSchemaType<typeof productSchema> & { _id: Types.ObjectId };
