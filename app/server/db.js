import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { PRODUCTS, RETAILERS } from './seed.js';

export function openDb(path = process.env.DB_PATH || './data/pickup.db') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS inventory_daily (product_id INTEGER NOT NULL, day TEXT NOT NULL, min_available INTEGER NOT NULL, available INTEGER NOT NULL, observed_at TEXT NOT NULL, PRIMARY KEY(product_id,day));
    CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, category TEXT, aliases TEXT, pack REAL, price REAL, stock INTEGER);
    CREATE TABLE IF NOT EXISTS retailers (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, town TEXT);
    CREATE TABLE IF NOT EXISTS stock_log_imports (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_phone TEXT NOT NULL, profile_revision TEXT NOT NULL, digest TEXT NOT NULL UNIQUE, filename TEXT NOT NULL, mime TEXT NOT NULL, image BLOB NOT NULL, status TEXT NOT NULL, extracted TEXT, snapshot TEXT NOT NULL, receipt TEXT, error TEXT, created_at TEXT NOT NULL, saved_at TEXT);
    CREATE TABLE IF NOT EXISTS owner_profile (id INTEGER PRIMARY KEY CHECK(id=1), shop_name TEXT NOT NULL, phone TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS owner_calls (id INTEGER PRIMARY KEY AUTOINCREMENT, status TEXT, started_at TEXT, ended_at TEXT, duration_seconds INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS owner_transcripts (id INTEGER PRIMARY KEY AUTOINCREMENT, role TEXT, text TEXT, created_at TEXT);
    CREATE TABLE IF NOT EXISTS daily_summaries (day TEXT PRIMARY KEY, payload TEXT, created_at TEXT);
    CREATE TABLE IF NOT EXISTS summary_schedule (id INTEGER PRIMARY KEY CHECK(id=1), next_day TEXT);
    CREATE TABLE IF NOT EXISTS name_edits (id INTEGER PRIMARY KEY AUTOINCREMENT, product_id INTEGER, retailer_id INTEGER, term TEXT, details TEXT, created_at TEXT);
    -- per-retailer memory: brand choice ("tea" -> product) and vocabulary (their own word -> product)
    CREATE TABLE IF NOT EXISTS brand_memory (retailer_id INTEGER, category TEXT, product_id INTEGER, PRIMARY KEY (retailer_id, category));
    CREATE TABLE IF NOT EXISTS vocab_memory (retailer_id INTEGER, term TEXT, product_id INTEGER, PRIMARY KEY (retailer_id, term));
    CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, retailer_id INTEGER, status TEXT, pickup_code TEXT, total REAL, created_at TEXT, billed_at TEXT);
    CREATE TABLE IF NOT EXISTS order_lines (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER, product_id INTEGER, qty INTEGER, price REAL);
    -- demand we could not meet: out_of_stock, not_carried, or declined_substitute
    CREATE TABLE IF NOT EXISTS unmet_demand (id INTEGER PRIMARY KEY AUTOINCREMENT, retailer_id INTEGER, term TEXT, product_id INTEGER, kind TEXT, qty INTEGER, created_at TEXT);
    -- every call turn, both sides, so the owner can review conversations
    CREATE TABLE IF NOT EXISTS call_transcripts (id INTEGER PRIMARY KEY AUTOINCREMENT, retailer_id INTEGER, role TEXT, text TEXT, created_at TEXT);
    -- back-in-stock messages sent to retailers; unmet_id keeps each request notified at most once
    CREATE TABLE IF NOT EXISTS calls (id INTEGER PRIMARY KEY AUTOINCREMENT, retailer_id INTEGER, mode TEXT, status TEXT, started_at TEXT, ended_at TEXT, duration_seconds INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, unmet_id INTEGER UNIQUE, retailer_id INTEGER, product_id INTEGER, message TEXT, created_at TEXT);
  `);
  if (!db.prepare('PRAGMA table_info(orders)').all().some((column) => column.name === 'billed_at')) db.exec('ALTER TABLE orders ADD COLUMN billed_at TEXT');
  if (!db.prepare('PRAGMA table_info(order_lines)').all().some((column) => column.name === 'product_name')) {
    db.exec('ALTER TABLE order_lines ADD COLUMN product_name TEXT');
    db.exec('UPDATE order_lines SET product_name=(SELECT name FROM products WHERE products.id=order_lines.product_id)');
  }
  if (!db.prepare('PRAGMA table_info(owner_profile)').all().some((column) => column.name === 'inventory_ready')) db.exec('ALTER TABLE owner_profile ADD COLUMN inventory_ready INTEGER NOT NULL DEFAULT 1');
  if (!db.prepare('PRAGMA table_info(products)').all().some((column) => column.name === 'unit')) db.exec('ALTER TABLE products ADD COLUMN unit TEXT');
  if (db.prepare('SELECT COUNT(*) c FROM products').get().c === 0) seedAll(db);
  for (const product of db.prepare('SELECT id,name FROM products WHERE unit IS NULL').all()) {
    const unit = /\d+\s*(?:kg|g)\b/i.test(product.name) ? 'kg' : /\d+\s*(?:l|ml)\b/i.test(product.name) ? 'L' : 'pack';
    db.prepare('UPDATE products SET unit=? WHERE id=?').run(unit,product.id);
  }
  return db;
}

export function seedAll(db) {
  db.exec("DELETE FROM sqlite_sequence WHERE name IN ('products','retailers')");
  const ip = db.prepare('INSERT INTO products (name, category, aliases, pack, price, stock, unit) VALUES (?,?,?,?,?,?,?)');
  for (const [n, c, a, p, pr, s] of PRODUCTS) ip.run(n, c, JSON.stringify(a), p, pr, s, /\d+\s*(?:kg|g)\b/i.test(n)?'kg':/\d+\s*(?:l|ml)\b/i.test(n)?'L':'pack');
  const ir = db.prepare('INSERT INTO retailers (name, town) VALUES (?,?)');
  for (const [n, t] of RETAILERS) ir.run(n, t);
}

// Keep stock and its corresponding order records in one SQLite write transaction.
export function transaction(db, action) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = action();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
