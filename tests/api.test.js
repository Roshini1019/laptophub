import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { createDatabase } from '../src/db.js';
import { createRequestHandler } from '../src/app.js';

function startTestServer() {
  const db = createDatabase(':memory:');
  const handler = createRequestHandler(db, path.resolve('public'));
  const server = http.createServer(handler);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        db,
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`
      });
    });
  });
}

async function reqJson(baseUrl, pathStr, options = {}) {
  const res = await fetch(`${baseUrl}${pathStr}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

test('Dual login portal enforces roles and keeps shopkeeper inventories isolated', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // Customer cannot log into Business portal
    const wrongRole1 = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'customer@laptophub.com',
        password: 'Demo@123',
        expectedRole: 'business'
      })
    });
    assert.equal(wrongRole1.status, 403);

    // Business shopkeeper cannot log into Customer portal
    const wrongRole2 = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'apex@laptophub.com',
        password: 'Demo@123',
        expectedRole: 'customer'
      })
    });
    assert.equal(wrongRole2.status, 403);

    // Apex shopkeeper login
    const apexLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'apex@laptophub.com',
        password: 'Demo@123',
        expectedRole: 'business'
      })
    });
    assert.equal(apexLogin.status, 200);
    assert.equal(apexLogin.body.shop.shop_name, 'Apex Tech Store');

    // Pixel shopkeeper login
    const pixelLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'pixel@laptophub.com',
        password: 'Demo@123',
        expectedRole: 'business'
      })
    });
    assert.equal(pixelLogin.status, 200);
    assert.equal(pixelLogin.body.shop.shop_name, 'Pixel Gaming & Creator Hub');

    // Apex sees only Apex laptops (4 seeded)
    const apexInv = await reqJson(baseUrl, '/api/business/laptops', {
      headers: { Authorization: `Bearer ${apexLogin.body.token}` }
    });
    assert.equal(apexInv.status, 200);
    assert.equal(apexInv.body.summary.total, 4);
    assert.ok(apexInv.body.laptops.every((l) => l.shop_id === apexLogin.body.shop.id));

    // Pixel sees only Pixel laptops (5 seeded)
    const pixelInv = await reqJson(baseUrl, '/api/business/laptops', {
      headers: { Authorization: `Bearer ${pixelLogin.body.token}` }
    });
    assert.equal(pixelInv.status, 200);
    assert.equal(pixelInv.body.summary.total, 5);
    assert.ok(pixelInv.body.laptops.every((l) => l.shop_id === pixelLogin.body.shop.id));

    // Apex cannot modify or delete Pixel's laptop
    const pixelLaptopId = pixelInv.body.laptops[0].id;
    const crossUpdate = await reqJson(baseUrl, `/api/business/laptops/${pixelLaptopId}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${apexLogin.body.token}` },
      body: JSON.stringify({ stock_qty: 0, is_out_of_stock: true })
    });
    assert.equal(crossUpdate.status, 404);
  } finally {
    server.close();
  }
});

test('Shopkeeper registration, adding laptop, and out-of-stock toggle reflect in customer view', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // Register a brand new shopkeeper
    const bizReg = await reqJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        role: 'business',
        email: 'nova@laptophub.com',
        password: 'Password123',
        fullName: 'Sam Rivera',
        phone: '+1-555-9000',
        shopName: 'Nova Boutique Laptops',
        city: 'Austin',
        address: '99 Congress Ave'
      })
    });
    assert.equal(bizReg.status, 201);
    assert.equal(bizReg.body.shop.shop_name, 'Nova Boutique Laptops');

    // New shop starts with 0 laptops
    const emptyInv = await reqJson(baseUrl, '/api/business/laptops', {
      headers: { Authorization: `Bearer ${bizReg.body.token}` }
    });
    assert.equal(emptyInv.body.summary.total, 0);

    // Add a unique laptop to Nova Boutique Laptops
    const added = await reqJson(baseUrl, '/api/business/laptops', {
      method: 'POST',
      headers: { Authorization: `Bearer ${bizReg.body.token}` },
      body: JSON.stringify({
        brand: 'Lenovo',
        model_name: 'Yoga Slim 7x Snapdragon',
        category: 'Ultrabook',
        price: 1149,
        mrp: 1299,
        stock_qty: 3,
        is_out_of_stock: false,
        processor_brand: 'Qualcomm',
        processor_tier: 'Snapdragon X Elite',
        processor_model: 'Snapdragon X Elite X1E-78-100',
        ram_gb: 16,
        ram_type: 'LPDDR5X',
        storage_gb: 1024,
        storage_type: 'NVMe PCIe 4.0 SSD',
        display_size_inch: 14.5,
        display_resolution: '3K OLED Touch (2944x1840)',
        display_resolution_tier: '2K / QHD',
        panel_type: 'OLED',
        refresh_rate_hz: 90,
        touchscreen: true,
        anti_glare: false,
        graphics_type: 'Integrated',
        gpu_model: 'Qualcomm Adreno GPU',
        os: 'Windows 11 Home',
        weight_kg: 1.28,
        battery_life_hours: 17.5,
        ports_features: ['USB-C', 'Wi-Fi 7', 'Backlit Keyboard']
      })
    });
    assert.equal(added.status, 201);
    const createdId = added.body.laptop.id;

    // Customer logs in and searches for Yoga Slim 7x
    const custLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'customer@laptophub.com',
        password: 'Demo@123',
        expectedRole: 'customer'
      })
    });
    assert.equal(custLogin.status, 200);

    const search1 = await reqJson(baseUrl, '/api/customer/laptops?q=Yoga%20Slim%207x', {
      headers: { Authorization: `Bearer ${custLogin.body.token}` }
    });
    assert.equal(search1.status, 200);
    assert.equal(search1.body.totalMatchingModels, 1);
    assert.equal(search1.body.products[0].in_stock_shop_count, 1);
    assert.equal(search1.body.products[0].available_shops[0].shop_name, 'Nova Boutique Laptops');
    assert.equal(search1.body.products[0].available_shops[0].stock_qty, 3);

    // Shopkeeper marks laptop Out of Stock
    const markOos = await reqJson(baseUrl, `/api/business/laptops/${createdId}/stock`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${bizReg.body.token}` },
      body: JSON.stringify({ stock_qty: 0, is_out_of_stock: true })
    });
    assert.equal(markOos.status, 200);
    assert.equal(markOos.body.laptop.is_out_of_stock, true);

    // Customer default search no longer shows out-of-stock laptop
    const search2 = await reqJson(baseUrl, '/api/customer/laptops?q=Yoga%20Slim%207x', {
      headers: { Authorization: `Bearer ${custLogin.body.token}` }
    });
    assert.equal(search2.body.totalMatchingModels, 0);

    // Including out-of-stock shows it marked out of stock
    const search3 = await reqJson(baseUrl, '/api/customer/laptops?q=Yoga%20Slim%207x&includeOutOfStock=1', {
      headers: { Authorization: `Bearer ${custLogin.body.token}` }
    });
    assert.equal(search3.body.totalMatchingModels, 1);
    assert.equal(search3.body.products[0].available_shops[0].is_out_of_stock, true);
  } finally {
    server.close();
  }
});

test('Customer Amazon-style filters narrow results and show single-shop and multi-shop availability', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const custLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'customer@laptophub.com',
        password: 'Demo@123',
        expectedRole: 'customer'
      })
    });
    const headers = { Authorization: `Bearer ${custLogin.body.token}` };

    // 1. Multi-shop match: Apple macOS 16GB 512GB -> carried by 2 shops
    const mbaRes = await reqJson(
      baseUrl,
      '/api/customer/laptops?brand=Apple&ram=16&storage=512&os=macOS',
      { headers }
    );
    assert.equal(mbaRes.status, 200);
    assert.equal(mbaRes.body.totalMatchingModels, 1);
    assert.equal(mbaRes.body.products[0].in_stock_shop_count, 2);
    const shopNames = mbaRes.body.products[0].available_shops.map((s) => s.shop_name).sort();
    assert.deepEqual(shopNames, ['Apex Tech Store', 'Pixel Gaming & Creator Hub']);

    // 2. Single-shop match ("even if 1 shop it will show"): Ubuntu Linux + ultra-light < 1.2 kg + 12+ hrs battery
    const linuxRes = await reqJson(
      baseUrl,
      '/api/customer/laptops?os=Ubuntu%20Linux&weightBracket=under-1.2&batteryBracket=12-plus&ram=32&storage=1024',
      { headers }
    );
    assert.equal(linuxRes.status, 200);
    assert.equal(linuxRes.body.totalMatchingModels, 1);
    assert.equal(linuxRes.body.products[0].primary.model_name, 'ThinkPad X1 Carbon Gen 12');
    assert.equal(linuxRes.body.products[0].in_stock_shop_count, 1);
    assert.equal(linuxRes.body.products[0].available_shops[0].shop_name, 'ThinkPro Enterprise Systems');

    // 3. Cost range + GPU + OLED + 240Hz filter
    const gamingRes = await reqJson(
      baseUrl,
      '/api/customer/laptops?minPrice=1800&maxPrice=2100&gpu=RTX%204070&panelType=OLED&refreshRate=240&ports=Thunderbolt%204,HDMI%202.1',
      { headers }
    );
    assert.equal(gamingRes.status, 200);
    assert.equal(gamingRes.body.totalMatchingModels, 1);
    assert.equal(gamingRes.body.products[0].primary.model_name, 'ROG Zephyrus G16 OLED');
    assert.equal(gamingRes.body.products[0].available_shops[0].shop_name, 'Pixel Gaming & Creator Hub');

    // 4. Budget range + ChromeOS
    const chromeRes = await reqJson(
      baseUrl,
      '/api/customer/laptops?maxPrice=450&os=ChromeOS',
      { headers }
    );
    assert.equal(chromeRes.status, 200);
    assert.equal(chromeRes.body.totalMatchingModels, 1);
    assert.equal(chromeRes.body.products[0].available_shops[0].shop_name, 'Campus Value Computers');
  } finally {
    server.close();
  }
});

test('Shopkeeper receives full Amazon-style filters & facets scoped to their own shop', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const pixelLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'pixel@laptophub.com',
        password: 'Demo@123',
        expectedRole: 'business'
      })
    });
    const headers = { Authorization: `Bearer ${pixelLogin.body.token}` };

    // Filter Pixel shop by OLED + Dedicated GPU + price >= 1800
    const filtered = await reqJson(
      baseUrl,
      '/api/business/laptops?panelType=OLED&graphicsType=Dedicated&minPrice=1800',
      { headers }
    );
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.laptops.length, 1);
    assert.equal(filtered.body.laptops[0].model_name, 'ROG Zephyrus G16 OLED');
    assert.ok(filtered.body.facets.brands.length >= 3);

    // Filter Pixel shop by status=out_of_stock
    const oos = await reqJson(baseUrl, '/api/business/laptops?status=out_of_stock', { headers });
    assert.equal(oos.status, 200);
    assert.equal(oos.body.laptops.length, 1);
    assert.equal(oos.body.laptops[0].model_name, 'Katana 15 B13V');
  } finally {
    server.close();
  }
});

test('Customer store pickup reservations sync to shopkeeper dashboard', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const custLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'customer@laptophub.com',
        password: 'Demo@123',
        expectedRole: 'customer'
      })
    });
    const custHeaders = { Authorization: `Bearer ${custLogin.body.token}` };

    const catalog = await reqJson(baseUrl, '/api/customer/laptops?brand=Lenovo&os=Ubuntu%20Linux', {
      headers: custHeaders
    });
    const laptopId = catalog.body.products[0].available_shops[0].laptop_id;

    // Create pickup reservation
    const created = await reqJson(baseUrl, '/api/customer/reservations', {
      method: 'POST',
      headers: custHeaders,
      body: JSON.stringify({
        laptop_id: laptopId,
        quantity: 1,
        customer_note: 'Picking up at 4 PM'
      })
    });
    assert.equal(created.status, 201);
    const resId = created.body.reservation.id;

    // ThinkPro shopkeeper logs in and sees the reservation
    const thinkLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'thinkpro@laptophub.com',
        password: 'Demo@123',
        expectedRole: 'business'
      })
    });
    const bizHeaders = { Authorization: `Bearer ${thinkLogin.body.token}` };

    const listRes = await reqJson(baseUrl, '/api/business/reservations', { headers: bizHeaders });
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.reservations.some((r) => r.id === resId && r.status === 'Pending'));

    // Shopkeeper updates reservation status
    const updated = await reqJson(baseUrl, `/api/business/reservations/${resId}`, {
      method: 'PATCH',
      headers: bizHeaders,
      body: JSON.stringify({ status: 'Ready for Pickup' })
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.reservation.status, 'Ready for Pickup');
  } finally {
    server.close();
  }
});

test('All seeded laptops resolve to existing real image assets served with valid MIME types', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const custLogin = await reqJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'customer@laptophub.com',
        password: 'Demo@123',
        expectedRole: 'customer'
      })
    });
    const res = await reqJson(baseUrl, '/api/customer/laptops?includeOutOfStock=1', {
      headers: { Authorization: `Bearer ${custLogin.body.token}` }
    });
    assert.equal(res.status, 200);
    assert.ok(res.body.listings.length >= 16);

    const uniqueImages = [...new Set(res.body.listings.map((l) => l.image_url))];
    for (const imgUrl of uniqueImages) {
      assert.ok(imgUrl.startsWith('/images/laptops/'), `Expected local studio image path, got: ${imgUrl}`);
      const diskPath = path.resolve('public', imgUrl.slice(1));
      assert.ok(fs.existsSync(diskPath), `Missing image file on disk: ${diskPath}`);

      const imgRes = await fetch(`${baseUrl}${imgUrl}`);
      assert.equal(imgRes.status, 200);
      assert.ok(
        imgRes.headers.get('content-type').startsWith('image/'),
        `Invalid MIME type for ${imgUrl}: ${imgRes.headers.get('content-type')}`
      );
    }

    const logoRes = await fetch(`${baseUrl}/logo.svg`);
    assert.equal(logoRes.status, 200);
    assert.equal(logoRes.headers.get('content-type'), 'image/svg+xml');
  } finally {
    server.close();
  }
});
