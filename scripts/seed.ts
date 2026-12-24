import "dotenv/config";
import { createDb } from "../src/db/client";
import { products } from "../src/db/schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");

const catalog = [
  { slug: "mechanical-keyboard", name: "Mechanical Keyboard", description: "Tenkeyless layout with tactile switches.", priceCents: 8900, stock: 12 },
  { slug: "wireless-mouse", name: "Wireless Mouse", description: "Lightweight, with a rechargeable battery.", priceCents: 3450, stock: 30 },
  { slug: "usb-c-hub", name: "USB-C Hub", description: "HDMI, two USB-A ports and a card reader.", priceCents: 4200, stock: 8 },
  { slug: "laptop-stand", name: "Laptop Stand", description: "Aluminium stand with adjustable height.", priceCents: 2999, stock: 15 },
  { slug: "desk-lamp", name: "Desk Lamp", description: "Dimmable LED lamp. Limited stock.", priceCents: 3999, stock: 2 },
  { slug: "webcam", name: "HD Webcam", description: "1080p camera with a privacy cover.", priceCents: 5900, stock: 0 },
];

const { db, pool } = createDb(url);
// Safe to run again: existing products are left as they are.
await db.insert(products).values(catalog).onConflictDoNothing({ target: products.slug });
await pool.end();
console.log(`Seeded ${catalog.length} products.`);
