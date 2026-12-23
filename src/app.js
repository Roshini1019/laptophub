import fs from 'node:fs';
import path from 'node:path';
import { URL } from 'node:url';
import { generateSessionToken, hashPassword, verifyPassword } from './auth.js';
import { resolveLaptopImageUrl } from './db.js';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload)
  });
  res.end(payload);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function parseListParam(searchParams, key) {
  const values = searchParams.getAll(key).flatMap((v) =>
    v
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  return [...new Set(values)];
}

function parsePortsFeatures(raw) {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x).trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((x) => String(x).trim()).filter(Boolean);
    } catch {
      return raw
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function formatLaptopRow(row) {
  let ports = [];
  try {
    ports = JSON.parse(row.ports_features || '[]');
  } catch {
    ports = [];
  }
  const outOfStock = Boolean(row.is_out_of_stock) || Number(row.stock_qty) <= 0;
  return {
    id: row.id,
    shop_id: row.shop_id,
    sku: row.sku || '',
    brand: row.brand,
    model_name: row.model_name,
    category: row.category,
    price: Number(row.price),
    mrp: row.mrp !== null && row.mrp !== undefined ? Number(row.mrp) : null,
    stock_qty: outOfStock ? 0 : Number(row.stock_qty),
    is_out_of_stock: outOfStock,
    processor_brand: row.processor_brand,
    processor_tier: row.processor_tier,
    processor_model: row.processor_model,
    ram_gb: Number(row.ram_gb),
    ram_type: row.ram_type,
    storage_gb: Number(row.storage_gb),
    storage_type: row.storage_type,
    display_size_inch: Number(row.display_size_inch),
    display_resolution: row.display_resolution,
    display_resolution_tier: row.display_resolution_tier,
    panel_type: row.panel_type,
    refresh_rate_hz: Number(row.refresh_rate_hz),
    touchscreen: Boolean(row.touchscreen),
    anti_glare: Boolean(row.anti_glare),
    graphics_type: row.graphics_type,
    gpu_model: row.gpu_model,
    os: row.os,
    weight_kg: Number(row.weight_kg),
    battery_life_hours: Number(row.battery_life_hours),
    battery_wh: row.battery_wh ? Number(row.battery_wh) : null,
    color: row.color,
    ports_features: ports,
    warranty_months: Number(row.warranty_months),
    condition: row.condition,
    rating: Number(row.rating),
    review_count: Number(row.review_count),
    description: row.description || '',
    image_url: row.image_url || '',
    created_at: row.created_at,
    updated_at: row.updated_at,
    shop: row.shop_name
      ? {
          id: row.shop_id,
          shop_name: row.shop_name,
          city: row.shop_city,
          address: row.shop_address,
          phone: row.shop_phone,
          verified: Boolean(row.shop_verified)
        }
      : undefined
  };
}

function validateLaptopPayload(body) {
  const requiredText = [
    ['brand', 'Brand'],
    ['model_name', 'Model Name'],
    ['category', 'Category'],
    ['processor_brand', 'Processor Brand'],
    ['processor_tier', 'Processor Series/Tier'],
    ['processor_model', 'Processor Model'],
    ['ram_type', 'RAM Type'],
    ['storage_type', 'Storage Type'],
    ['display_resolution', 'Display Resolution'],
    ['display_resolution_tier', 'Resolution Tier'],
    ['panel_type', 'Panel Type'],
    ['graphics_type', 'Graphics Type'],
    ['gpu_model', 'GPU Model'],
    ['os', 'Operating System']
  ];

  for (const [key, label] of requiredText) {
    if (!body[key] || !String(body[key]).trim()) {
      return `${label} is required.`;
    }
  }

  const price = Number(body.price);
  const ramGb = Number(body.ram_gb);
  const storageGb = Number(body.storage_gb);
  const displaySize = Number(body.display_size_inch);
  const weightKg = Number(body.weight_kg);
  const batteryHours = Number(body.battery_life_hours);
  const refreshRate = Number(body.refresh_rate_hz || 60);
  const stockQtyRaw = Number(body.stock_qty ?? 0);

  if (!Number.isFinite(price) || price <= 0) return 'Price must be greater than 0.';
  if (!Number.isFinite(ramGb) || ramGb <= 0) return 'RAM (GB) must be a positive number.';
  if (!Number.isFinite(storageGb) || storageGb <= 0) return 'Storage (GB) must be a positive number.';
  if (!Number.isFinite(displaySize) || displaySize < 10 || displaySize > 20) {
    return 'Display size must be between 10 and 20 inches.';
  }
  if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 10) {
    return 'Weight (kg) must be between 0.1 and 10 kg.';
  }
  if (!Number.isFinite(batteryHours) || batteryHours <= 0 || batteryHours > 40) {
    return 'Battery life (hours) must be between 0.5 and 40 hours.';
  }
  if (!Number.isFinite(refreshRate) || refreshRate < 30) {
    return 'Refresh rate must be at least 30 Hz.';
  }
  if (!Number.isFinite(stockQtyRaw) || stockQtyRaw < 0) {
    return 'Stock quantity cannot be negative.';
  }

  const mrp =
    body.mrp !== undefined && body.mrp !== null && body.mrp !== '' ? Number(body.mrp) : null;
  if (mrp !== null && (!Number.isFinite(mrp) || mrp < price)) {
    return 'MRP / Original price must be greater than or equal to selling price.';
  }

  const isOutOfStock = Boolean(body.is_out_of_stock) || Math.floor(stockQtyRaw) <= 0;
  const stockQty = isOutOfStock ? 0 : Math.floor(stockQtyRaw);

  return {
    value: {
      sku: String(body.sku || '').trim(),
      brand: String(body.brand).trim(),
      model_name: String(body.model_name).trim(),
      category: String(body.category).trim(),
      price: Math.round(price * 100) / 100,
      mrp: mrp !== null ? Math.round(mrp * 100) / 100 : null,
      stock_qty: stockQty,
      is_out_of_stock: isOutOfStock ? 1 : 0,
      processor_brand: String(body.processor_brand).trim(),
      processor_tier: String(body.processor_tier).trim(),
      processor_model: String(body.processor_model).trim(),
      ram_gb: Math.round(ramGb),
      ram_type: String(body.ram_type).trim(),
      storage_gb: Math.round(storageGb),
      storage_type: String(body.storage_type).trim(),
      display_size_inch: Math.round(displaySize * 10) / 10,
      display_resolution: String(body.display_resolution).trim(),
      display_resolution_tier: String(body.display_resolution_tier).trim(),
      panel_type: String(body.panel_type).trim(),
      refresh_rate_hz: Math.round(refreshRate),
      touchscreen: body.touchscreen ? 1 : 0,
      anti_glare: body.anti_glare === false || body.anti_glare === 0 ? 0 : 1,
      graphics_type: String(body.graphics_type).trim(),
      gpu_model: String(body.gpu_model).trim(),
      os: String(body.os).trim(),
      weight_kg: Math.round(weightKg * 100) / 100,
      battery_life_hours: Math.round(batteryHours * 10) / 10,
      battery_wh: body.battery_wh ? Math.round(Number(body.battery_wh)) : 60,
      color: String(body.color || 'Silver').trim(),
      ports_features: JSON.stringify(parsePortsFeatures(body.ports_features)),
      warranty_months: Math.max(0, Math.round(Number(body.warranty_months ?? 12))),
      condition: body.condition === 'Refurbished' ? 'Refurbished' : 'New',
      rating: Math.min(5, Math.max(1, Number(body.rating ?? 4.5))),
      review_count: Math.max(0, Math.round(Number(body.review_count ?? 12))),
      description: String(body.description || '').trim(),
      image_url:
        String(body.image_url || '').trim() ||
        resolveLaptopImageUrl(body.brand, body.model_name, body.category)
    }
  };
}

function matchesCustomerFilters(laptop, params) {
  if (!params.includeOutOfStock && laptop.is_out_of_stock) {
    return false;
  }

  if (params.q) {
    const q = params.q.toLowerCase();
    const haystack = [
      laptop.brand,
      laptop.model_name,
      laptop.category,
      laptop.processor_brand,
      laptop.processor_tier,
      laptop.processor_model,
      laptop.gpu_model,
      laptop.os,
      laptop.display_resolution,
      laptop.panel_type,
      laptop.description,
      laptop.sku,
      laptop.shop?.shop_name,
      laptop.shop?.city
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(q)) return false;
  }

  if (params.brands.length && !params.brands.includes(laptop.brand)) return false;
  if (params.categories.length && !params.categories.includes(laptop.category)) return false;
  if (params.minPrice !== null && laptop.price < params.minPrice) return false;
  if (params.maxPrice !== null && laptop.price > params.maxPrice) return false;

  if (params.rams.length && !params.rams.includes(laptop.ram_gb)) return false;
  if (params.ramTypes.length && !params.ramTypes.includes(laptop.ram_type)) return false;

  if (params.storages.length && !params.storages.includes(laptop.storage_gb)) return false;
  if (params.storageTypes.length && !params.storageTypes.includes(laptop.storage_type)) return false;

  if (params.oses.length && !params.oses.includes(laptop.os)) return false;
  if (params.processorBrands.length && !params.processorBrands.includes(laptop.processor_brand)) {
    return false;
  }
  if (params.processorTiers.length && !params.processorTiers.includes(laptop.processor_tier)) {
    return false;
  }

  if (params.graphicsTypes.length && !params.graphicsTypes.includes(laptop.graphics_type)) {
    return false;
  }
  if (params.gpus.length) {
    const matchedGpu = params.gpus.some((g) => {
      if (g === 'Integrated') return laptop.graphics_type === 'Integrated';
      return laptop.gpu_model.toLowerCase().includes(g.toLowerCase());
    });
    if (!matchedGpu) return false;
  }

  if (params.displaySizes.length) {
    const s = laptop.display_size_inch;
    const matchedSize = params.displaySizes.some((bracket) => {
      if (bracket === 'under-13.5') return s < 13.5;
      if (bracket === '13.5-14.5') return s >= 13.5 && s <= 14.5;
      if (bracket === '15-15.9') return s >= 15.0 && s < 16.0;
      if (bracket === '16-plus') return s >= 16.0;
      return false;
    });
    if (!matchedSize) return false;
  }

  if (
    params.resolutionTiers.length &&
    !params.resolutionTiers.includes(laptop.display_resolution_tier)
  ) {
    return false;
  }
  if (params.panelTypes.length && !params.panelTypes.includes(laptop.panel_type)) return false;
  if (params.refreshRates.length && !params.refreshRates.includes(laptop.refresh_rate_hz)) {
    return false;
  }
  if (params.touchscreen !== null && laptop.touchscreen !== params.touchscreen) return false;
  if (params.antiGlare !== null && laptop.anti_glare !== params.antiGlare) return false;

  if (params.weightBrackets.length) {
    const w = laptop.weight_kg;
    const matchedWeight = params.weightBrackets.some((b) => {
      if (b === 'under-1.2') return w < 1.2;
      if (b === '1.2-1.6') return w >= 1.2 && w <= 1.6;
      if (b === '1.6-2.2') return w > 1.6 && w <= 2.2;
      if (b === 'over-2.2') return w > 2.2;
      return false;
    });
    if (!matchedWeight) return false;
  }
  if (params.maxWeight !== null && laptop.weight_kg > params.maxWeight) return false;

  if (params.batteryBrackets.length) {
    const h = laptop.battery_life_hours;
    const matchedBattery = params.batteryBrackets.some((b) => {
      if (b === 'under-6') return h < 6;
      if (b === '6-9') return h >= 6 && h < 9;
      if (b === '9-12') return h >= 9 && h < 12;
      if (b === '12-plus') return h >= 12;
      return false;
    });
    if (!matchedBattery) return false;
  }
  if (params.minBattery !== null && laptop.battery_life_hours < params.minBattery) return false;

  if (params.ports.length) {
    const laptopPorts = new Set(laptop.ports_features);
    for (const reqPort of params.ports) {
      if (!laptopPorts.has(reqPort)) return false;
    }
  }

  if (params.conditions.length && !params.conditions.includes(laptop.condition)) return false;
  if (params.minRating !== null && laptop.rating < params.minRating) return false;
  if (params.onSale && !(laptop.mrp && laptop.mrp > laptop.price)) return false;
  if (params.shopIds.length && !params.shopIds.includes(laptop.shop_id)) return false;
  if (params.cities.length && !params.cities.includes(laptop.shop?.city)) return false;

  return true;
}

function buildFacets(allAvailableLaptops) {
  const countBy = (arr, getKey) => {
    const map = new Map();
    for (const item of arr) {
      const k = getKey(item);
      if (k === undefined || k === null || k === '') continue;
      map.set(k, (map.get(k) || 0) + 1);
    }
    return [...map.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => (typeof a.value === 'number' ? a.value - b.value : String(a.value).localeCompare(String(b.value))));
  };

  const portsMap = new Map();
  for (const l of allAvailableLaptops) {
    for (const p of l.ports_features) {
      portsMap.set(p, (portsMap.get(p) || 0) + 1);
    }
  }

  const shopsMap = new Map();
  for (const l of allAvailableLaptops) {
    if (!l.shop) continue;
    const prev = shopsMap.get(l.shop.id) || {
      id: l.shop.id,
      shop_name: l.shop.shop_name,
      city: l.shop.city,
      count: 0
    };
    prev.count += 1;
    shopsMap.set(l.shop.id, prev);
  }

  return {
    brands: countBy(allAvailableLaptops, (l) => l.brand),
    categories: countBy(allAvailableLaptops, (l) => l.category),
    rams: countBy(allAvailableLaptops, (l) => l.ram_gb),
    ramTypes: countBy(allAvailableLaptops, (l) => l.ram_type),
    storages: countBy(allAvailableLaptops, (l) => l.storage_gb),
    storageTypes: countBy(allAvailableLaptops, (l) => l.storage_type),
    oses: countBy(allAvailableLaptops, (l) => l.os),
    processorBrands: countBy(allAvailableLaptops, (l) => l.processor_brand),
    processorTiers: countBy(allAvailableLaptops, (l) => l.processor_tier),
    graphicsTypes: countBy(allAvailableLaptops, (l) => l.graphics_type),
    resolutionTiers: countBy(allAvailableLaptops, (l) => l.display_resolution_tier),
    panelTypes: countBy(allAvailableLaptops, (l) => l.panel_type),
    refreshRates: countBy(allAvailableLaptops, (l) => l.refresh_rate_hz),
    conditions: countBy(allAvailableLaptops, (l) => l.condition),
    cities: countBy(allAvailableLaptops, (l) => l.shop?.city),
    shops: [...shopsMap.values()].sort((a, b) => a.shop_name.localeCompare(b.shop_name)),
    ports: [...portsMap.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count)
  };
}

function parseFilterParams(sp, includeOutOfStock = false) {
  const numOrNull = (val) => {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  };
  const boolOrNull = (val) => {
    if (val === '1' || val === 'true') return true;
    if (val === '0' || val === 'false') return false;
    return null;
  };

  return {
    q: (sp.get('q') || '').trim(),
    brands: parseListParam(sp, 'brand'),
    categories: parseListParam(sp, 'category'),
    minPrice: numOrNull(sp.get('minPrice')),
    maxPrice: numOrNull(sp.get('maxPrice')),
    rams: parseListParam(sp, 'ram').map(Number).filter(Number.isFinite),
    ramTypes: parseListParam(sp, 'ramType'),
    storages: parseListParam(sp, 'storage').map(Number).filter(Number.isFinite),
    storageTypes: parseListParam(sp, 'storageType'),
    oses: parseListParam(sp, 'os'),
    processorBrands: parseListParam(sp, 'processorBrand'),
    processorTiers: parseListParam(sp, 'processorTier'),
    graphicsTypes: parseListParam(sp, 'graphicsType'),
    gpus: parseListParam(sp, 'gpu'),
    displaySizes: parseListParam(sp, 'displaySize'),
    resolutionTiers: parseListParam(sp, 'resolutionTier'),
    panelTypes: parseListParam(sp, 'panelType'),
    refreshRates: parseListParam(sp, 'refreshRate').map(Number).filter(Number.isFinite),
    touchscreen: boolOrNull(sp.get('touchscreen')),
    antiGlare: boolOrNull(sp.get('antiGlare')),
    weightBrackets: parseListParam(sp, 'weightBracket'),
    maxWeight: numOrNull(sp.get('maxWeight')),
    batteryBrackets: parseListParam(sp, 'batteryBracket'),
    minBattery: numOrNull(sp.get('minBattery')),
    ports: parseListParam(sp, 'ports'),
    conditions: parseListParam(sp, 'condition'),
    minRating: numOrNull(sp.get('minRating')),
    onSale: sp.get('onSale') === '1',
    shopIds: parseListParam(sp, 'shopId').map(Number).filter(Number.isFinite),
    cities: parseListParam(sp, 'city'),
    includeOutOfStock
  };
}

function sortLaptopsList(list, sort) {
  const copy = [...list];
  copy.sort((a, b) => {
    switch (sort) {
      case 'price_asc':
        return a.price - b.price;
      case 'price_desc':
        return b.price - a.price;
      case 'weight_asc':
        return a.weight_kg - b.weight_kg;
      case 'battery_desc':
        return b.battery_life_hours - a.battery_life_hours;
      case 'ram_desc':
        return b.ram_gb - a.ram_gb;
      case 'rating_desc':
        return b.rating - a.rating;
      case 'stock_asc':
        return a.stock_qty - b.stock_qty;
      default:
        return 0;
    }
  });
  return copy;
}

function groupProductsAcrossShops(listings, sort) {
  const groups = new Map();
  for (const item of listings) {
    const key = [
      item.brand.toLowerCase(),
      item.model_name.toLowerCase().trim(),
      item.ram_gb,
      item.storage_gb,
      item.os.toLowerCase()
    ].join('::');

    if (!groups.has(key)) {
      groups.set(key, {
        group_key: key,
        primary: item,
        lowest_price: item.price,
        highest_price: item.price,
        total_stock_qty: item.is_out_of_stock ? 0 : item.stock_qty,
        in_stock_shop_count: item.is_out_of_stock ? 0 : 1,
        available_shops: []
      });
    }

    const g = groups.get(key);
    if (item.price < g.lowest_price) {
      g.lowest_price = item.price;
      g.primary = item;
    }
    if (item.price > g.highest_price) {
      g.highest_price = item.price;
    }
    if (!item.is_out_of_stock) {
      g.total_stock_qty += item.stock_qty;
      g.in_stock_shop_count += g.available_shops.some((s) => s.shop_id === item.shop_id) ? 0 : 1;
    }
    g.available_shops.push({
      laptop_id: item.id,
      shop_id: item.shop_id,
      shop_name: item.shop.shop_name,
      city: item.shop.city,
      address: item.shop.address,
      phone: item.shop.phone,
      price: item.price,
      mrp: item.mrp,
      stock_qty: item.stock_qty,
      is_out_of_stock: item.is_out_of_stock,
      color: item.color,
      condition: item.condition,
      warranty_months: item.warranty_months
    });
  }

  // Deduplicate in_stock_shop_count cleanly and sort shop offers cheapest first
  const result = [...groups.values()].map((g) => {
    g.available_shops.sort((a, b) => {
      if (a.is_out_of_stock !== b.is_out_of_stock) return a.is_out_of_stock ? 1 : -1;
      return a.price - b.price;
    });
    g.in_stock_shop_count = g.available_shops.filter((s) => !s.is_out_of_stock).length;
    return g;
  });

  result.sort((a, b) => {
    switch (sort) {
      case 'price_asc':
        return a.lowest_price - b.lowest_price;
      case 'price_desc':
        return b.lowest_price - a.lowest_price;
      case 'weight_asc':
        return a.primary.weight_kg - b.primary.weight_kg;
      case 'battery_desc':
        return b.primary.battery_life_hours - a.primary.battery_life_hours;
      case 'ram_desc':
        return b.primary.ram_gb - a.primary.ram_gb;
      case 'rating_desc':
        return b.primary.rating - a.primary.rating;
      default:
        return b.in_stock_shop_count - a.in_stock_shop_count || b.primary.rating - a.primary.rating;
    }
  });

  return result;
}

export function createRequestHandler(db, publicDir = path.resolve('public')) {
  function getSessionContext(req) {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) return null;

    const row = db
      .prepare(
        `
        SELECT s.token, s.expires_at, u.id AS user_id, u.role, u.email, u.full_name, u.phone
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ? AND datetime(s.expires_at) > datetime('now')
      `
      )
      .get(token);

    if (!row) return null;

    let shop = null;
    if (row.role === 'business') {
      shop = db
        .prepare('SELECT id, shop_name, city, address, phone, description, verified FROM shops WHERE owner_user_id = ?')
        .get(row.user_id);
    }

    return {
      token: row.token,
      user: {
        id: row.user_id,
        role: row.role,
        email: row.email,
        full_name: row.full_name,
        phone: row.phone
      },
      shop
    };
  }

  return async function handleRequest(req, res) {
    try {
      const url = new URL(req.url, 'http://localhost');
      const pathname = url.pathname;

      // --- API Routes ---
      if (pathname.startsWith('/api/')) {
        if (pathname === '/api/health' && req.method === 'GET') {
          return sendJson(res, 200, { ok: true });
        }

        if (pathname === '/api/demo-accounts' && req.method === 'GET') {
          const shops = db
            .prepare(
              `
              SELECT u.email, u.full_name, s.shop_name, s.city
              FROM users u
              JOIN shops s ON s.owner_user_id = u.id
              WHERE u.role = 'business'
              ORDER BY s.id ASC
            `
            )
            .all();
          const customer = db
            .prepare("SELECT email, full_name FROM users WHERE role = 'customer' ORDER BY id ASC LIMIT 1")
            .get();
          return sendJson(res, 200, { customer, shops });
        }

        if (pathname === '/api/auth/register' && req.method === 'POST') {
          const body = await parseBody(req);
          const role = body.role === 'business' ? 'business' : body.role === 'customer' ? 'customer' : null;
          if (!role) return sendJson(res, 400, { error: 'Role must be customer or business.' });

          const email = String(body.email || '').trim().toLowerCase();
          const password = String(body.password || '');
          const fullName = String(body.fullName || '').trim();
          const phone = String(body.phone || '').trim();

          if (!email || !email.includes('@')) return sendJson(res, 400, { error: 'Valid email is required.' });
          if (password.length < 6) return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
          if (!fullName) return sendJson(res, 400, { error: 'Full name is required.' });

          if (role === 'business') {
            if (!String(body.shopName || '').trim()) return sendJson(res, 400, { error: 'Shop name is required.' });
            if (!String(body.city || '').trim()) return sendJson(res, 400, { error: 'Shop city is required.' });
            if (!String(body.address || '').trim()) return sendJson(res, 400, { error: 'Shop address is required.' });
            if (!phone) return sendJson(res, 400, { error: 'Shop phone is required.' });
          }

          const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
          if (existing) return sendJson(res, 409, { error: 'An account with this email already exists.' });

          const passwordHash = hashPassword(password);
          const token = generateSessionToken();

          db.exec('BEGIN');
          try {
            const userRes = db
              .prepare('INSERT INTO users (role, email, password_hash, full_name, phone) VALUES (?, ?, ?, ?, ?)')
              .run(role, email, passwordHash, fullName, phone);
            const userId = Number(userRes.lastInsertRowid);

            let shop = null;
            if (role === 'business') {
              const shopRes = db
                .prepare(
                  'INSERT INTO shops (owner_user_id, shop_name, city, address, phone, description) VALUES (?, ?, ?, ?, ?, ?)'
                )
                .run(
                  userId,
                  String(body.shopName).trim(),
                  String(body.city).trim(),
                  String(body.address).trim(),
                  phone,
                  String(body.description || '').trim()
                );
              shop = db
                .prepare('SELECT id, shop_name, city, address, phone, description, verified FROM shops WHERE id = ?')
                .get(shopRes.lastInsertRowid);
            }

            db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+7 days'))").run(
              token,
              userId
            );
            db.exec('COMMIT');

            return sendJson(res, 201, {
              token,
              user: { id: userId, role, email, full_name: fullName, phone },
              shop
            });
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }

        if (pathname === '/api/auth/login' && req.method === 'POST') {
          const body = await parseBody(req);
          const email = String(body.email || '').trim().toLowerCase();
          const password = String(body.password || '');
          const expectedRole = body.expectedRole;

          if (!email || !password) {
            return sendJson(res, 400, { error: 'Email and password are required.' });
          }

          const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
          if (!user || !verifyPassword(password, user.password_hash)) {
            return sendJson(res, 401, { error: 'Invalid email or password.' });
          }

          if (expectedRole && user.role !== expectedRole) {
            const targetPortal = user.role === 'business' ? 'Business (Shopkeeper) Login' : 'Customer Login';
            return sendJson(res, 403, {
              error: `This email belongs to a ${user.role} account. Please switch to ${targetPortal}.`
            });
          }

          const token = generateSessionToken();
          db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+7 days'))").run(
            token,
            user.id
          );

          let shop = null;
          if (user.role === 'business') {
            shop = db
              .prepare('SELECT id, shop_name, city, address, phone, description, verified FROM shops WHERE owner_user_id = ?')
              .get(user.id);
          }

          return sendJson(res, 200, {
            token,
            user: {
              id: user.id,
              role: user.role,
              email: user.email,
              full_name: user.full_name,
              phone: user.phone
            },
            shop
          });
        }

        if (pathname === '/api/auth/logout' && req.method === 'POST') {
          const authHeader = req.headers.authorization || '';
          const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
          if (token) {
            db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
          }
          return sendJson(res, 200, { ok: true });
        }

        if (pathname === '/api/auth/me' && req.method === 'GET') {
          const ctx = getSessionContext(req);
          if (!ctx) return sendJson(res, 401, { error: 'Unauthorized' });
          return sendJson(res, 200, { user: ctx.user, shop: ctx.shop });
        }

        // --- Business (Shopkeeper) Routes ---
        if (pathname.startsWith('/api/business/')) {
          const ctx = getSessionContext(req);
          if (!ctx) return sendJson(res, 401, { error: 'Please log in first.' });
          if (ctx.user.role !== 'business' || !ctx.shop) {
            return sendJson(res, 403, { error: 'Business (Shopkeeper) login required.' });
          }

          if (pathname === '/api/business/shop' && req.method === 'PUT') {
            const body = await parseBody(req);
            const shopName = String(body.shop_name || '').trim();
            const city = String(body.city || '').trim();
            const address = String(body.address || '').trim();
            const phone = String(body.phone || '').trim();
            const description = String(body.description || '').trim();

            if (!shopName || !city || !address || !phone) {
              return sendJson(res, 400, { error: 'Shop name, city, address, and phone are required.' });
            }

            db.prepare(
              'UPDATE shops SET shop_name = ?, city = ?, address = ?, phone = ?, description = ? WHERE id = ?'
            ).run(shopName, city, address, phone, description, ctx.shop.id);

            const updated = db
              .prepare('SELECT id, shop_name, city, address, phone, description, verified FROM shops WHERE id = ?')
              .get(ctx.shop.id);
            return sendJson(res, 200, { shop: updated });
          }

          if (pathname === '/api/business/laptops' && req.method === 'GET') {
            const sp = url.searchParams;
            const statusFilter = sp.get('status') || 'all';
            const sort = sp.get('sort') || 'featured';
            const filterParams = parseFilterParams(sp, true);

            const rows = db
              .prepare(
                `
                SELECT l.*, s.shop_name, s.city AS shop_city, s.address AS shop_address, s.phone AS shop_phone, s.verified AS shop_verified
                FROM laptops l
                JOIN shops s ON s.id = l.shop_id
                WHERE l.shop_id = ?
                ORDER BY l.updated_at DESC, l.id DESC
              `
              )
              .all(ctx.shop.id);

            const allFormatted = rows.map(formatLaptopRow);
            const pendingResRow = db
              .prepare("SELECT COUNT(*) AS count FROM reservations WHERE shop_id = ? AND status IN ('Pending', 'Ready for Pickup')")
              .get(ctx.shop.id);

            const summary = {
              total: allFormatted.length,
              inStock: allFormatted.filter((l) => !l.is_out_of_stock).length,
              outOfStock: allFormatted.filter((l) => l.is_out_of_stock).length,
              lowStock: allFormatted.filter((l) => !l.is_out_of_stock && l.stock_qty <= 3).length,
              totalUnits: allFormatted.reduce((acc, l) => acc + l.stock_qty, 0),
              inventoryValue: allFormatted.reduce((acc, l) => acc + (l.is_out_of_stock ? 0 : l.price * l.stock_qty), 0),
              pendingReservations: Number(pendingResRow?.count || 0)
            };

            const statusFiltered = allFormatted.filter((l) => {
              if (statusFilter === 'in_stock' && l.is_out_of_stock) return false;
              if (statusFilter === 'out_of_stock' && !l.is_out_of_stock) return false;
              if (statusFilter === 'low_stock' && (l.is_out_of_stock || l.stock_qty > 3)) return false;
              return true;
            });

            const matched = statusFiltered.filter((l) => matchesCustomerFilters(l, filterParams));
            const sorted = sortLaptopsList(matched, sort);

            return sendJson(res, 200, {
              shop: ctx.shop,
              summary,
              facets: buildFacets(allFormatted),
              laptops: sorted
            });
          }

          if (pathname === '/api/business/reservations' && req.method === 'GET') {
            const rows = db
              .prepare(
                `
                SELECT r.*, u.full_name AS customer_name, u.email AS customer_email, u.phone AS customer_phone,
                       l.brand, l.model_name, l.price, l.sku, l.stock_qty, l.is_out_of_stock
                FROM reservations r
                JOIN users u ON u.id = r.customer_user_id
                JOIN laptops l ON l.id = r.laptop_id
                WHERE r.shop_id = ?
                ORDER BY r.created_at DESC, r.id DESC
              `
              )
              .all(ctx.shop.id);
            return sendJson(res, 200, { reservations: rows });
          }

          const bizResMatch = pathname.match(/^\/api\/business\/reservations\/(\d+)$/);
          if (bizResMatch && req.method === 'PATCH') {
            const resId = Number(bizResMatch[1]);
            const body = await parseBody(req);
            const allowed = new Set(['Pending', 'Ready for Pickup', 'Completed', 'Cancelled']);
            if (!allowed.has(body.status)) {
              return sendJson(res, 400, { error: 'Invalid reservation status.' });
            }
            const updated = db
              .prepare("UPDATE reservations SET status = ?, updated_at = datetime('now') WHERE id = ? AND shop_id = ?")
              .run(body.status, resId, ctx.shop.id);
            if (updated.changes === 0) {
              return sendJson(res, 404, { error: 'Reservation not found in your shop.' });
            }
            const row = db.prepare('SELECT * FROM reservations WHERE id = ?').get(resId);
            return sendJson(res, 200, { reservation: row });
          }

          if (pathname === '/api/business/laptops' && req.method === 'POST') {
            const body = await parseBody(req);
            const validated = validateLaptopPayload(body);
            if (typeof validated === 'string') {
              return sendJson(res, 400, { error: validated });
            }
            const d = validated.value;

            const result = db
              .prepare(
                `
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
              `
              )
              .run(
                ctx.shop.id,
                d.sku,
                d.brand,
                d.model_name,
                d.category,
                d.price,
                d.mrp,
                d.stock_qty,
                d.is_out_of_stock,
                d.processor_brand,
                d.processor_tier,
                d.processor_model,
                d.ram_gb,
                d.ram_type,
                d.storage_gb,
                d.storage_type,
                d.display_size_inch,
                d.display_resolution,
                d.display_resolution_tier,
                d.panel_type,
                d.refresh_rate_hz,
                d.touchscreen,
                d.anti_glare,
                d.graphics_type,
                d.gpu_model,
                d.os,
                d.weight_kg,
                d.battery_life_hours,
                d.battery_wh,
                d.color,
                d.ports_features,
                d.warranty_months,
                d.condition,
                d.rating,
                d.review_count,
                d.description,
                d.image_url
              );

            const created = db
              .prepare(
                `
                SELECT l.*, s.shop_name, s.city AS shop_city, s.address AS shop_address, s.phone AS shop_phone, s.verified AS shop_verified
                FROM laptops l JOIN shops s ON s.id = l.shop_id
                WHERE l.id = ?
              `
              )
              .get(result.lastInsertRowid);

            return sendJson(res, 201, { laptop: formatLaptopRow(created) });
          }

          const stockMatch = pathname.match(/^\/api\/business\/laptops\/(\d+)\/stock$/);
          if (stockMatch && req.method === 'PATCH') {
            const laptopId = Number(stockMatch[1]);
            const existing = db
              .prepare('SELECT id FROM laptops WHERE id = ? AND shop_id = ?')
              .get(laptopId, ctx.shop.id);
            if (!existing) {
              return sendJson(res, 404, { error: 'Laptop not found in your shop.' });
            }

            const body = await parseBody(req);
            const rawQty = Number(body.stock_qty ?? 0);
            if (!Number.isFinite(rawQty) || rawQty < 0) {
              return sendJson(res, 400, { error: 'Stock quantity cannot be negative.' });
            }
            const isOut = Boolean(body.is_out_of_stock) || Math.floor(rawQty) <= 0;
            const qty = isOut ? 0 : Math.floor(rawQty);

            db.prepare(
              "UPDATE laptops SET stock_qty = ?, is_out_of_stock = ?, updated_at = datetime('now') WHERE id = ? AND shop_id = ?"
            ).run(qty, isOut ? 1 : 0, laptopId, ctx.shop.id);

            const updated = db
              .prepare(
                `
                SELECT l.*, s.shop_name, s.city AS shop_city, s.address AS shop_address, s.phone AS shop_phone, s.verified AS shop_verified
                FROM laptops l JOIN shops s ON s.id = l.shop_id
                WHERE l.id = ?
              `
              )
              .get(laptopId);
            return sendJson(res, 200, { laptop: formatLaptopRow(updated) });
          }

          const itemMatch = pathname.match(/^\/api\/business\/laptops\/(\d+)$/);
          if (itemMatch && req.method === 'PUT') {
            const laptopId = Number(itemMatch[1]);
            const existing = db
              .prepare('SELECT id FROM laptops WHERE id = ? AND shop_id = ?')
              .get(laptopId, ctx.shop.id);
            if (!existing) {
              return sendJson(res, 404, { error: 'Laptop not found in your shop.' });
            }

            const body = await parseBody(req);
            const validated = validateLaptopPayload(body);
            if (typeof validated === 'string') {
              return sendJson(res, 400, { error: validated });
            }
            const d = validated.value;

            db.prepare(
              `
              UPDATE laptops SET
                sku = ?, brand = ?, model_name = ?, category = ?, price = ?, mrp = ?,
                stock_qty = ?, is_out_of_stock = ?, processor_brand = ?, processor_tier = ?,
                processor_model = ?, ram_gb = ?, ram_type = ?, storage_gb = ?, storage_type = ?,
                display_size_inch = ?, display_resolution = ?, display_resolution_tier = ?,
                panel_type = ?, refresh_rate_hz = ?, touchscreen = ?, anti_glare = ?,
                graphics_type = ?, gpu_model = ?, os = ?, weight_kg = ?, battery_life_hours = ?,
                battery_wh = ?, color = ?, ports_features = ?, warranty_months = ?, condition = ?,
                description = ?, image_url = ?, updated_at = datetime('now')
              WHERE id = ? AND shop_id = ?
            `
            ).run(
              d.sku,
              d.brand,
              d.model_name,
              d.category,
              d.price,
              d.mrp,
              d.stock_qty,
              d.is_out_of_stock,
              d.processor_brand,
              d.processor_tier,
              d.processor_model,
              d.ram_gb,
              d.ram_type,
              d.storage_gb,
              d.storage_type,
              d.display_size_inch,
              d.display_resolution,
              d.display_resolution_tier,
              d.panel_type,
              d.refresh_rate_hz,
              d.touchscreen,
              d.anti_glare,
              d.graphics_type,
              d.gpu_model,
              d.os,
              d.weight_kg,
              d.battery_life_hours,
              d.battery_wh,
              d.color,
              d.ports_features,
              d.warranty_months,
              d.condition,
              d.description,
              d.image_url,
              laptopId,
              ctx.shop.id
            );

            const updated = db
              .prepare(
                `
                SELECT l.*, s.shop_name, s.city AS shop_city, s.address AS shop_address, s.phone AS shop_phone, s.verified AS shop_verified
                FROM laptops l JOIN shops s ON s.id = l.shop_id
                WHERE l.id = ?
              `
              )
              .get(laptopId);
            return sendJson(res, 200, { laptop: formatLaptopRow(updated) });
          }

          if (itemMatch && req.method === 'DELETE') {
            const laptopId = Number(itemMatch[1]);
            const result = db
              .prepare('DELETE FROM laptops WHERE id = ? AND shop_id = ?')
              .run(laptopId, ctx.shop.id);
            if (result.changes === 0) {
              return sendJson(res, 404, { error: 'Laptop not found in your shop.' });
            }
            return sendJson(res, 200, { ok: true });
          }

          return sendJson(res, 404, { error: 'Business endpoint not found.' });
        }

        // --- Customer Marketplace Routes ---
        if (pathname.startsWith('/api/customer/')) {
          const ctx = getSessionContext(req);
          if (!ctx) return sendJson(res, 401, { error: 'Please log in first.' });
          if (ctx.user.role !== 'customer') {
            return sendJson(res, 403, { error: 'Customer login required to browse the customer marketplace.' });
          }

          if (pathname === '/api/customer/laptops' && req.method === 'GET') {
            const sp = url.searchParams;
            const includeOutOfStock = sp.get('includeOutOfStock') === '1';

            const rows = db
              .prepare(
                `
                SELECT l.*, s.shop_name, s.city AS shop_city, s.address AS shop_address, s.phone AS shop_phone, s.verified AS shop_verified
                FROM laptops l
                JOIN shops s ON s.id = l.shop_id
                ORDER BY l.price ASC, l.id ASC
              `
              )
              .all();

            const allLaptops = rows.map(formatLaptopRow);
            const availablePool = includeOutOfStock
              ? allLaptops
              : allLaptops.filter((l) => !l.is_out_of_stock);

            const filterParams = parseFilterParams(sp, includeOutOfStock);

            const matchedListings = availablePool.filter((l) => matchesCustomerFilters(l, filterParams));
            const sort = sp.get('sort') || 'featured';
            const products = groupProductsAcrossShops(matchedListings, sort);

            return sendJson(res, 200, {
              totalMatchingListings: matchedListings.length,
              totalMatchingModels: products.length,
              totalShopsRepresented: new Set(matchedListings.map((l) => l.shop_id)).size,
              facets: buildFacets(availablePool),
              products,
              listings: matchedListings
            });
          }

          if (pathname === '/api/customer/reservations' && req.method === 'GET') {
            const rows = db
              .prepare(
                `
                SELECT r.*, s.shop_name, s.city AS shop_city, s.address AS shop_address, s.phone AS shop_phone,
                       l.brand, l.model_name, l.price, l.color, l.ram_gb, l.storage_gb, l.os
                FROM reservations r
                JOIN shops s ON s.id = r.shop_id
                JOIN laptops l ON l.id = r.laptop_id
                WHERE r.customer_user_id = ?
                ORDER BY r.created_at DESC, r.id DESC
              `
              )
              .all(ctx.user.id);
            return sendJson(res, 200, { reservations: rows });
          }

          if (pathname === '/api/customer/reservations' && req.method === 'POST') {
            const body = await parseBody(req);
            const laptopId = Number(body.laptop_id);
            const quantity = Math.max(1, Math.min(10, Math.round(Number(body.quantity || 1))));
            const note = String(body.customer_note || '').trim();

            const laptop = db
              .prepare('SELECT id, shop_id, stock_qty, is_out_of_stock FROM laptops WHERE id = ?')
              .get(laptopId);
            if (!laptop) return sendJson(res, 404, { error: 'Laptop listing not found.' });
            if (laptop.is_out_of_stock || laptop.stock_qty <= 0) {
              return sendJson(res, 400, { error: 'This laptop is currently out of stock at this shop.' });
            }
            if (quantity > laptop.stock_qty) {
              return sendJson(res, 400, { error: `Only ${laptop.stock_qty} unit(s) available at this shop.` });
            }

            const result = db
              .prepare(
                'INSERT INTO reservations (customer_user_id, shop_id, laptop_id, quantity, status, customer_note) VALUES (?, ?, ?, ?, ?, ?)'
              )
              .run(ctx.user.id, laptop.shop_id, laptop.id, quantity, 'Pending', note);

            const created = db.prepare('SELECT * FROM reservations WHERE id = ?').get(result.lastInsertRowid);
            return sendJson(res, 201, { reservation: created });
          }

          return sendJson(res, 404, { error: 'Customer endpoint not found.' });
        }

        return sendJson(res, 404, { error: 'API route not found.' });
      }

      // --- Static Files ---
      const safePath = pathname === '/' ? '/index.html' : pathname;
      const resolvedPath = path.resolve(publicDir, `.${safePath}`);
      if (!resolvedPath.startsWith(path.resolve(publicDir))) {
        res.writeHead(403);
        return res.end('Forbidden');
      }

      if (fs.existsSync(resolvedPath) && fs.statSync(resolvedPath).isFile()) {
        const ext = path.extname(resolvedPath);
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': contentType });
        return fs.createReadStream(resolvedPath).pipe(res);
      }

      // Fallback SPA entry
      const indexFile = path.join(publicDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return fs.createReadStream(indexFile).pipe(res);
      }

      res.writeHead(404);
      res.end('Not found');
    } catch (err) {
      console.error(err);
      sendJson(res, 500, { error: err.message || 'Internal server error' });
    }
  };
}
