const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
export const formatINR = (rupees: number) => inr.format(rupees);
export const formatPaise = (paise: number) => inr.format(paise / 100);
