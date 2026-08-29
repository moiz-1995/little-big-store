import type { Customer, Discount, Order } from "@/lib/domain/types";

/**
 * DEMO ORDERS — Phase 1.
 *
 * Invented names, invented numbers. `isDemo: true` on every record; the admin
 * order table renders a DEMO chip so nobody mistakes these for real customers.
 * Phase 2: `orders` + `order_items` tables.
 */

const order = (
  o: Omit<Order, "isDemo" | "subtotal" | "total"> & { subtotal?: number }
): Order => {
  const subtotal =
    o.subtotal ?? o.items.reduce((n, i) => n + i.lineTotal, 0);
  return {
    ...o,
    subtotal,
    total: subtotal + o.deliveryFee - o.discount,
    isDemo: true,
  };
};

export const DEMO_ORDERS: Order[] = [
  order({
    id: "o-1041",
    orderNumber: "LB-1041",
    createdAt: "2026-08-27T14:22:00.000Z",
    customer: { fullName: "Ayesha Tariq", phone: "0300 1234567", email: "ayesha.demo@example.com", address: "House 21, Street 8, Phase 5 DHA", area: "DHA Phase 5", city: "Karachi", province: "Sindh" },
    items: [
      { productId: "p-orbit", productName: "Orbit Kids Backpack", variantLabel: "Mango", sku: "LB-ORB-18-MAN", quantity: 1, unitPrice: 4850, lineTotal: 4850, imageSrc: "/products/orbit-kids-backpack/mango-front.webp" },
      { productId: "p-pip", productName: "Pip Kids Bottle", variantLabel: "Coral", sku: "LB-PIP-600-COR", quantity: 2, unitPrice: 1950, lineTotal: 3900, imageSrc: "/products/pip-kids-bottle/coral-front.webp" },
    ],
    deliveryFee: 0, discount: 0,
    paymentMethod: "cod", paymentStatus: "cod_pending", status: "new",
    customerNotes: "Please call before delivery, gate is locked till 5pm.",
  }),
  order({
    id: "o-1040",
    orderNumber: "LB-1040",
    createdAt: "2026-08-27T11:05:00.000Z",
    customer: { fullName: "Bilal Hussain", phone: "0321 9876543", address: "Flat 3B, Askari 11", area: "Askari 11", city: "Lahore", province: "Punjab" },
    items: [
      { productId: "p-meridian", productName: "Meridian Laptop Backpack", variantLabel: "Ink", sku: "LB-MER-22-INK", quantity: 1, unitPrice: 9850, lineTotal: 9850, imageSrc: "/products/meridian-laptop-backpack/ink-front.webp" },
    ],
    deliveryFee: 0, discount: 985, discountCode: "CARRY10",
    paymentMethod: "bank_transfer", paymentStatus: "paid", status: "confirmed",
  }),
  order({
    id: "o-1039",
    orderNumber: "LB-1039",
    createdAt: "2026-08-26T18:40:00.000Z",
    customer: { fullName: "Sana Malik", phone: "0333 4455667", email: "sana.demo@example.com", address: "12-C, Gulberg III", area: "Gulberg", city: "Lahore", province: "Punjab" },
    items: [
      { productId: "p-firstbell", productName: "First Bell School Set", variantLabel: "Sky", sku: "LB-SET-FB-SKY", quantity: 1, unitPrice: 8900, lineTotal: 8900, imageSrc: "/products/first-bell-school-set/sky-front.webp" },
    ],
    deliveryFee: 0, discount: 0,
    paymentMethod: "cod", paymentStatus: "cod_pending", status: "packing",
    internalNotes: "Confirmed on WhatsApp 26/08.",
  }),
  order({
    id: "o-1038",
    orderNumber: "LB-1038",
    createdAt: "2026-08-26T09:12:00.000Z",
    customer: { fullName: "Usman Raza", phone: "0345 1122334", address: "Street 14, G-11/3", city: "Islamabad", province: "Islamabad Capital Territory", postalCode: "44000" },
    items: [
      { productId: "p-folio", productName: "Folio Laptop Bag", variantLabel: "Stone", sku: "LB-FOL-11-STO", quantity: 1, unitPrice: 8200, lineTotal: 8200, imageSrc: "/products/folio-laptop-bag/stone-front.webp" },
      { productId: "p-level", productName: "Level Insulated Bottle", variantLabel: "Slate", sku: "LB-LVL-750-SLA", quantity: 1, unitPrice: 3300, lineTotal: 3300, imageSrc: "/products/level-insulated-bottle/slate-front.webp" },
    ],
    deliveryFee: 0, discount: 0,
    paymentMethod: "cod", paymentStatus: "cod_pending", status: "shipped",
  }),
  order({
    id: "o-1037",
    orderNumber: "LB-1037",
    createdAt: "2026-08-25T16:00:00.000Z",
    customer: { fullName: "Hina Sheikh", phone: "0301 7788990", address: "House 5, Model Town", city: "Faisalabad", province: "Punjab" },
    items: [
      { productId: "p-recess", productName: "Recess Lunch Bag", variantLabel: "Sky", sku: "LB-REC-05-SKY", quantity: 2, unitPrice: 2450, lineTotal: 4900, imageSrc: "/products/recess-lunch-bag/sky-front.webp" },
    ],
    deliveryFee: 250, discount: 0,
    paymentMethod: "cod", paymentStatus: "cod_pending", status: "delivered",
  }),
  order({
    id: "o-1036",
    orderNumber: "LB-1036",
    createdAt: "2026-08-25T10:30:00.000Z",
    customer: { fullName: "Kamran Iqbal", phone: "0312 3344556", address: "Plot 9, Saddar", city: "Peshawar", province: "Khyber Pakhtunkhwa" },
    items: [
      { productId: "p-transit", productName: "Transit Travel Backpack", variantLabel: "Ink", sku: "LB-TRN-38-INK", quantity: 1, unitPrice: 12900, lineTotal: 12900, imageSrc: "/products/transit-travel-backpack/ink-front.webp" },
    ],
    deliveryFee: 0, discount: 0,
    paymentMethod: "bank_transfer", paymentStatus: "paid", status: "delivered",
  }),
  order({
    id: "o-1035",
    orderNumber: "LB-1035",
    createdAt: "2026-08-24T13:45:00.000Z",
    customer: { fullName: "Zara Ahmed", phone: "0308 6677889", address: "Apartment 402, Clifton Block 2", area: "Clifton", city: "Karachi", province: "Sindh" },
    items: [
      { productId: "p-shift", productName: "Shift Sling", variantLabel: "Ink", sku: "LB-SHF-04-INK", quantity: 1, unitPrice: 4400, lineTotal: 4400, imageSrc: "/products/shift-sling/ink-front.webp" },
      { productId: "p-market", productName: "Market Tote", variantLabel: "Stone", sku: "LB-MKT-20-STO", quantity: 1, unitPrice: 3900, lineTotal: 3900, imageSrc: "/products/market-tote/stone-front.webp" },
    ],
    deliveryFee: 0, discount: 0,
    paymentMethod: "cod", paymentStatus: "cod_pending", status: "ready_to_ship",
  }),
  order({
    id: "o-1034",
    orderNumber: "LB-1034",
    createdAt: "2026-08-24T08:20:00.000Z",
    customer: { fullName: "Fahad Nawaz", phone: "0334 2233445", address: "House 77, Satellite Town", city: "Rawalpindi", province: "Punjab" },
    items: [
      { productId: "p-keep", productName: "Keep Insulated Lunch Box", variantLabel: "Slate", sku: "LB-KEP-12-SLA", quantity: 3, unitPrice: 3650, lineTotal: 10950, imageSrc: "/products/keep-insulated-lunch-box/slate-front.webp" },
    ],
    deliveryFee: 0, discount: 0,
    paymentMethod: "cod", paymentStatus: "cod_pending", status: "contacted",
    internalNotes: "Bulk order — asked about a school discount.",
  }),
  order({
    id: "o-1033",
    orderNumber: "LB-1033",
    createdAt: "2026-08-23T19:10:00.000Z",
    customer: { fullName: "Mehwish Anwar", phone: "0300 5566778", address: "Street 3, Cantt", city: "Multan", province: "Punjab" },
    items: [
      { productId: "p-sprout", productName: "Sprout Preschool Backpack", variantLabel: "Sage", sku: "LB-SPR-10-SAG", quantity: 1, unitPrice: 3200, lineTotal: 3200, imageSrc: "/products/sprout-preschool-backpack/sage-front.webp" },
      { productId: "p-lineup", productName: "Line-Up Pencil Case", variantLabel: "Coral", sku: "LB-LNU-01-COR", quantity: 2, unitPrice: 1150, lineTotal: 2300, imageSrc: "/products/line-up-pencil-case/coral-front.webp" },
    ],
    deliveryFee: 250, discount: 0,
    paymentMethod: "cod", paymentStatus: "cod_pending", status: "cancelled",
    internalNotes: "Customer changed their mind before dispatch.",
  }),
  order({
    id: "o-1032",
    orderNumber: "LB-1032",
    createdAt: "2026-08-23T12:00:00.000Z",
    customer: { fullName: "Imran Qureshi", phone: "0322 8899001", address: "House 14, Latifabad Unit 7", city: "Hyderabad", province: "Sindh" },
    items: [
      { productId: "p-haul", productName: "Haul Duffle 40", variantLabel: "Stone", sku: "LB-HAU-40-STO", quantity: 1, unitPrice: 9600, lineTotal: 9600, imageSrc: "/products/haul-duffle-40/stone-front.webp" },
    ],
    deliveryFee: 0, discount: 0,
    paymentMethod: "cod", paymentStatus: "cod_pending", status: "return_requested",
    customerNotes: "Wrong size, would like to exchange for the travel backpack.",
  }),
  order({
    id: "o-1031",
    orderNumber: "LB-1031",
    createdAt: "2026-08-22T15:35:00.000Z",
    customer: { fullName: "Nida Farooq", phone: "0311 4455998", address: "Flat 7, Bahria Town Phase 4", city: "Rawalpindi", province: "Punjab" },
    items: [
      { productId: "p-desktodoor", productName: "Desk to Door Set", variantLabel: "Ink", sku: "LB-SET-DD-INK", quantity: 1, unitPrice: 15900, lineTotal: 15900, imageSrc: "/products/desk-to-door-set/ink-front.webp" },
    ],
    deliveryFee: 0, discount: 1590, discountCode: "CARRY10",
    paymentMethod: "bank_transfer", paymentStatus: "paid", status: "delivered",
  }),
  order({
    id: "o-1030",
    orderNumber: "LB-1030",
    createdAt: "2026-08-21T10:15:00.000Z",
    customer: { fullName: "Adnan Baig", phone: "0302 1199887", address: "House 3, Jinnah Road", city: "Quetta", province: "Balochistan" },
    items: [
      { productId: "p-commuter", productName: "Commuter Everyday Backpack", variantLabel: "Slate", sku: "LB-CMT-18-SLA", quantity: 1, unitPrice: 7450, lineTotal: 7450, imageSrc: "/products/commuter-everyday-backpack/slate-front.webp" },
    ],
    deliveryFee: 250, discount: 0,
    paymentMethod: "cod", paymentStatus: "cod_pending", status: "returned",
  }),
  order({
    id: "o-1029",
    orderNumber: "LB-1029",
    createdAt: "2026-08-20T17:50:00.000Z",
    customer: { fullName: "Rabia Khan", phone: "0345 6677221", email: "rabia.demo@example.com", address: "House 44, Wapda Town", city: "Lahore", province: "Punjab" },
    items: [
      { productId: "p-playground", productName: "Playground Backpack", variantLabel: "Sky", sku: "LB-PLY-14-SKY", quantity: 2, unitPrice: 4200, lineTotal: 8400, imageSrc: "/products/playground-backpack/sky-front.webp" },
      { productId: "p-pip", productName: "Pip Kids Bottle", variantLabel: "Mango", sku: "LB-PIP-600-MAN", quantity: 2, unitPrice: 1950, lineTotal: 3900, imageSrc: "/products/pip-kids-bottle/mango-front.webp" },
    ],
    deliveryFee: 0, discount: 0,
    paymentMethod: "cod", paymentStatus: "cod_pending", status: "delivered",
  }),
  order({
    id: "o-1028",
    orderNumber: "LB-1028",
    createdAt: "2026-08-19T09:05:00.000Z",
    customer: { fullName: "Salman Yousuf", phone: "0313 5544332", address: "Plot 88, Sukkur City", city: "Sukkur", province: "Sindh" },
    items: [
      { productId: "p-brief", productName: "Brief Office Bag", variantLabel: "Espresso", sku: "LB-BRF-13-ESP", quantity: 1, unitPrice: 10500, lineTotal: 10500, imageSrc: "/products/brief-office-bag/espresso-front.webp" },
    ],
    deliveryFee: 0, discount: 0,
    paymentMethod: "cod", paymentStatus: "cod_pending", status: "delivered",
  }),
];

export const DEMO_CUSTOMERS: Customer[] = [
  { id: "c-1", fullName: "Ayesha Tariq", phone: "0300 1234567", email: "ayesha.demo@example.com", city: "Karachi", orderCount: 3, totalSpent: 21400, lastOrderAt: "2026-08-27T14:22:00.000Z" },
  { id: "c-2", fullName: "Bilal Hussain", phone: "0321 9876543", city: "Lahore", orderCount: 2, totalSpent: 17700, lastOrderAt: "2026-08-27T11:05:00.000Z" },
  { id: "c-3", fullName: "Sana Malik", phone: "0333 4455667", email: "sana.demo@example.com", city: "Lahore", orderCount: 1, totalSpent: 8900, lastOrderAt: "2026-08-26T18:40:00.000Z" },
  { id: "c-4", fullName: "Usman Raza", phone: "0345 1122334", city: "Islamabad", orderCount: 2, totalSpent: 19800, lastOrderAt: "2026-08-26T09:12:00.000Z" },
  { id: "c-5", fullName: "Hina Sheikh", phone: "0301 7788990", city: "Faisalabad", orderCount: 1, totalSpent: 5150, lastOrderAt: "2026-08-25T16:00:00.000Z" },
  { id: "c-6", fullName: "Kamran Iqbal", phone: "0312 3344556", city: "Peshawar", orderCount: 1, totalSpent: 12900, lastOrderAt: "2026-08-25T10:30:00.000Z" },
  { id: "c-7", fullName: "Zara Ahmed", phone: "0308 6677889", city: "Karachi", orderCount: 4, totalSpent: 28600, lastOrderAt: "2026-08-24T13:45:00.000Z" },
  { id: "c-8", fullName: "Fahad Nawaz", phone: "0334 2233445", city: "Rawalpindi", orderCount: 1, totalSpent: 10950, lastOrderAt: "2026-08-24T08:20:00.000Z" },
  { id: "c-9", fullName: "Nida Farooq", phone: "0311 4455998", city: "Rawalpindi", orderCount: 2, totalSpent: 26210, lastOrderAt: "2026-08-22T15:35:00.000Z" },
  { id: "c-10", fullName: "Rabia Khan", phone: "0345 6677221", email: "rabia.demo@example.com", city: "Lahore", orderCount: 3, totalSpent: 24300, lastOrderAt: "2026-08-20T17:50:00.000Z" },
];

export const DEMO_DISCOUNTS: Discount[] = [
  { id: "d-1", code: "CARRY10", type: "percent", value: 10, minSubtotal: 5000, active: true, usageCount: 34 },
  { id: "d-2", code: "FIRSTBELL", type: "fixed", value: 750, minSubtotal: 6000, active: true, usageCount: 12, expiresAt: "2026-09-30T00:00:00.000Z" },
  { id: "d-3", code: "FREEDROP", type: "free_delivery", value: 0, active: true, usageCount: 61 },
  { id: "d-4", code: "SUMMER25", type: "percent", value: 25, minSubtotal: 8000, active: false, usageCount: 108, expiresAt: "2026-07-31T00:00:00.000Z" },
];
