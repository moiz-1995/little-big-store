/**
 * Single source of truth for store-level configuration.
 *
 * Phase 1: these are literals. Phase 2: this object is hydrated from the
 * `settings` table via SettingsRepository, and the admin Settings screen
 * writes to it. Nothing else in the app should hard-code a threshold,
 * a phone number, or a delivery fee.
 */

export const SITE = {
  name: "LITTLE / BIG",
  nameCompact: "LITTLE/BIG",
  descriptor: "Everyday Carry Goods",
  tagline: "Carry better. Every day.",
  description:
    "Everyday carry goods for school, work and travel. Backpacks, lunch boxes, bottles and bags — considered design at a fair price. Cash on delivery across Pakistan.",
  url: "https://littlebig.pk",
  locale: "en-PK",
} as const;

export const COMMERCE = {
  currency: "PKR",
  currencySymbol: "Rs.",
  /** Orders at or above this subtotal ship free. Owner-editable in Settings. */
  freeDeliveryThreshold: 4500,
  standardDeliveryFee: 250,
  deliveryEstimate: "2–4 working days",
  deliveryEstimateRemote: "4–7 working days",
  returnWindowDays: 7,
  lowStockThreshold: 5,
} as const;

/**
 * The owner's real contact details. These dial and email a live person, so
 * treat them as production data: they are editable from admin Settings and
 * should not be duplicated anywhere else in the codebase.
 */
export const CONTACT = {
  whatsapp: {
    /** E.164 without '+'. Empty string = WhatsApp CTAs render as "not configured". */
    phone: "923355545892",
    displayPhone: "0335 5545892",
    defaultMessage: "Hi! I'd like some help with an order from LITTLE / BIG.",
  },
  email: "agha.moiz1995@yahoo.com",
  supportHours: "Mon–Sat, 10am – 7pm PKT",
  addressLines: ["Rawalpindi, Punjab", "Pakistan"],
} as const;

/** Where orders ship from. Delivery copy and timings are derived from this. */
export const SHIPS_FROM = {
  city: "Rawalpindi",
  shortName: "Pindi",
  /** Cities that get the fast lane because they are on our doorstep. */
  sameRegion: ["Rawalpindi", "Islamabad"],
} as const;

/** The person who built it. Rendered in the footer. */
export const MAKER = {
  name: "Agha Moiz",
  handle: "aghamoiz",
} as const;

export const PAYMENT_METHODS = [
  {
    id: "cod",
    label: "Cash on Delivery",
    blurb: "Pay the rider when your order arrives.",
    status: "live",
  },
  {
    id: "bank_transfer",
    label: "Bank Transfer",
    blurb: "Transfer first, then send us the receipt.",
    status: "live",
  },
  {
    id: "jazzcash",
    label: "JazzCash",
    blurb: "Coming soon.",
    status: "planned",
  },
  {
    id: "easypaisa",
    label: "Easypaisa",
    blurb: "Coming soon.",
    status: "planned",
  },
  {
    id: "card",
    label: "Debit / Credit Card",
    blurb: "Coming soon.",
    status: "planned",
  },
] as const;

export type PaymentMethodId = (typeof PAYMENT_METHODS)[number]["id"];

export const PROVINCES = [
  "Sindh",
  "Punjab",
  "Khyber Pakhtunkhwa",
  "Balochistan",
  "Islamabad Capital Territory",
  "Gilgit-Baltistan",
  "Azad Jammu & Kashmir",
] as const;

export const MAJOR_CITIES = [
  "Karachi",
  "Lahore",
  "Islamabad",
  "Rawalpindi",
  "Faisalabad",
  "Multan",
  "Peshawar",
  "Quetta",
  "Hyderabad",
  "Sialkot",
  "Gujranwala",
  "Sukkur",
  "Abbottabad",
  "Bahawalpur",
] as const;

/**
 * Phase-1 flag. Anything that would be dishonest without a backend
 * (real payments, real reviews, real auth) checks this and labels itself.
 */
export const IS_DEMO_DATA = true;
