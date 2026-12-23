import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.js';

export function createDatabase(dbPath = process.env.DB_PATH || path.resolve('data/laptophub.db')) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK(role IN ('customer', 'business')),
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS shops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      shop_name TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      phone TEXT NOT NULL,
      description TEXT DEFAULT '',
      verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS laptops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      sku TEXT DEFAULT '',
      brand TEXT NOT NULL,
      model_name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      mrp REAL,
      stock_qty INTEGER NOT NULL DEFAULT 1,
      is_out_of_stock INTEGER NOT NULL DEFAULT 0,
      processor_brand TEXT NOT NULL,
      processor_tier TEXT NOT NULL,
      processor_model TEXT NOT NULL,
      ram_gb INTEGER NOT NULL,
      ram_type TEXT NOT NULL,
      storage_gb INTEGER NOT NULL,
      storage_type TEXT NOT NULL,
      display_size_inch REAL NOT NULL,
      display_resolution TEXT NOT NULL,
      display_resolution_tier TEXT NOT NULL,
      panel_type TEXT NOT NULL,
      refresh_rate_hz INTEGER NOT NULL DEFAULT 60,
      touchscreen INTEGER NOT NULL DEFAULT 0,
      anti_glare INTEGER NOT NULL DEFAULT 1,
      graphics_type TEXT NOT NULL,
      gpu_model TEXT NOT NULL,
      os TEXT NOT NULL,
      weight_kg REAL NOT NULL,
      battery_life_hours REAL NOT NULL,
      battery_wh INTEGER DEFAULT 60,
      color TEXT NOT NULL DEFAULT 'Silver',
      ports_features TEXT NOT NULL DEFAULT '[]',
      warranty_months INTEGER NOT NULL DEFAULT 12,
      condition TEXT NOT NULL DEFAULT 'New',
      rating REAL NOT NULL DEFAULT 4.5,
      review_count INTEGER NOT NULL DEFAULT 18,
      description TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reservations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      shop_id INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
      laptop_id INTEGER NOT NULL REFERENCES laptops(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Ready for Pickup', 'Completed', 'Cancelled')),
      customer_note TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_laptops_shop ON laptops(shop_id);
    CREATE INDEX IF NOT EXISTS idx_laptops_brand ON laptops(brand);
    CREATE INDEX IF NOT EXISTS idx_laptops_price ON laptops(price);
    CREATE INDEX IF NOT EXISTS idx_laptops_ram ON laptops(ram_gb);
    CREATE INDEX IF NOT EXISTS idx_laptops_storage ON laptops(storage_gb);
    CREATE INDEX IF NOT EXISTS idx_reservations_shop ON reservations(shop_id);
    CREATE INDEX IF NOT EXISTS idx_reservations_customer ON reservations(customer_user_id);
  `);

  seedInitialData(db);
  backfillLaptopImages(db);
  return db;
}

export function resolveLaptopImageUrl(brand = '', modelName = '', category = '') {
  const b = String(brand).toLowerCase();
  const m = String(modelName).toLowerCase();
  const c = String(category).toLowerCase();

  if (m.includes('macbook pro')) return '/images/laptops/macbook-pro-16.jpg';
  if (m.includes('macbook') || b === 'apple') return '/images/laptops/macbook-air-m3.jpg';
  if (m.includes('xps') || b === 'dell') return '/images/laptops/dell-xps-14.jpg';
  if (m.includes('spectre') || c.includes('2-in-1')) return '/images/laptops/hp-spectre-x360.jpg';
  if (m.includes('elitebook') || b === 'hp') return '/images/laptops/hp-elitebook-845.png';
  if (m.includes('surface') || b === 'microsoft') return '/images/laptops/surface-laptop-7.jpg';
  if (m.includes('zephyrus') || m.includes('rog')) return '/images/laptops/asus-rog-zephyrus-g16.jpg';
  if (m.includes('chromebook') || m.includes('cx34')) return '/images/laptops/asus-chromebook-cx34.png';
  if (m.includes('vivobook') || b === 'asus') return '/images/laptops/asus-vivobook-16.png';
  if (m.includes('legion')) return '/images/laptops/lenovo-legion-slim-5.jpg';
  if (m.includes('thinkpad') || b === 'lenovo') return '/images/laptops/thinkpad-x1-carbon.jpg';
  if (m.includes('katana') || b === 'msi') return '/images/laptops/msi-katana-15.jpg';
  if (m.includes('nitro')) return '/images/laptops/acer-nitro-v15.jpg';
  if (m.includes('aspire') || b === 'acer') return '/images/laptops/acer-aspire-5.jpg';
  if (m.includes('galaxy') || b === 'samsung') return '/images/laptops/samsung-galaxy-book4-pro.jpg';
  if (m.includes('blade') || b === 'razer') return '/images/laptops/razer-blade-16.jpg';

  if (c.includes('gaming')) return '/images/laptops/asus-rog-zephyrus-g16.jpg';
  if (c.includes('business')) return '/images/laptops/thinkpad-x1-carbon.jpg';
  if (c.includes('creator')) return '/images/laptops/macbook-pro-16.jpg';
  if (c.includes('student')) return '/images/laptops/acer-aspire-5.jpg';
  return '/images/laptops/dell-xps-14.jpg';
}

function backfillLaptopImages(db) {
  const rows = db.prepare("SELECT id, brand, model_name, category, image_url FROM laptops WHERE image_url IS NULL OR image_url = ''").all();
  if (!rows.length) return;
  const upd = db.prepare('UPDATE laptops SET image_url = ? WHERE id = ?');
  for (const r of rows) {
    upd.run(resolveLaptopImageUrl(r.brand, r.model_name, r.category), r.id);
  }
}

function seedInitialData(db) {
  const existingUsers = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (existingUsers.count > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (role, email, password_hash, full_name, phone)
    VALUES (?, ?, ?, ?, ?)
  `);
  const insertShop = db.prepare(`
    INSERT INTO shops (owner_user_id, shop_name, city, address, phone, description)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertLaptop = db.prepare(`
    INSERT INTO laptops (
      shop_id, sku, brand, model_name, category, price, mrp, stock_qty, is_out_of_stock,
      processor_brand, processor_tier, processor_model, ram_gb, ram_type,
      storage_gb, storage_type, display_size_inch, display_resolution, display_resolution_tier,
      panel_type, refresh_rate_hz, touchscreen, anti_glare, graphics_type, gpu_model,
      os, weight_kg, battery_life_hours, battery_wh, color, ports_features,
      warranty_months, condition, rating, review_count, description, image_url
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?
    )
  `);

  const demoPassHash = hashPassword('Demo@123');

  // Seed 1 demo customer
  const custRes = insertUser.run(
    'customer',
    'customer@laptophub.com',
    demoPassHash,
    'Aarav Sharma',
    '+1-555-0101'
  );
  const custUserId = Number(custRes.lastInsertRowid);

  // Seed 4 independent shopkeepers with their own shops
  const shopkeepers = [
    {
      email: 'apex@laptophub.com',
      fullName: 'Vikram Mehta',
      phone: '+1-555-0201',
      shopName: 'Apex Tech Store',
      city: 'Bengaluru',
      address: '42 MG Road, Indiranagar Tech Plaza',
      description: 'Authorized Apple, Dell & Business Ultrabook specialist with same-day pickup.'
    },
    {
      email: 'pixel@laptophub.com',
      fullName: 'Neha Kapoor',
      phone: '+1-555-0202',
      shopName: 'Pixel Gaming & Creator Hub',
      city: 'Mumbai',
      address: '108 Lamington Road, Grant Road East',
      description: 'High-FPS RTX gaming rigs, OLED creator workstations, and thermal tuning.'
    },
    {
      email: 'campus@laptophub.com',
      fullName: 'Rohan Nair',
      phone: '+1-555-0203',
      shopName: 'Campus Value Computers',
      city: 'Hyderabad',
      address: '15 HITEC Main Rd, Madhapur',
      description: 'Student, Everyday & Budget laptops with verified warranty support.'
    },
    {
      email: 'thinkpro@laptophub.com',
      fullName: 'Elena Vance',
      phone: '+1-555-0204',
      shopName: 'ThinkPro Enterprise Systems',
      city: 'Delhi NCR',
      address: '77 Nehru Place Commercial Complex',
      description: 'Enterprise ThinkPads, Linux developer machines, and workstation laptops.'
    }
  ];

  const shopIds = {};
  for (const sk of shopkeepers) {
    const userRes = insertUser.run('business', sk.email, demoPassHash, sk.fullName, sk.phone);
    const shopRes = insertShop.run(
      userRes.lastInsertRowid,
      sk.shopName,
      sk.city,
      sk.address,
      sk.phone,
      sk.description
    );
    shopIds[sk.email] = Number(shopRes.lastInsertRowid);
  }

  const seedLaptops = [
    // --- Apex Tech Store ---
    {
      shopId: shopIds['apex@laptophub.com'],
      sku: 'APX-MBA-M3-16',
      brand: 'Apple',
      model_name: 'MacBook Air 13 M3 (16GB / 512GB)',
      category: 'Ultrabook',
      price: 1199,
      mrp: 1299,
      stock_qty: 7,
      is_out_of_stock: 0,
      processor_brand: 'Apple',
      processor_tier: 'Apple M3',
      processor_model: 'Apple M3 8-Core CPU / 10-Core GPU',
      ram_gb: 16,
      ram_type: 'Unified Memory',
      storage_gb: 512,
      storage_type: 'NVMe SSD',
      display_size_inch: 13.6,
      display_resolution: 'Liquid Retina (2560x1664)',
      display_resolution_tier: '2K / QHD',
      panel_type: 'Liquid Retina',
      refresh_rate_hz: 60,
      touchscreen: 0,
      anti_glare: 0,
      graphics_type: 'Integrated',
      gpu_model: 'Apple 10-Core Integrated GPU',
      os: 'macOS',
      weight_kg: 1.24,
      battery_life_hours: 18,
      battery_wh: 52,
      color: 'Midnight',
      ports_features: ['Thunderbolt 4', 'USB-C', 'MagSafe 3', 'Wi-Fi 6E', 'Backlit Keyboard', 'Fingerprint Reader'],
      warranty_months: 12,
      condition: 'New',
      rating: 4.9,
      review_count: 342,
      description: 'Fanless thin-and-light powerhouse with 18-hour battery life and MagSafe charging.'
    },
    {
      shopId: shopIds['apex@laptophub.com'],
      sku: 'APX-XPS14-U7',
      brand: 'Dell',
      model_name: 'XPS 14 9440 OLED',
      category: 'Creator',
      price: 1749,
      mrp: 1999,
      stock_qty: 4,
      is_out_of_stock: 0,
      processor_brand: 'Intel',
      processor_tier: 'Core Ultra 7',
      processor_model: 'Intel Core Ultra 7 155H',
      ram_gb: 32,
      ram_type: 'LPDDR5X',
      storage_gb: 1024,
      storage_type: 'NVMe PCIe 4.0 SSD',
      display_size_inch: 14.5,
      display_resolution: '3.2K OLED Touch (3200x2000)',
      display_resolution_tier: '4K / UHD',
      panel_type: 'OLED',
      refresh_rate_hz: 120,
      touchscreen: 1,
      anti_glare: 0,
      graphics_type: 'Dedicated',
      gpu_model: 'NVIDIA GeForce RTX 4050 6GB',
      os: 'Windows 11 Pro',
      weight_kg: 1.68,
      battery_life_hours: 11.5,
      battery_wh: 69,
      color: 'Platinum Silver',
      ports_features: ['Thunderbolt 4', 'USB-C', 'SD Card Reader', 'Wi-Fi 7', 'Backlit Keyboard', 'Fingerprint Reader'],
      warranty_months: 24,
      condition: 'New',
      rating: 4.7,
      review_count: 118,
      description: 'CNC-machined aluminum chassis with 120Hz 3.2K OLED touchscreen and RTX 4050 acceleration.'
    },
    {
      shopId: shopIds['apex@laptophub.com'],
      sku: 'APX-SPEC-X360',
      brand: 'HP',
      model_name: 'Spectre x360 14 2-in-1',
      category: '2-in-1',
      price: 1429,
      mrp: 1599,
      stock_qty: 0,
      is_out_of_stock: 1,
      processor_brand: 'Intel',
      processor_tier: 'Core Ultra 7',
      processor_model: 'Intel Core Ultra 7 155H',
      ram_gb: 16,
      ram_type: 'LPDDR5X',
      storage_gb: 1024,
      storage_type: 'NVMe PCIe 4.0 SSD',
      display_size_inch: 14.0,
      display_resolution: '2.8K OLED Touch (2880x1800)',
      display_resolution_tier: '2K / QHD',
      panel_type: 'OLED',
      refresh_rate_hz: 120,
      touchscreen: 1,
      anti_glare: 0,
      graphics_type: 'Integrated',
      gpu_model: 'Intel Arc Graphics',
      os: 'Windows 11 Home',
      weight_kg: 1.44,
      battery_life_hours: 13,
      battery_wh: 68,
      color: 'Nightfall Black',
      ports_features: ['Thunderbolt 4', 'USB-C', 'Wi-Fi 7', 'Backlit Keyboard', 'Fingerprint Reader', 'Webcam Privacy Shutter'],
      warranty_months: 12,
      condition: 'New',
      rating: 4.8,
      review_count: 95,
      description: 'Convertible 360-degree hinge ultrabook with stylus support and 9MP AI webcam.'
    },
    {
      shopId: shopIds['apex@laptophub.com'],
      sku: 'APX-SL7-SNAP',
      brand: 'Microsoft',
      model_name: 'Surface Laptop 7 13.8" Copilot+ PC',
      category: 'Ultrabook',
      price: 1099,
      mrp: 1199,
      stock_qty: 5,
      is_out_of_stock: 0,
      processor_brand: 'Qualcomm',
      processor_tier: 'Snapdragon X Elite',
      processor_model: 'Qualcomm Snapdragon X Elite (12-Core)',
      ram_gb: 16,
      ram_type: 'LPDDR5X',
      storage_gb: 512,
      storage_type: 'NVMe SSD',
      display_size_inch: 13.8,
      display_resolution: 'PixelSense Flow (2304x1536)',
      display_resolution_tier: '2K / QHD',
      panel_type: 'IPS',
      refresh_rate_hz: 120,
      touchscreen: 1,
      anti_glare: 0,
      graphics_type: 'Integrated',
      gpu_model: 'Qualcomm Adreno Integrated GPU',
      os: 'Windows 11 Home',
      weight_kg: 1.34,
      battery_life_hours: 20,
      battery_wh: 54,
      color: 'Sapphire Blue',
      ports_features: ['USB-C', 'Thunderbolt 4', 'Wi-Fi 7', 'Backlit Keyboard'],
      warranty_months: 12,
      condition: 'New',
      rating: 4.7,
      review_count: 74,
      description: 'All-day ARM efficiency with 120Hz HDR touchscreen and 45 TOPS NPU.'
    },

    // --- Pixel Gaming & Creator Hub ---
    {
      shopId: shopIds['pixel@laptophub.com'],
      sku: 'PXL-ROG-G16-4070',
      brand: 'ASUS',
      model_name: 'ROG Zephyrus G16 OLED',
      category: 'Gaming',
      price: 1949,
      mrp: 2199,
      stock_qty: 3,
      is_out_of_stock: 0,
      processor_brand: 'Intel',
      processor_tier: 'Core Ultra 9',
      processor_model: 'Intel Core Ultra 9 185H',
      ram_gb: 32,
      ram_type: 'LPDDR5X',
      storage_gb: 1024,
      storage_type: 'NVMe PCIe 4.0 SSD',
      display_size_inch: 16.0,
      display_resolution: 'QHD+ OLED (2560x1600)',
      display_resolution_tier: '2K / QHD',
      panel_type: 'OLED',
      refresh_rate_hz: 240,
      touchscreen: 0,
      anti_glare: 0,
      graphics_type: 'Dedicated',
      gpu_model: 'NVIDIA GeForce RTX 4070 8GB',
      os: 'Windows 11 Home',
      weight_kg: 1.85,
      battery_life_hours: 8.5,
      battery_wh: 90,
      color: 'Eclipse Gray',
      ports_features: ['Thunderbolt 4', 'USB-C', 'HDMI 2.1', 'SD Card Reader', 'Wi-Fi 6E', 'Backlit Keyboard'],
      warranty_months: 12,
      condition: 'New',
      rating: 4.9,
      review_count: 164,
      description: 'Sleek CNC aluminum gaming & creator laptop featuring 240Hz Nebula OLED and RTX 4070.'
    },
    {
      shopId: shopIds['pixel@laptophub.com'],
      sku: 'PXL-MBP16-M4P',
      brand: 'Apple',
      model_name: 'MacBook Pro 16 M4 Pro (24GB / 1TB)',
      category: 'Creator',
      price: 2499,
      mrp: 2699,
      stock_qty: 2,
      is_out_of_stock: 0,
      processor_brand: 'Apple',
      processor_tier: 'Apple M4',
      processor_model: 'Apple M4 Pro 14-Core CPU / 20-Core GPU',
      ram_gb: 24,
      ram_type: 'Unified Memory',
      storage_gb: 1024,
      storage_type: 'NVMe SSD',
      display_size_inch: 16.2,
      display_resolution: 'Liquid Retina XDR (3456x2234)',
      display_resolution_tier: '4K / UHD',
      panel_type: 'Mini-LED',
      refresh_rate_hz: 120,
      touchscreen: 0,
      anti_glare: 0,
      graphics_type: 'Integrated',
      gpu_model: 'Apple 20-Core GPU',
      os: 'macOS',
      weight_kg: 2.14,
      battery_life_hours: 22,
      battery_wh: 100,
      color: 'Space Black',
      ports_features: ['Thunderbolt 4', 'USB-C', 'HDMI 2.1', 'SD Card Reader', 'MagSafe 3', 'Wi-Fi 6E', 'Backlit Keyboard', 'Fingerprint Reader'],
      warranty_months: 12,
      condition: 'New',
      rating: 5.0,
      review_count: 211,
      description: 'Studio-grade Mini-LED XDR display with 22 hours of battery for 8K video editing and ML.'
    },
    {
      shopId: shopIds['pixel@laptophub.com'],
      sku: 'PXL-LEG-5-4060',
      brand: 'Lenovo',
      model_name: 'Legion Slim 5 Gen 9',
      category: 'Gaming',
      price: 1349,
      mrp: 1549,
      stock_qty: 6,
      is_out_of_stock: 0,
      processor_brand: 'AMD',
      processor_tier: 'Ryzen 7',
      processor_model: 'AMD Ryzen 7 8845HS',
      ram_gb: 16,
      ram_type: 'DDR5',
      storage_gb: 1024,
      storage_type: 'NVMe PCIe 4.0 SSD',
      display_size_inch: 16.0,
      display_resolution: 'WQXGA (2560x1600)',
      display_resolution_tier: '2K / QHD',
      panel_type: 'IPS',
      refresh_rate_hz: 165,
      touchscreen: 0,
      anti_glare: 1,
      graphics_type: 'Dedicated',
      gpu_model: 'NVIDIA GeForce RTX 4060 8GB',
      os: 'Windows 11 Home',
      weight_kg: 2.3,
      battery_life_hours: 7,
      battery_wh: 80,
      color: 'Luna Grey',
      ports_features: ['USB-C', 'HDMI 2.1', 'SD Card Reader', 'RJ-45 Ethernet', 'Wi-Fi 6E', 'Backlit Keyboard', 'Webcam Privacy Shutter'],
      warranty_months: 12,
      condition: 'New',
      rating: 4.6,
      review_count: 138,
      description: 'ColdFront thermal cooling with full-wattage RTX 4060 and 165Hz G-Sync IPS panel.'
    },
    {
      shopId: shopIds['pixel@laptophub.com'],
      sku: 'PXL-MSI-KAT15',
      brand: 'MSI',
      model_name: 'Katana 15 B13V',
      category: 'Gaming',
      price: 1049,
      mrp: 1249,
      stock_qty: 0,
      is_out_of_stock: 1,
      processor_brand: 'Intel',
      processor_tier: 'Core i7',
      processor_model: 'Intel Core i7-13620H',
      ram_gb: 16,
      ram_type: 'DDR5',
      storage_gb: 512,
      storage_type: 'NVMe PCIe 4.0 SSD',
      display_size_inch: 15.6,
      display_resolution: 'Full HD (1920x1080)',
      display_resolution_tier: 'Full HD',
      panel_type: 'IPS',
      refresh_rate_hz: 144,
      touchscreen: 0,
      anti_glare: 1,
      graphics_type: 'Dedicated',
      gpu_model: 'NVIDIA GeForce RTX 4050 6GB',
      os: 'Windows 11 Home',
      weight_kg: 2.25,
      battery_life_hours: 4.5,
      battery_wh: 53,
      color: 'Matte Black',
      ports_features: ['USB-C', 'HDMI 2.1', 'RJ-45 Ethernet', 'Wi-Fi 6E', 'Backlit Keyboard'],
      warranty_months: 12,
      condition: 'New',
      rating: 4.3,
      review_count: 89,
      description: '4-zone RGB gaming keyboard and 144Hz esports display — currently awaiting restock.'
    },
    {
      shopId: shopIds['pixel@laptophub.com'],
      sku: 'PXL-MBA-M3-16',
      brand: 'Apple',
      model_name: 'MacBook Air 13 M3 (16GB / 512GB)',
      category: 'Ultrabook',
      price: 1179,
      mrp: 1299,
      stock_qty: 4,
      is_out_of_stock: 0,
      processor_brand: 'Apple',
      processor_tier: 'Apple M3',
      processor_model: 'Apple M3 8-Core CPU / 10-Core GPU',
      ram_gb: 16,
      ram_type: 'Unified Memory',
      storage_gb: 512,
      storage_type: 'NVMe SSD',
      display_size_inch: 13.6,
      display_resolution: 'Liquid Retina (2560x1664)',
      display_resolution_tier: '2K / QHD',
      panel_type: 'Liquid Retina',
      refresh_rate_hz: 60,
      touchscreen: 0,
      anti_glare: 0,
      graphics_type: 'Integrated',
      gpu_model: 'Apple 10-Core Integrated GPU',
      os: 'macOS',
      weight_kg: 1.24,
      battery_life_hours: 18,
      battery_wh: 52,
      color: 'Starlight',
      ports_features: ['Thunderbolt 4', 'USB-C', 'MagSafe 3', 'Wi-Fi 6E', 'Backlit Keyboard', 'Fingerprint Reader'],
      warranty_months: 12,
      condition: 'New',
      rating: 4.9,
      review_count: 342,
      description: 'Fanless thin-and-light powerhouse with 18-hour battery life and MagSafe charging.'
    },

    // --- Campus Value Computers ---
    {
      shopId: shopIds['campus@laptophub.com'],
      sku: 'CMP-ASP5-I5',
      brand: 'Acer',
      model_name: 'Aspire 5 Slim 15',
      category: 'Student',
      price: 549,
      mrp: 649,
      stock_qty: 14,
      is_out_of_stock: 0,
      processor_brand: 'Intel',
      processor_tier: 'Core i5',
      processor_model: 'Intel Core i5-1335U',
      ram_gb: 16,
      ram_type: 'DDR4',
      storage_gb: 512,
      storage_type: 'NVMe SSD',
      display_size_inch: 15.6,
      display_resolution: 'Full HD (1920x1080)',
      display_resolution_tier: 'Full HD',
      panel_type: 'IPS',
      refresh_rate_hz: 60,
      touchscreen: 0,
      anti_glare: 1,
      graphics_type: 'Integrated',
      gpu_model: 'Intel Iris Xe Graphics',
      os: 'Windows 11 Home',
      weight_kg: 1.78,
      battery_life_hours: 8.5,
      battery_wh: 50,
      color: 'Steel Gray',
      ports_features: ['Thunderbolt 4', 'USB-C', 'HDMI 2.1', 'RJ-45 Ethernet', 'Wi-Fi 6E', 'Backlit Keyboard'],
      warranty_months: 12,
      condition: 'New',
      rating: 4.4,
      review_count: 278,
      description: 'Everyday student and office performer with upgradeable storage and full port selection.'
    },
    {
      shopId: shopIds['campus@laptophub.com'],
      sku: 'CMP-VIVO16-R5',
      brand: 'ASUS',
      model_name: 'VivoBook 16 OLED',
      category: 'Student',
      price: 699,
      mrp: 799,
      stock_qty: 9,
      is_out_of_stock: 0,
      processor_brand: 'AMD',
      processor_tier: 'Ryzen 5',
      processor_model: 'AMD Ryzen 5 7530U',
      ram_gb: 16,
      ram_type: 'DDR4',
      storage_gb: 512,
      storage_type: 'NVMe SSD',
      display_size_inch: 16.0,
      display_resolution: 'FHD+ OLED (1920x1200)',
      display_resolution_tier: 'Full HD',
      panel_type: 'OLED',
      refresh_rate_hz: 60,
      touchscreen: 0,
      anti_glare: 0,
      graphics_type: 'Integrated',
      gpu_model: 'AMD Radeon Graphics',
      os: 'Windows 11 Home',
      weight_kg: 1.88,
      battery_life_hours: 9.5,
      battery_wh: 50,
      color: 'Indie Black',
      ports_features: ['USB-C', 'HDMI 2.1', 'Wi-Fi 6E', 'Backlit Keyboard', 'Webcam Privacy Shutter'],
      warranty_months: 12,
      condition: 'New',
      rating: 4.5,
      review_count: 152,
      description: 'Vibrant 16:10 Pantone-validated OLED display at a student-friendly price.'
    },
    {
      shopId: shopIds['campus@laptophub.com'],
      sku: 'CMP-CBPLUS-CX34',
      brand: 'ASUS',
      model_name: 'Chromebook Plus CX34',
      category: 'Student',
      price: 369,
      mrp: 429,
      stock_qty: 11,
      is_out_of_stock: 0,
      processor_brand: 'Intel',
      processor_tier: 'Core i3',
      processor_model: 'Intel Core i3-1215U',
      ram_gb: 8,
      ram_type: 'LPDDR5X',
      storage_gb: 256,
      storage_type: 'UFS',
      display_size_inch: 14.0,
      display_resolution: 'Full HD (1920x1080)',
      display_resolution_tier: 'Full HD',
      panel_type: 'IPS',
      refresh_rate_hz: 60,
      touchscreen: 1,
      anti_glare: 1,
      graphics_type: 'Integrated',
      gpu_model: 'Intel UHD Graphics',
      os: 'ChromeOS',
      weight_kg: 1.44,
      battery_life_hours: 10.5,
      battery_wh: 50,
      color: 'Pearl White',
      ports_features: ['USB-C', 'HDMI 2.1', 'Wi-Fi 6E', 'Webcam Privacy Shutter'],
      warranty_months: 12,
      condition: 'New',
      rating: 4.4,
      review_count: 110,
      description: 'Fast cloud-first Chromebook Plus with Google AI features and antimicrobial finish.'
    },
    {
      shopId: shopIds['campus@laptophub.com'],
      sku: 'CMP-NITRO-V15',
      brand: 'Acer',
      model_name: 'Nitro V 15 Gaming',
      category: 'Gaming',
      price: 789,
      mrp: 899,
      stock_qty: 5,
      is_out_of_stock: 0,
      processor_brand: 'Intel',
      processor_tier: 'Core i5',
      processor_model: 'Intel Core i5-13420H',
      ram_gb: 16,
      ram_type: 'DDR5',
      storage_gb: 512,
      storage_type: 'NVMe PCIe 4.0 SSD',
      display_size_inch: 15.6,
      display_resolution: 'Full HD (1920x1080)',
      display_resolution_tier: 'Full HD',
      panel_type: 'IPS',
      refresh_rate_hz: 144,
      touchscreen: 0,
      anti_glare: 1,
      graphics_type: 'Dedicated',
      gpu_model: 'NVIDIA GeForce RTX 4050 6GB',
      os: 'Windows 11 Home',
      weight_kg: 2.11,
      battery_life_hours: 5.5,
      battery_wh: 57,
      color: 'Obsidian Black',
      ports_features: ['Thunderbolt 4', 'USB-C', 'HDMI 2.1', 'RJ-45 Ethernet', 'Wi-Fi 6E', 'Backlit Keyboard'],
      warranty_months: 12,
      condition: 'New',
      rating: 4.5,
      review_count: 204,
      description: 'Budget RTX 4050 gaming laptop with DLSS 3 frame generation and 144Hz display.'
    },

    // --- ThinkPro Enterprise Systems ---
    {
      shopId: shopIds['thinkpro@laptophub.com'],
      sku: 'THK-X1C-G12',
      brand: 'Lenovo',
      model_name: 'ThinkPad X1 Carbon Gen 12',
      category: 'Business',
      price: 1689,
      mrp: 1899,
      stock_qty: 6,
      is_out_of_stock: 0,
      processor_brand: 'Intel',
      processor_tier: 'Core Ultra 7',
      processor_model: 'Intel Core Ultra 7 155U',
      ram_gb: 32,
      ram_type: 'LPDDR5X',
      storage_gb: 1024,
      storage_type: 'NVMe PCIe 4.0 SSD',
      display_size_inch: 14.0,
      display_resolution: 'FHD+ IPS Anti-Glare (1920x1200)',
      display_resolution_tier: 'Full HD',
      panel_type: 'IPS',
      refresh_rate_hz: 60,
      touchscreen: 0,
      anti_glare: 1,
      graphics_type: 'Integrated',
      gpu_model: 'Intel Integrated Graphics',
      os: 'Ubuntu Linux',
      weight_kg: 1.09,
      battery_life_hours: 14.5,
      battery_wh: 57,
      color: 'Deep Black Carbon',
      ports_features: ['Thunderbolt 4', 'USB-C', 'HDMI 2.1', 'Wi-Fi 6E', 'Backlit Keyboard', 'Fingerprint Reader', 'Webcam Privacy Shutter'],
      warranty_months: 36,
      condition: 'New',
      rating: 4.9,
      review_count: 87,
      description: 'Ultra-light 1.09 kg carbon-fiber enterprise flagship certified for Ubuntu Linux.'
    },
    {
      shopId: shopIds['thinkpro@laptophub.com'],
      sku: 'THK-GAL-BOOK4P',
      brand: 'Samsung',
      model_name: 'Galaxy Book4 Pro 14',
      category: 'Ultrabook',
      price: 1349,
      mrp: 1499,
      stock_qty: 3,
      is_out_of_stock: 0,
      processor_brand: 'Intel',
      processor_tier: 'Core Ultra 7',
      processor_model: 'Intel Core Ultra 7 155H',
      ram_gb: 16,
      ram_type: 'LPDDR5X',
      storage_gb: 512,
      storage_type: 'NVMe PCIe 4.0 SSD',
      display_size_inch: 14.0,
      display_resolution: '3K AMOLED Touch (2880x1800)',
      display_resolution_tier: '2K / QHD',
      panel_type: 'OLED',
      refresh_rate_hz: 120,
      touchscreen: 1,
      anti_glare: 1,
      graphics_type: 'Integrated',
      gpu_model: 'Intel Arc Graphics',
      os: 'Windows 11 Pro',
      weight_kg: 1.23,
      battery_life_hours: 15,
      battery_wh: 63,
      color: 'Moonstone Gray',
      ports_features: ['Thunderbolt 4', 'USB-C', 'HDMI 2.1', 'SD Card Reader', 'Wi-Fi 6E', 'Backlit Keyboard', 'Fingerprint Reader'],
      warranty_months: 24,
      condition: 'New',
      rating: 4.7,
      review_count: 63,
      description: 'Anti-reflective Dynamic AMOLED 2X 120Hz display in a razor-thin 1.23 kg frame.'
    },
    {
      shopId: shopIds['thinkpro@laptophub.com'],
      sku: 'THK-EB845-R7',
      brand: 'HP',
      model_name: 'EliteBook 845 G11 (Refurbished)',
      category: 'Business',
      price: 899,
      mrp: 1399,
      stock_qty: 8,
      is_out_of_stock: 0,
      processor_brand: 'AMD',
      processor_tier: 'Ryzen 7',
      processor_model: 'AMD Ryzen 7 PRO 8840U',
      ram_gb: 32,
      ram_type: 'DDR5',
      storage_gb: 1024,
      storage_type: 'NVMe PCIe 4.0 SSD',
      display_size_inch: 14.0,
      display_resolution: 'FHD+ IPS (1920x1200)',
      display_resolution_tier: 'Full HD',
      panel_type: 'IPS',
      refresh_rate_hz: 60,
      touchscreen: 0,
      anti_glare: 1,
      graphics_type: 'Integrated',
      gpu_model: 'AMD Radeon 780M',
      os: 'Windows 11 Pro',
      weight_kg: 1.38,
      battery_life_hours: 13.5,
      battery_wh: 56,
      color: 'Silver',
      ports_features: ['Thunderbolt 4', 'USB-C', 'HDMI 2.1', 'Wi-Fi 6E', 'Backlit Keyboard', 'Fingerprint Reader', 'Webcam Privacy Shutter'],
      warranty_months: 18,
      condition: 'Refurbished',
      rating: 4.6,
      review_count: 41,
      description: 'Certified enterprise-refurbished Ryzen PRO workstation with 32GB DDR5 and hardware security.'
    },
    {
      shopId: shopIds['thinkpro@laptophub.com'],
      sku: 'THK-XPS14-U7',
      brand: 'Dell',
      model_name: 'XPS 14 9440 OLED',
      category: 'Creator',
      price: 1799,
      mrp: 1999,
      stock_qty: 2,
      is_out_of_stock: 0,
      processor_brand: 'Intel',
      processor_tier: 'Core Ultra 7',
      processor_model: 'Intel Core Ultra 7 155H',
      ram_gb: 32,
      ram_type: 'LPDDR5X',
      storage_gb: 1024,
      storage_type: 'NVMe PCIe 4.0 SSD',
      display_size_inch: 14.5,
      display_resolution: '3.2K OLED Touch (3200x2000)',
      display_resolution_tier: '4K / UHD',
      panel_type: 'OLED',
      refresh_rate_hz: 120,
      touchscreen: 1,
      anti_glare: 0,
      graphics_type: 'Dedicated',
      gpu_model: 'NVIDIA GeForce RTX 4050 6GB',
      os: 'Windows 11 Pro',
      weight_kg: 1.68,
      battery_life_hours: 11.5,
      battery_wh: 69,
      color: 'Graphite',
      ports_features: ['Thunderbolt 4', 'USB-C', 'SD Card Reader', 'Wi-Fi 7', 'Backlit Keyboard', 'Fingerprint Reader'],
      warranty_months: 24,
      condition: 'New',
      rating: 4.7,
      review_count: 118,
      description: 'CNC-machined aluminum chassis with 120Hz 3.2K OLED touchscreen and RTX 4050 acceleration.'
    },
    {
      shopId: shopIds['thinkpro@laptophub.com'],
      sku: 'THK-RAZER-B16',
      brand: 'Razer',
      model_name: 'Blade 16 Studio RTX 4080',
      category: 'Creator',
      price: 2899,
      mrp: 3199,
      stock_qty: 0,
      is_out_of_stock: 1,
      processor_brand: 'Intel',
      processor_tier: 'Core i9',
      processor_model: 'Intel Core i9-14900HX',
      ram_gb: 64,
      ram_type: 'DDR5',
      storage_gb: 2048,
      storage_type: 'NVMe PCIe 4.0 SSD',
      display_size_inch: 16.0,
      display_resolution: '4K Dual-Mode Mini-LED (3840x2400)',
      display_resolution_tier: '4K / UHD',
      panel_type: 'Mini-LED',
      refresh_rate_hz: 240,
      touchscreen: 0,
      anti_glare: 0,
      graphics_type: 'Dedicated',
      gpu_model: 'NVIDIA GeForce RTX 4080 12GB',
      os: 'Windows 11 Pro',
      weight_kg: 2.45,
      battery_life_hours: 6,
      battery_wh: 95,
      color: 'Anodized Black',
      ports_features: ['Thunderbolt 4', 'USB-C', 'HDMI 2.1', 'SD Card Reader', 'Wi-Fi 7', 'Backlit Keyboard'],
      warranty_months: 12,
      condition: 'New',
      rating: 4.8,
      review_count: 52,
      description: 'Flagship 64GB RAM / 2TB SSD dual-mode Mini-LED powerhouse — currently out of stock.'
    }
  ];

  for (const item of seedLaptops) {
    const res = insertLaptop.run(
      item.shopId,
      item.sku,
      item.brand,
      item.model_name,
      item.category,
      item.price,
      item.mrp,
      item.stock_qty,
      item.is_out_of_stock,
      item.processor_brand,
      item.processor_tier,
      item.processor_model,
      item.ram_gb,
      item.ram_type,
      item.storage_gb,
      item.storage_type,
      item.display_size_inch,
      item.display_resolution,
      item.display_resolution_tier,
      item.panel_type,
      item.refresh_rate_hz,
      item.touchscreen,
      item.anti_glare,
      item.graphics_type,
      item.gpu_model,
      item.os,
      item.weight_kg,
      item.battery_life_hours,
      item.battery_wh,
      item.color,
      JSON.stringify(item.ports_features),
      item.warranty_months,
      item.condition,
      item.rating,
      item.review_count,
      item.description,
      resolveLaptopImageUrl(item.brand, item.model_name, item.category)
    );
    item._insertedId = Number(res.lastInsertRowid);
  }

  const insertReservation = db.prepare(`
    INSERT INTO reservations (customer_user_id, shop_id, laptop_id, quantity, status, customer_note)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const firstApex = seedLaptops.find((l) => l.shopId === shopIds['apex@laptophub.com'] && !l.is_out_of_stock);
  const firstPixel = seedLaptops.find((l) => l.shopId === shopIds['pixel@laptophub.com'] && !l.is_out_of_stock);
  if (firstApex) {
    insertReservation.run(
      custUserId,
      firstApex.shopId,
      firstApex._insertedId,
      1,
      'Pending',
      'Will pick up today evening around 6 PM. Please keep sealed box ready.'
    );
  }
  if (firstPixel) {
    insertReservation.run(
      custUserId,
      firstPixel.shopId,
      firstPixel._insertedId,
      1,
      'Ready for Pickup',
      'Looking for OLED calibration check at store counter.'
    );
  }
}
