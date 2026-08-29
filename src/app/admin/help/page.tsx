import type { Metadata } from "next";
import Link from "next/link";
import {
  Boxes,
  Compass,
  ImageIcon,
  Info,
  LifeBuoy,
  Package,
  Printer,
  Search,
  ShoppingCart,
  Sparkles,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { AdminCard, AdminPage, EmptyState } from "@/components/admin/shell";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { formatPKR } from "@/lib/format";
import { COMMERCE, CONTACT, SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Help",
  description: "Step-by-step guides for running the shop.",
};

/**
 * OWNER HELP CENTRE.
 *
 * The owner arrives here stuck, usually mid-task and often on a phone. So:
 * every guide is numbered steps in short sentences, the search runs on the
 * server through the address bar (no waiting for anything to load), and the
 * warnings that cost real money — cost price staying private, archive over
 * delete, zero stock still showing — are repeated inside the guide where the
 * mistake actually happens rather than collected somewhere nobody reads.
 */

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */

type GroupId =
  | "start"
  | "products"
  | "photos"
  | "stock"
  | "orders"
  | "money"
  | "finishing";

interface Note {
  tone: "warn" | "info";
  title: string;
  body: string;
}

interface Guide {
  id: string;
  group: GroupId;
  title: string;
  summary: string;
  steps: string[];
  note?: Note;
  /** Words the owner might type that do not appear in the steps themselves. */
  keywords: string[];
}

const GROUPS: {
  id: GroupId;
  label: string;
  blurb: string;
  icon: React.ElementType;
}[] = [
  {
    id: "start",
    label: "Getting started",
    blurb: "Opening the admin and finding your way around it.",
    icon: Compass,
  },
  {
    id: "products",
    label: "Products",
    blurb: "Adding things to sell, and changing them later.",
    icon: Package,
  },
  {
    id: "photos",
    label: "Photos",
    blurb: "The pictures customers judge you on.",
    icon: ImageIcon,
  },
  {
    id: "stock",
    label: "Stock",
    blurb: "How many you have, and keeping that honest.",
    icon: Boxes,
  },
  {
    id: "orders",
    label: "Orders",
    blurb: "From a new order to a parcel at the door.",
    icon: ShoppingCart,
  },
  {
    id: "money",
    label: "Money",
    blurb: "Prices, what you paid, and discount codes.",
    icon: Wallet,
  },
  {
    id: "finishing",
    label: "Finishing up",
    blurb: "Checking your work, putting it live, closing the shop.",
    icon: Sparkles,
  },
];

const GUIDES: Guide[] = [
  /* ---------------- Getting started ---------------- */
  {
    id: "find-your-way",
    group: "start",
    title: "Finding your way around",
    summary: "What each item in the left-hand menu is for.",
    keywords: ["menu", "navigation", "dashboard", "sidebar", "phone", "lost"],
    steps: [
      "The dark menu down the left side is how you move between screens. On a phone, tap the menu button at the top left to open it.",
      "“Every day” holds the four screens you will use most: Dashboard, Orders, Products and Stock.",
      "“Set up” holds the things you change now and then: Categories, Collections, Discounts and Photos.",
      "“Other” holds Customers, Settings and this Help screen.",
      "Dashboard is the first thing you see when you log in: today's orders, what you have sold, and anything running low.",
      "At the bottom of the menu, “View your shop” opens your real shop in a new tab, so you can see exactly what a customer sees.",
      "Below that is “Log out”. Use it when you finish.",
    ],
    note: {
      tone: "info",
      title: "The orange strip at the top",
      body: "It says you are in practice mode. While it is there, nothing you type is saved for good and no customer ever sees it. Practice as much as you like.",
    },
  },
  {
    id: "log-in",
    group: "start",
    title: "How to log in",
    summary: "Getting into the admin from any phone or computer.",
    keywords: ["login", "password", "phrase", "sign in", "locked out", "access"],
    steps: [
      "Open your shop's web address in the browser, then add /admin at the end of it.",
      "A small box appears asking for your access phrase.",
      "Type the phrase into the box. While the shop is in practice mode, the phrase is printed on that same screen, in the yellow box under the form.",
      "Tap “Log in”.",
      "You land on the Dashboard. That means you are in.",
      "If it says the phrase does not match, look for a capital letter you did not mean, or a space at the end, then try again.",
      "You stay logged in until you log out or close the browser.",
    ],
    note: {
      tone: "warn",
      title: "Do not share the phrase",
      body: "Anyone with it can change your prices and read your customers' phone numbers. A proper email and password login replaces it when the shop goes live.",
    },
  },

  /* ---------------- Products ---------------- */
  {
    id: "add-product",
    group: "products",
    title: "How to add a product",
    summary: "From an empty screen to a saved draft.",
    keywords: ["new product", "create", "add item", "list a bag", "wizard"],
    steps: [
      "Tap “Products” in the left menu.",
      "Tap the black “Add product” button at the top of the list.",
      "Type the name exactly as you want customers to read it, for example “Orbit Kids Backpack”.",
      "Choose what kind of thing it is — backpack, lunch box, bottle, wallet and so on. This decides which questions you are asked next.",
      "Choose a category, for example School Backpacks. A product with no category is hard for customers to find.",
      "Fill in the measurements you know: size in centimetres, weight in grams, litres. Leave anything you are unsure of empty — an empty box is better than a guess.",
      "Add the photos, the colours, the features and the price. Each of those has its own guide below.",
      "Tap “Save”. The product is saved as a draft, which means only you can see it.",
      "When you are happy with it, publish it. See “How to publish”.",
    ],
    note: {
      tone: "info",
      title: "You can stop halfway",
      body: "Save whenever you like and come back later. Nothing goes on the shop until you publish it, so a half-finished product harms nothing.",
    },
  },
  {
    id: "add-colours",
    group: "products",
    title: "How to add colours",
    summary: "One product, several colourways, separate stock for each.",
    keywords: ["colour", "color", "variant", "shade", "swatch", "options"],
    steps: [
      "Open the product and find the “Colours” section.",
      "Tap “Add colour”.",
      "Give it a name a customer would actually use: Slate, Mango, Sage. Not a supplier code.",
      "Tap the colour square and pick the shade closest to the real thing. This becomes the small dot customers tap on the shop.",
      "Give each colour its own stock number. You can be sold out of black and full of mango on the same product.",
      "If a colour has its own photos, point it at the right one, so tapping the dot shows the matching pictures.",
      "If one colour costs more to buy in, type that price on its row. Otherwise leave it empty and it uses the main price.",
      "Tap “Save”.",
    ],
    note: {
      tone: "warn",
      title: "Do not add a colour you cannot supply",
      body: "If you have run out of one, set its stock to 0 instead of removing it. The customer then sees it exists and comes back, and you keep the sales history.",
    },
  },
  {
    id: "add-features",
    group: "products",
    title: "How to add features",
    summary: "The short list of what makes the piece worth buying.",
    keywords: ["features", "highlights", "bullet points", "details", "specs"],
    steps: [
      "Open the product and go to “Features”.",
      "Tap “Add feature”.",
      "Give it a short title — three or four words, like “Padded laptop sleeve”.",
      "Underneath, write one sentence about what it does for the person carrying it: “It holds a 15-inch laptop clear of the base.”",
      "Three to five features is plenty. Add ten and nobody reads any of them.",
      "Write only what is true of the item in your hand. If it resists a splash, say water-resistant. Do not say waterproof.",
      "Tap “Save”. Features show as a short list on the product page.",
    ],
    note: {
      tone: "warn",
      title: "Every feature is a promise",
      body: "Waterproof, leakproof, BPA-free, food-grade. If you cannot prove one, do not print it. It comes back to you as a return and a bad review.",
    },
  },
  {
    id: "descriptions",
    group: "products",
    title: "How product descriptions work",
    summary: "The “Write it for me” button, and what it will not do.",
    keywords: ["description", "write", "copy", "text", "generate", "wording"],
    steps: [
      "Open the product and scroll to “Description”.",
      "Tap “Write it for me”.",
      "It builds a description out of what you have already typed: the name, the measurements, the material and the features.",
      "It never invents anything. If you did not enter a weight, the description does not mention weight.",
      "Under the button it lists what is missing, so you can see which empty boxes would make the description fuller.",
      "Read what comes out and change any sentence that does not sound like you. It is a starting point, not the last word.",
      "You can ignore the button completely and write it yourself. Plain paragraphs, the way you would write a message.",
      "The “short description” is the single line under the product name. Keep it to about ten words.",
      "Tap “Save”.",
    ],
    note: {
      tone: "info",
      title: "Why it sounds careful",
      body: "It is built to restate your facts and nothing more, so you never have to fact-check it afterwards. Anything it says, you typed.",
    },
  },
  {
    id: "edit-product",
    group: "products",
    title: "How to edit a product",
    summary: "Changing something you have already saved.",
    keywords: ["edit", "change", "update", "fix", "correct", "rename"],
    steps: [
      "Tap “Products” in the left menu.",
      "Find the product. Type part of its name in the search box at the top of the list.",
      "Tap the product name to open it.",
      "Change whatever you need. Everything on the screen saves together.",
      "Tap “Save”. If the product is published, the change is on the shop straight away.",
      "Changed your mind before saving? Leave the screen without saving and nothing is altered.",
      "Orders already placed keep the price the customer paid. Editing a price never changes an old order.",
    ],
  },
  {
    id: "remove-product",
    group: "products",
    title: "How to remove a product",
    summary: "Taking something off the shop without losing your records.",
    keywords: ["delete", "remove", "archive", "hide", "discontinued", "sold out"],
    steps: [
      "Open the product you want to take down.",
      "Tap “Archive” at the bottom of the screen. Archiving removes it from the shop and keeps it in your records.",
      "It disappears from the shop immediately. Customers browsing right now stop seeing it.",
      "Archived products still appear in your past orders and your sales figures, and sit under the “Archived” tab in the Products list.",
      "To bring it back later, open it from that tab and publish it again. Everything you typed is still there.",
      "Only use “Delete” for something that should never have existed — a product typed in twice, or a test entry.",
      "Delete asks you to confirm, and offers Archive first. Once it is deleted it is gone for good.",
    ],
    note: {
      tone: "warn",
      title: "Archive instead of delete",
      body: "Never delete a product you have sold, even once. Your order history needs it to make sense. Archive is the right answer nine times out of ten.",
    },
  },

  /* ---------------- Photos ---------------- */
  {
    id: "add-photos",
    group: "photos",
    title: "How to add photos",
    summary: "Getting pictures onto a product, and which ones to take.",
    keywords: ["photo", "picture", "image", "upload", "camera", "gallery"],
    steps: [
      "Open the product and go to the “Photos” section.",
      "Tap “Add photos”, then pick the pictures from your phone or computer. You can choose several at once.",
      "Use JPG, PNG or WEBP pictures, each under 8 MB. Anything else is refused with a message telling you why.",
      "Take four: the front, one from an angle, one of the inside, and one close-up of the zip or the stitching. Four good photos sell better than ten similar ones.",
      "Shoot against a plain wall in daylight, near a window. No flash, no busy background.",
      "Drag a photo to move it. The order here is the order customers scroll through on the shop.",
      "Write a short line for each photo saying what is in it, for example “Front view, mango”. People who cannot see the picture have that line read out to them.",
      "Tap “Save”.",
    ],
    note: {
      tone: "warn",
      title: "Photos do not survive a refresh yet",
      body: "Picture storage is not connected. A photo you add now lives only in this browser tab and disappears when you reload the page. The Photos screen says so as well. Keep your originals on your phone.",
    },
  },
  {
    id: "main-photo",
    group: "photos",
    title: "How to choose the main photo",
    summary: "The one picture that does most of the selling.",
    keywords: ["main photo", "cover", "first image", "thumbnail", "share"],
    steps: [
      "Open the product and go to “Photos”.",
      "The main photo is whichever one is first in the row.",
      "That photo is what shows in the shop's product list, in search results, and in the little preview when someone shares the link on WhatsApp.",
      "To change it, drag the photo you want into first place, or tap “Make main photo” on the picture itself.",
      "Choose a clean front view of the whole product on a plain background. Not a close-up, not a person wearing it.",
      "If the product comes in several colours, use the colour you hold most of.",
      "Tap “Save”, then look at the Products list. The small picture beside the name should now be the one you picked.",
    ],
  },

  /* ---------------- Stock ---------------- */
  {
    id: "add-stock",
    group: "stock",
    title: "How to add stock",
    summary: "Telling the shop how many you actually have.",
    keywords: ["stock", "quantity", "inventory", "how many", "count", "pieces"],
    steps: [
      "Open the product and find the “Colours and stock” section.",
      "Each colour has its own stock box, because they sell at different speeds.",
      "Type how many pieces are on your shelf right now. Count them if you are not certain.",
      "If the product only comes one way, there is still one row waiting for the number. Fill it in.",
      "The total underneath adds up every colour. Check that it matches your count.",
      `Set “Tell me when stock falls to” so you are warned before you run out. ${COMMERCE.lowStockThreshold} is a sensible starting point.`,
      "Tap “Save”. The shop stops accepting orders for a colour the moment its number reaches zero.",
    ],
    note: {
      tone: "warn",
      title: "Zero stock does not hide the product",
      body: "A product with no stock stays on the shop, clearly marked “Out of stock”, and cannot be bought. That is deliberate: customers still find it and come back, and it returns to sale the second you type a number. To take it off the shop completely, archive it instead.",
    },
  },
  {
    id: "update-stock",
    group: "stock",
    title: "How to update stock",
    summary: "The one screen that shows every number at once.",
    keywords: ["restock", "delivery", "supplier", "low stock", "adjust", "recount"],
    steps: [
      "Tap “Stock” in the left menu. Every colour of every product is listed on one screen.",
      "Anything running low sits at the top in amber. Anything at zero is marked in red.",
      "Type the new number straight into the box beside the colour.",
      "Do this every time a delivery arrives from your supplier.",
      "Once a week, count your best sellers by hand and correct the numbers here. Shop counts always drift.",
      "To change one product only, open it from “Products” and edit its colours there. It is the same number either way.",
      "If a customer cancels after you already packed the parcel, put those pieces back by typing the higher number here.",
    ],
    note: {
      tone: "info",
      title: "Count before you type",
      body: "A wrong number here means selling something you do not have, then phoning a customer to apologise. Thirty seconds of counting saves that call.",
    },
  },

  /* ---------------- Orders ---------------- */
  {
    id: "process-order",
    group: "orders",
    title: "How to process an order",
    summary: "What to do from the moment an order arrives.",
    keywords: ["order", "new order", "pack", "courier", "ship", "customer", "call"],
    steps: [
      "Tap “Orders” in the left menu. New orders sit at the top, marked “New”.",
      "Tap the order number, for example LB-1042, to open it.",
      "Read the top of the screen: what was ordered, which colours, how many, and the total.",
      "Check those pieces are genuinely on your shelf before you promise anything.",
      "Call or message the customer on the number shown. Confirm the address and that they still want it. Set the order to “Contacted”.",
      "When they say yes, set it to “Confirmed”.",
      "If they chose Cash on Delivery, the rider collects the money at the door. If they chose Bank Transfer, wait until you have seen the receipt before you send anything.",
      "Pack the parcel and set the order to “Packing”, then “Ready to ship”.",
      "Hand it to the courier, write the tracking number in the notes, and set it to “Shipped”.",
      "When the courier confirms delivery, set it to “Delivered”. The order is finished.",
      "Anything worth remembering — a gate code, a fussy customer, a promised discount — goes in the notes box. Only you can read those.",
    ],
    note: {
      tone: "warn",
      title: "Always phone before shipping Cash on Delivery",
      body: "A two-minute call is cheaper than a parcel that travels across the country and comes back refused. Confirm the address out loud, digit by digit.",
    },
  },
  {
    id: "order-status",
    group: "orders",
    title: "How to change order status",
    summary: "What each label means and when to move it on.",
    keywords: ["status", "cancelled", "returned", "delivered", "shipped", "refund"],
    steps: [
      "Open the order from the Orders list.",
      "The status is the coloured label at the top of the order.",
      "Tap it and choose the new one.",
      "The normal path is New, then Confirmed, Packing, Ready to ship, Shipped, Delivered.",
      "You may skip ahead if the order really moved that fast. You do not have to tap through every step.",
      "“Cancelled” is for an order that will not go out at all. Write the reason in the notes, so next month's figures still make sense to you.",
      `“Return requested” is for a customer who wants to send it back. “Returned” is for once it is back in your hands. The return window is ${COMMERCE.returnWindowDays} days from delivery.`,
      "After a return, put the pieces back into stock yourself on the Stock screen.",
    ],
    note: {
      tone: "warn",
      title: "The customer is not told automatically",
      body: "Changing the status updates your own records only. Automatic messages to customers are not connected yet, so message them yourself when the parcel ships.",
    },
  },

  /* ---------------- Money ---------------- */
  {
    id: "enter-price",
    group: "money",
    title: "How to enter a price",
    summary: "Typing the selling price so it shows correctly.",
    keywords: ["price", "rupees", "sale", "was price", "discount price", "rs"],
    steps: [
      "Open the product and find the “Price” box.",
      "Type whole rupees only. Type 4500. Not 4,500 and not 4500.00.",
      `Do not type “Rs.” — the shop adds it for you. A price of 4500 shows to customers as ${formatPKR(4500)}.`,
      "Leave “Was price” empty unless the item is genuinely reduced.",
      "To show a sale, put the old, higher price in “Was price”. The shop crosses it out and works out the percentage saved by itself.",
      "Never invent a higher “was” price. Customers compare across shops, and it costs you the sale and the trust.",
      "Tap “Save”. On a published product the new price is live at once.",
    ],
    note: {
      tone: "info",
      title: "Delivery is set once, not per product",
      body: `Orders over ${formatPKR(COMMERCE.freeDeliveryThreshold)} ship free. Below that, a flat ${formatPKR(COMMERCE.standardDeliveryFee)} is added at checkout. Change those two numbers in Settings — never build delivery into a product price.`,
    },
  },
  {
    id: "cost-price",
    group: "money",
    title: "What cost price means",
    summary: "The private number that shows you your profit.",
    keywords: ["cost", "profit", "margin", "wholesale", "purchase price", "private"],
    steps: [
      "Cost price is what you paid for the item — to the factory, the wholesaler or the importer.",
      "It sits next to the selling price on the product screen.",
      "Type whole rupees, the same way as the selling price.",
      "Once both numbers are filled in, the screen shows your profit per piece and your profit as a percentage.",
      "Use that figure to decide what to reorder and what to stop stocking.",
      "If you have bought the same item at several prices, enter the most recent price you paid.",
      "Leaving it empty is fine. You simply lose the profit figure. Nothing else changes.",
    ],
    note: {
      tone: "warn",
      title: "Cost price is private",
      body: "It is never shown on the shop, never on a receipt, never in an order confirmation, and never in a link a customer can open. It appears only on your own admin screens. Nobody outside this admin can see what you paid.",
    },
  },
  {
    id: "create-discount",
    group: "money",
    title: "How to create a discount",
    summary: "A code customers type at checkout.",
    keywords: ["discount", "code", "coupon", "voucher", "promo", "sale", "off"],
    steps: [
      "Tap “Discounts” in the left menu.",
      "Tap “Add discount”.",
      "Type a code in capitals, short and easy to say over the phone. SCHOOL10 and EID500 are good. XZ7-QQ2 is not.",
      `Choose the kind: a percentage off the order, or a fixed amount off, such as ${formatPKR(500)}.`,
      "Enter the amount. For a percentage, type just the number — 10 means 10 percent.",
      `Set a smallest order total if you need one, so a ${formatPKR(500)} code cannot be used on a ${formatPKR(600)} order.`,
      "Set the start and end dates. A code with no end date runs forever, which is almost never what you want.",
      "Limit how many times it can be used if it is meant for one customer or one day only.",
      "Tap “Save”, then share the code on WhatsApp or Facebook. Customers type it in the discount box at checkout.",
      "To stop a code early, open it and turn it off. Orders already placed with it are unaffected.",
    ],
    note: {
      tone: "warn",
      title: "Check the discount against your cost price first",
      body: "A 20 percent code on a thin margin can sell a hundred bags and earn you nothing. Work out the profit on one discounted piece before you post the code anywhere.",
    },
  },

  /* ---------------- Finishing up ---------------- */
  {
    id: "preview",
    group: "finishing",
    title: "How to preview",
    summary: "Seeing the page exactly as a customer will.",
    keywords: ["preview", "check", "view", "test", "how it looks", "mobile"],
    steps: [
      "Save your work first. Preview shows what is saved, not what is on the screen in front of you.",
      "On the product screen, tap “Preview”.",
      "The product page opens in a new tab, exactly as a customer sees it — even while the product is still a draft.",
      "Check three things: the main photo, the price, and whether the description reads properly.",
      "Make the browser window narrow, or open the same page on your phone. Most of your customers are on a phone.",
      "Close the preview tab and go back to the admin tab to fix anything you did not like.",
      "A draft preview is for you only. A customer following that link sees nothing until you publish.",
    ],
  },
  {
    id: "publish",
    group: "finishing",
    title: "How to publish",
    summary: "Putting a product on the shop for real.",
    keywords: ["publish", "live", "go live", "draft", "visible", "release"],
    steps: [
      "Check the product has all five: a name, a price, at least one photo, a category, and stock on at least one colour.",
      "Preview it one last time.",
      "Tap “Publish” at the top of the product screen.",
      "The label beside the name changes from “Draft” to “Published”.",
      "The product is now on your shop. Open “View your shop” at the bottom of the menu and find it, to be certain.",
      "Share the link on WhatsApp or Facebook. That link is what customers open.",
      "To take it back down, tap “Move back to draft”. It leaves the shop at once and nothing you typed is lost.",
    ],
    note: {
      tone: "info",
      title: "The three words to remember",
      body: "Draft means only you can see it. Published means anyone can buy it. Archived means it is off the shop but kept in your records.",
    },
  },
  {
    id: "feature-products",
    group: "finishing",
    title: "How to feature products",
    summary: "Choosing what greets people on the front page.",
    keywords: ["featured", "front page", "homepage", "highlight", "collection", "promote"],
    steps: [
      "Featuring a product puts it on the front page and near the top of its category.",
      "Open the product and turn on “Feature this product”.",
      "Or tap “Collections” in the menu and add the product to a collection such as Back to School.",
      "Feature between four and eight products. If everything is featured, nothing is.",
      "Feature what you hold plenty of. Sending everyone to something you are about to run out of wastes the attention.",
      "Change them with the season — school bags in August, travel bags before the holidays.",
      "Tap “Save”, then open “View your shop” and look at the front page to check.",
      "To stop featuring something, turn the same switch off. The product stays on the shop as normal.",
    ],
  },
  {
    id: "log-out",
    group: "finishing",
    title: "How to log out",
    summary: "Closing the admin properly when you finish.",
    keywords: ["log out", "sign out", "exit", "close", "leave", "shared computer"],
    steps: [
      "Look at the bottom of the left-hand menu. On a phone, tap the menu button at the top left first.",
      "Tap “Log out”.",
      "You are taken back to the login screen and the admin closes.",
      "Do this every single time on a shared or borrowed computer.",
      "Closing the whole browser logs you out too.",
      "To come back in, open /admin again and type the access phrase.",
    ],
    note: {
      tone: "warn",
      title: "A logged-in screen is an open till",
      body: "Anyone who sits down at your computer can change prices, read customer phone numbers and cancel orders. Log out before you walk away.",
    },
  },
];

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const isGroupId = (v: string): v is GroupId => GROUPS.some((g) => g.id === v);

function matches(guide: Guide, needle: string): boolean {
  if (!needle) return true;
  return (
    guide.title.toLowerCase().includes(needle) ||
    guide.summary.toLowerCase().includes(needle) ||
    guide.keywords.some((k) => k.includes(needle)) ||
    guide.steps.some((s) => s.toLowerCase().includes(needle)) ||
    (guide.note
      ? `${guide.note.title} ${guide.note.body}`.toLowerCase().includes(needle)
      : false)
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default async function AdminHelpPage({ searchParams }: PageProps<"/admin/help">) {
  const params = await searchParams;
  const query = first(params.q).trim();
  const rawGroup = first(params.group);
  const group: GroupId | "all" = isGroupId(rawGroup) ? rawGroup : "all";

  const needle = query.toLowerCase();
  const found = GUIDES.filter(
    (g) => (group === "all" || g.group === group) && matches(g, needle)
  );

  const filtering = query !== "" || group !== "all";

  // A search is only useful if it shows the answer, not a row to tap. When the
  // owner has typed something, every guide that matched opens straight away.
  const openByDefault = query ? found.map((g) => g.id) : [];

  const href = (next: { q?: string; group?: GroupId | "all" }) => {
    const q = next.q ?? query;
    const gr = next.group ?? group;
    const parts: string[] = [];
    if (q) parts.push(`q=${encodeURIComponent(q)}`);
    if (gr !== "all") parts.push(`group=${gr}`);
    return parts.length ? `/admin/help?${parts.join("&")}` : "/admin/help";
  };

  return (
    <AdminPage
      title="Help"
      description="Every job in your shop, written out step by step. Find the one you need, follow the numbers, come back whenever you get stuck."
    >
      <div className="space-y-6">
        <Reassurance />

        {/* ---------------- search + filter ---------------- */}
        <AdminCard>
          <form
            action="/admin/help"
            method="get"
            role="search"
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="min-w-0 flex-1">
              <label htmlFor="help-search" className="text-[0.8125rem] font-medium">
                Search the guides
              </label>
              <div className="relative mt-2">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  id="help-search"
                  name="q"
                  type="search"
                  defaultValue={query}
                  placeholder="Try photo, price, stock, refund"
                  className="h-12 w-full min-w-0 rounded-md border border-input bg-white pr-3 pl-9 text-[1rem] outline-none focus-visible:border-ring"
                />
              </div>
            </div>
            {group !== "all" && <input type="hidden" name="group" value={group} />}
            <button
              type="submit"
              className="btn-tactile h-12 shrink-0 rounded-md bg-ink px-6 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
            >
              Search
            </button>
          </form>

          <div className="mt-5 flex flex-wrap gap-2">
            <Chip href={href({ group: "all" })} active={group === "all"}>
              All guides
            </Chip>
            {GROUPS.map((g) => (
              <Chip key={g.id} href={href({ group: g.id })} active={group === g.id}>
                {g.label}
              </Chip>
            ))}
          </div>

          <p className="mt-4 text-[0.8125rem] text-muted-foreground">
            {filtering ? (
              <>
                Showing <span data-numeric>{found.length}</span> of{" "}
                <span data-numeric>{GUIDES.length}</span> guides.{" "}
                <Link href="/admin/help" className="underline underline-offset-4">
                  Show everything
                </Link>
              </>
            ) : (
              <>
                <span data-numeric>{GUIDES.length}</span> guides, grouped by the part of
                the shop they belong to.
              </>
            )}
          </p>
        </AdminCard>

        {/* ---------------- the guides ---------------- */}
        {found.length === 0 ? (
          <EmptyState
            icon={Search}
            title="Nothing matched that word"
            body="Try a simpler one — photo, price, stock, order, colour, discount. If the answer is not here at all, the Still stuck card below tells you who to ask."
            action={
              <Link
                href="/admin/help"
                className="btn-tactile flex h-11 items-center rounded-md bg-ink px-5 text-[0.75rem] font-semibold tracking-[0.14em] text-[#f2efe9] uppercase"
              >
                Show every guide
              </Link>
            }
          />
        ) : (
          GROUPS.map((section) => {
            const items = found.filter((g) => g.group === section.id);
            if (items.length === 0) return null;

            return (
              <AdminCard
                key={section.id}
                title={section.label}
                description={section.blurb}
                actions={
                  <section.icon
                    className="size-5 text-muted-foreground"
                    aria-hidden="true"
                  />
                }
              >
                {/* Remounts when the search changes, so matched guides open. */}
                <Accordion
                  key={`${query}|${group}`}
                  type="multiple"
                  defaultValue={openByDefault}
                >
                  {items.map((guide) => (
                    <AccordionItem key={guide.id} value={guide.id}>
                      <AccordionTrigger className="min-h-[3.25rem] gap-4 py-4 text-[0.9375rem] hover:no-underline">
                        <span className="block pr-1">
                          <span className="block font-semibold">{guide.title}</span>
                          <span className="mt-1 block text-[0.8125rem] font-normal text-muted-foreground">
                            {guide.summary}
                          </span>
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="pb-6">
                        <Steps steps={guide.steps} />
                        {guide.note && <Callout note={guide.note} />}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </AdminCard>
            );
          })
        )}

        <StillStuck />
      </div>
    </AdminPage>
  );
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

/**
 * The first thing on the screen, because the owner usually arrives here
 * worried they have broken something.
 */
function Reassurance() {
  const points = [
    {
      title: "Nothing saves until you tap Save",
      body: "You can open any screen, look at everything and change your mind. Leaving without saving changes nothing.",
    },
    {
      title: "Draft means nobody can see it",
      body: "A new product is a draft until you publish it. Take as long as you like getting it right.",
    },
    {
      title: "Archive keeps it, Delete does not",
      body: "Archiving takes something off the shop and keeps your records whole. Deleting is forever, so it always asks first.",
    },
  ];

  return (
    <AdminCard>
      <div className="flex items-start gap-3">
        <LifeBuoy className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div>
          <h2 className="text-[1.0625rem] font-semibold">
            You cannot break your shop from here
          </h2>
          <p className="mt-2 max-w-[62ch] text-[0.9375rem] leading-[1.6] text-muted-foreground">
            Every guide below is a short list of steps. Read the one you need, do it on
            your own screen, and come back if you lose your place. While the orange strip
            at the top of the page says you are in practice mode, nothing you do is saved
            for good and no customer sees any of it — so try things.
          </p>
        </div>
      </div>

      <ul className="mt-6 grid gap-3 md:grid-cols-3">
        {points.map((p) => (
          <li key={p.title} className="rounded-md bg-paper p-4">
            <p className="text-[0.875rem] font-semibold">{p.title}</p>
            <p className="mt-1.5 text-[0.8125rem] leading-[1.55] text-muted-foreground">
              {p.body}
            </p>
          </li>
        ))}
      </ul>
    </AdminCard>
  );
}

function Chip({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={
        active
          ? "flex h-11 items-center rounded-md bg-ink px-4 text-[0.875rem] text-[#f2efe9]"
          : "flex h-11 items-center rounded-md border border-border bg-white px-4 text-[0.875rem] text-foreground/80 transition-colors hover:bg-paper-sunk hover:text-foreground"
      }
    >
      {children}
    </Link>
  );
}

function Steps({ steps }: { steps: string[] }) {
  return (
    <ol className="space-y-3">
      {steps.map((step, i) => (
        <li key={step} className="flex gap-3">
          {/* The list already tells a screen reader this is step n. */}
          <span
            data-numeric
            aria-hidden="true"
            className="mt-px grid size-6 shrink-0 place-items-center rounded-full bg-paper-sunk text-[0.75rem] font-semibold"
          >
            {i + 1}
          </span>
          <span className="text-[0.9375rem] leading-[1.6]">{step}</span>
        </li>
      ))}
    </ol>
  );
}

/** The warnings that cost real money, kept beside the step that causes them. */
function Callout({ note }: { note: Note }) {
  const warn = note.tone === "warn";
  const Icon = warn ? TriangleAlert : Info;

  return (
    <div
      className={
        warn
          ? "mt-5 rounded-md border border-dashed border-mango-deep/40 bg-mango/10 p-4"
          : "mt-5 rounded-md border border-border bg-paper p-4"
      }
    >
      <div className="flex items-start gap-3">
        <Icon
          className={
            warn
              ? "mt-0.5 size-4 shrink-0 text-mango-deep"
              : "mt-0.5 size-4 shrink-0 text-muted-foreground"
          }
          aria-hidden="true"
        />
        <div>
          <p className="text-[0.875rem] font-semibold">{note.title}</p>
          <p className="mt-1.5 text-[0.875rem] leading-[1.6] text-muted-foreground">
            {note.body}
          </p>
        </div>
      </div>
    </div>
  );
}

function StillStuck() {
  // Empty means no help number has been entered in Settings yet. Saying so is
  // better than printing a number that rings nowhere.
  const hasWhatsapp = CONTACT.whatsapp.phone.length > 0;

  return (
    <AdminCard title="Still stuck?" description="Two more places to look.">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-md border border-border p-5">
          <Printer className="size-5 text-muted-foreground" aria-hidden="true" />
          <h3 className="mt-3 text-[0.9375rem] font-semibold">
            The printed Owner Guide
          </h3>
          <p className="mt-2 text-[0.875rem] leading-[1.6] text-muted-foreground">
            Everything on this screen also exists as a document called OWNER_GUIDE,
            written to be printed on paper and kept beside your computer. It is the same
            guides in the same order, so you can follow them without a second screen open.
          </p>
          <p className="mt-3 text-[0.875rem] leading-[1.6] text-muted-foreground">
            There is no download button here yet. Ask whoever set up your shop for the
            OWNER_GUIDE file, print it once, and keep it in the shop folder.
          </p>
        </div>

        <div className="rounded-md border border-border p-5">
          <LifeBuoy className="size-5 text-muted-foreground" aria-hidden="true" />
          <h3 className="mt-3 text-[0.9375rem] font-semibold">Ask a person</h3>
          <p className="mt-2 text-[0.875rem] leading-[1.6] text-muted-foreground">
            If a guide does not match what you see on your screen, do not guess. Write
            down what you were doing and what happened, then ask.
          </p>
          <dl className="mt-4 space-y-2 text-[0.875rem]">
            <div className="flex flex-wrap gap-x-2">
              <dt className="font-medium">Email</dt>
              <dd className="text-muted-foreground">
                <a
                  href={`mailto:${CONTACT.email}`}
                  className="underline underline-offset-4"
                >
                  {CONTACT.email}
                </a>
              </dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="font-medium">Hours</dt>
              <dd className="text-muted-foreground">{CONTACT.supportHours}</dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="font-medium">WhatsApp</dt>
              <dd className="text-muted-foreground">
                {hasWhatsapp
                  ? CONTACT.whatsapp.displayPhone
                  : "No help number has been added yet. Add one in Settings and it will appear here."}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <p className="mt-5 text-[0.8125rem] text-muted-foreground">
        {SITE.name} — these guides are updated whenever a screen changes, so what you read
        here always matches what you see.
      </p>
    </AdminCard>
  );
}
