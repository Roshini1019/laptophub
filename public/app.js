const TOKEN_KEY = 'laptophub_auth_token';

const ALL_PORTS_OPTIONS = [
  'Thunderbolt 4',
  'USB-C',
  'HDMI 2.1',
  'SD Card Reader',
  'RJ-45 Ethernet',
  'MagSafe 3',
  'Wi-Fi 6E',
  'Wi-Fi 7',
  'Backlit Keyboard',
  'Fingerprint Reader',
  'Webcam Privacy Shutter'
];

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  user: null,
  shop: null,
  authRole: 'customer',
  authMode: 'login',

  // Customer filters
  filters: createDefaultFilters(),
  facets: null,
  products: [],
  totalMatchingListings: 0,
  totalMatchingModels: 0,
  totalShopsRepresented: 0,
  collapsedGroups: new Set(['panelTypes', 'refreshRates', 'ports', 'ramTypes', 'storageTypes', 'cities']),

  // Business state
  bizStatusFilter: 'all',
  bizSearch: '',
  bizLaptops: [],
  editingLaptopId: null
};

function createDefaultFilters() {
  return {
    q: '',
    minPrice: '',
    maxPrice: '',
    brands: [],
    categories: [],
    rams: [],
    ramTypes: [],
    storages: [],
    storageTypes: [],
    oses: [],
    processorBrands: [],
    processorTiers: [],
    graphicsTypes: [],
    gpus: [],
    displaySizes: [],
    resolutionTiers: [],
    panelTypes: [],
    refreshRates: [],
    touchscreen: '',
    antiGlare: '',
    weightBrackets: [],
    maxWeight: '',
    batteryBrackets: [],
    minBattery: '',
    ports: [],
    conditions: [],
    minRating: '',
    onSale: false,
    shopIds: [],
    cities: [],
    includeOutOfStock: false,
    sort: 'featured'
  };
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(n) {
  return `$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

function formatStorage(gb) {
  const val = Number(gb);
  return val >= 1024 ? `${val / 1024} TB` : `${val} GB`;
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add('hidden'), 3000);
}

async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

// --- Initialization & Navigation ---
async function init() {
  bindEvents();
  renderPortsCheckboxes([]);
  await loadDemoAccounts();

  if (state.token) {
    try {
      const me = await apiFetch('/api/auth/me');
      state.user = me.user;
      state.shop = me.shop;
      await enterAuthenticatedView();
      return;
    } catch {
      clearSession();
    }
  }
  showAuthView();
}

function clearSession() {
  state.token = '';
  state.user = null;
  state.shop = null;
  localStorage.removeItem(TOKEN_KEY);
}

function showAuthView() {
  document.getElementById('authView').classList.remove('hidden');
  document.getElementById('customerView').classList.add('hidden');
  document.getElementById('businessView').classList.add('hidden');
  document.getElementById('topbarSearchWrap').classList.add('hidden');
  document.getElementById('topbarUserWrap').classList.add('hidden');
  syncAuthFormUI();
}

async function enterAuthenticatedView() {
  document.getElementById('authView').classList.add('hidden');
  document.getElementById('topbarUserWrap').classList.remove('hidden');

  const roleBadge = document.getElementById('userRoleBadge');
  roleBadge.textContent = state.user.role === 'business' ? 'Business' : 'Customer';
  roleBadge.className = `role-badge ${state.user.role}`;

  document.getElementById('userDisplayName').textContent = state.user.full_name;
  document.getElementById('userSubLabel').textContent =
    state.user.role === 'business' && state.shop
      ? `${state.shop.shop_name} (${state.shop.city})`
      : state.user.email;

  if (state.user.role === 'customer') {
    document.getElementById('businessView').classList.add('hidden');
    document.getElementById('customerView').classList.remove('hidden');
    document.getElementById('topbarSearchWrap').classList.remove('hidden');
    await loadCustomerCatalog();
  } else {
    document.getElementById('customerView').classList.add('hidden');
    document.getElementById('topbarSearchWrap').classList.add('hidden');
    document.getElementById('businessView').classList.remove('hidden');
    await loadBusinessDashboard();
  }
}

// --- Auth UI ---
async function loadDemoAccounts() {
  try {
    const data = await apiFetch('/api/demo-accounts');
    const custWrap = document.getElementById('demoCustomerWrap');
    const bizWrap = document.getElementById('demoBusinessWrap');

    if (data.customer) {
      custWrap.innerHTML = `
        <button type="button" class="demo-btn" data-demo-role="customer" data-demo-email="${escapeHtml(data.customer.email)}">
          <div>
            <strong>${escapeHtml(data.customer.full_name)} (Customer)</strong>
            <small>${escapeHtml(data.customer.email)} — Browse all shops</small>
          </div>
          <span>Sign In &rarr;</span>
        </button>
      `;
    }

    bizWrap.innerHTML = (data.shops || [])
      .map(
        (s) => `
        <button type="button" class="demo-btn" data-demo-role="business" data-demo-email="${escapeHtml(s.email)}">
          <div>
            <strong>${escapeHtml(s.shop_name)} (${escapeHtml(s.city)})</strong>
            <small>${escapeHtml(s.full_name)} &bull; ${escapeHtml(s.email)}</small>
          </div>
          <span>Open Shop &rarr;</span>
        </button>
      `
      )
      .join('');
  } catch {
    // Non-fatal
  }
}

function syncAuthFormUI() {
  const isBiz = state.authRole === 'business';
  const isReg = state.authMode === 'register';

  document.getElementById('tabCustomerPortal').classList.toggle('active', !isBiz);
  document.getElementById('tabBusinessPortal').classList.toggle('active', isBiz);
  document.getElementById('modeSignInBtn').classList.toggle('active', !isReg);
  document.getElementById('modeRegisterBtn').classList.toggle('active', isReg);

  document.getElementById('registerFields').classList.toggle('hidden', !isReg);
  document.getElementById('businessRegisterFields').classList.toggle('hidden', !(isReg && isBiz));

  document.getElementById('demoCustomerWrap').classList.toggle('hidden', isBiz);
  document.getElementById('demoBusinessWrap').classList.toggle('hidden', !isBiz);

  document.getElementById('authFullName').required = isReg;
  document.getElementById('authPhone').required = isReg && isBiz;
  document.getElementById('authShopName').required = isReg && isBiz;
  document.getElementById('authShopCity').required = isReg && isBiz;
  document.getElementById('authShopAddress').required = isReg && isBiz;

  const submitBtn = document.getElementById('authSubmitBtn');
  if (isReg) {
    submitBtn.textContent = isBiz ? 'Create Shopkeeper Account' : 'Create Customer Account';
  } else {
    submitBtn.textContent = isBiz ? 'Sign In to Business Shop' : 'Sign In as Customer';
  }
}

function showAuthError(msg) {
  const el = document.getElementById('authAlert');
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
  } else {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  showAuthError('');

  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;

  try {
    let res;
    if (state.authMode === 'login') {
      res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          expectedRole: state.authRole
        })
      });
    } else {
      res = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          role: state.authRole,
          email,
          password,
          fullName: document.getElementById('authFullName').value.trim(),
          phone: document.getElementById('authPhone').value.trim(),
          shopName: document.getElementById('authShopName').value.trim(),
          city: document.getElementById('authShopCity').value.trim(),
          address: document.getElementById('authShopAddress').value.trim(),
          description: document.getElementById('authShopDesc').value.trim()
        })
      });
    }

    state.token = res.token;
    state.user = res.user;
    state.shop = res.shop;
    localStorage.setItem(TOKEN_KEY, res.token);
    await enterAuthenticatedView();
    showToast(`Welcome, ${res.user.full_name}!`);
  } catch (err) {
    showAuthError(err.message);
  }
}

// --- Customer Marketplace & Amazon-Style Filters ---
function buildFilterQueryString() {
  const f = state.filters;
  const p = new URLSearchParams();

  if (f.q.trim()) p.set('q', f.q.trim());
  if (f.minPrice !== '') p.set('minPrice', f.minPrice);
  if (f.maxPrice !== '') p.set('maxPrice', f.maxPrice);
  if (f.brands.length) p.set('brand', f.brands.join(','));
  if (f.categories.length) p.set('category', f.categories.join(','));
  if (f.rams.length) p.set('ram', f.rams.join(','));
  if (f.ramTypes.length) p.set('ramType', f.ramTypes.join(','));
  if (f.storages.length) p.set('storage', f.storages.join(','));
  if (f.storageTypes.length) p.set('storageType', f.storageTypes.join(','));
  if (f.oses.length) p.set('os', f.oses.join(','));
  if (f.processorBrands.length) p.set('processorBrand', f.processorBrands.join(','));
  if (f.processorTiers.length) p.set('processorTier', f.processorTiers.join(','));
  if (f.graphicsTypes.length) p.set('graphicsType', f.graphicsTypes.join(','));
  if (f.gpus.length) p.set('gpu', f.gpus.join(','));
  if (f.displaySizes.length) p.set('displaySize', f.displaySizes.join(','));
  if (f.resolutionTiers.length) p.set('resolutionTier', f.resolutionTiers.join(','));
  if (f.panelTypes.length) p.set('panelType', f.panelTypes.join(','));
  if (f.refreshRates.length) p.set('refreshRate', f.refreshRates.join(','));
  if (f.touchscreen !== '') p.set('touchscreen', f.touchscreen);
  if (f.antiGlare !== '') p.set('antiGlare', f.antiGlare);
  if (f.weightBrackets.length) p.set('weightBracket', f.weightBrackets.join(','));
  if (f.maxWeight !== '') p.set('maxWeight', f.maxWeight);
  if (f.batteryBrackets.length) p.set('batteryBracket', f.batteryBrackets.join(','));
  if (f.minBattery !== '') p.set('minBattery', f.minBattery);
  if (f.ports.length) p.set('ports', f.ports.join(','));
  if (f.conditions.length) p.set('condition', f.conditions.join(','));
  if (f.minRating !== '') p.set('minRating', f.minRating);
  if (f.onSale) p.set('onSale', '1');
  if (f.shopIds.length) p.set('shopId', f.shopIds.join(','));
  if (f.cities.length) p.set('city', f.cities.join(','));
  if (f.includeOutOfStock) p.set('includeOutOfStock', '1');
  if (f.sort) p.set('sort', f.sort);

  return p.toString();
}

async function loadCustomerCatalog() {
  const qs = buildFilterQueryString();
  const data = await apiFetch(`/api/customer/laptops?${qs}`);
  state.facets = data.facets;
  state.products = data.products;
  state.totalMatchingListings = data.totalMatchingListings;
  state.totalMatchingModels = data.totalMatchingModels;
  state.totalShopsRepresented = data.totalShopsRepresented;

  renderFilterSidebar();
  renderActiveFilterChips();
  renderCustomerResults();
}

function renderFilterSidebar() {
  const container = document.getElementById('filterGroups');
  const facets = state.facets || {};
  const f = state.filters;

  const makeCheckboxGroup = (key, title, items, formatter = (v) => v, isNumeric = false) => {
    const collapsed = state.collapsedGroups.has(key) ? 'collapsed' : '';
    const selectedSet = new Set(f[key].map(String));
    const optionsHtml = (items || [])
      .map((item) => {
        const val = String(item.value ?? item.id);
        const label = formatter(item.label ?? item.value ?? item.shop_name, item);
        const checked = selectedSet.has(val) ? 'checked' : '';
        return `
          <label class="filter-option">
            <span class="filter-option-left">
              <input type="checkbox" data-filter-array="${key}" data-numeric="${isNumeric ? '1' : '0'}" value="${escapeHtml(val)}" ${checked} />
              <span>${escapeHtml(label)}</span>
            </span>
            <span class="filter-count">${item.count}</span>
          </label>
        `;
      })
      .join('');

    return `
      <div class="filter-group ${collapsed}" data-group-key="${key}">
        <button type="button" class="filter-group-head" data-toggle-group="${key}">
          <span>${escapeHtml(title)}</span>
          <span>${collapsed ? '+' : '−'}</span>
        </button>
        <div class="filter-group-body">
          ${optionsHtml || '<small class="muted">No options in current stock</small>'}
        </div>
      </div>
    `;
  };

  const makeStaticBracketGroup = (key, title, options) => {
    const collapsed = state.collapsedGroups.has(key) ? 'collapsed' : '';
    const selectedSet = new Set(f[key]);
    return `
      <div class="filter-group ${collapsed}" data-group-key="${key}">
        <button type="button" class="filter-group-head" data-toggle-group="${key}">
          <span>${escapeHtml(title)}</span>
          <span>${collapsed ? '+' : '−'}</span>
        </button>
        <div class="filter-group-body">
          ${options
            .map(
              (o) => `
              <label class="filter-option">
                <span class="filter-option-left">
                  <input type="checkbox" data-filter-array="${key}" data-numeric="0" value="${escapeHtml(o.value)}" ${
                    selectedSet.has(o.value) ? 'checked' : ''
                  } />
                  <span>${escapeHtml(o.label)}</span>
                </span>
              </label>
            `
            )
            .join('')}
        </div>
      </div>
    `;
  };

  const pricePresets = [
    { label: 'Under $600', min: '', max: '600' },
    { label: '$600–$1,000', min: '600', max: '1000' },
    { label: '$1,000–$1,500', min: '1000', max: '1500' },
    { label: '$1,500–$2,000', min: '1500', max: '2000' },
    { label: '$2,000+', min: '2000', max: '' }
  ];

  const html = `
    <!-- Availability -->
    <div class="filter-group">
      <button type="button" class="filter-group-head" data-toggle-group="availability">
        <span>Availability &amp; Deals</span>
        <span>${state.collapsedGroups.has('availability') ? '+' : '−'}</span>
      </button>
      <div class="filter-group-body ${state.collapsedGroups.has('availability') ? 'hidden' : ''}">
        <label class="filter-option">
          <span class="filter-option-left">
            <input type="checkbox" id="fltIncludeOos" ${f.includeOutOfStock ? 'checked' : ''} />
            <span>Include Out-of-Stock items</span>
          </span>
        </label>
        <label class="filter-option">
          <span class="filter-option-left">
            <input type="checkbox" id="fltOnSale" ${f.onSale ? 'checked' : ''} />
            <span>Deals &amp; Discounts Only</span>
          </span>
        </label>
        <label class="filter-option">
          <span class="filter-option-left">
            <input type="checkbox" data-rating="4.5" ${f.minRating === '4.5' ? 'checked' : ''} />
            <span>4.5★ &amp; up</span>
          </span>
        </label>
        <label class="filter-option">
          <span class="filter-option-left">
            <input type="checkbox" data-rating="4" ${f.minRating === '4' ? 'checked' : ''} />
            <span>4.0★ &amp; up</span>
          </span>
        </label>
      </div>
    </div>

    <!-- Cost / Price Range -->
    <div class="filter-group ${state.collapsedGroups.has('price') ? 'collapsed' : ''}">
      <button type="button" class="filter-group-head" data-toggle-group="price">
        <span>Cost / Price Range ($)</span>
        <span>${state.collapsedGroups.has('price') ? '+' : '−'}</span>
      </button>
      <div class="filter-group-body">
        <div class="preset-chips">
          ${pricePresets
            .map((p) => {
              const active = String(f.minPrice) === p.min && String(f.maxPrice) === p.max ? 'active' : '';
              return `<button type="button" class="preset-chip ${active}" data-price-min="${p.min}" data-price-max="${p.max}">${p.label}</button>`;
            })
            .join('')}
        </div>
        <div class="range-inputs">
          <input id="fltMinPrice" type="number" min="0" placeholder="Min $" value="${escapeHtml(f.minPrice)}" />
          <input id="fltMaxPrice" type="number" min="0" placeholder="Max $" value="${escapeHtml(f.maxPrice)}" />
          <button id="applyPriceBtn" type="button" class="btn btn-outline btn-sm">Go</button>
        </div>
      </div>
    </div>

    ${makeCheckboxGroup('brands', 'Brand', facets.brands)}
    ${makeCheckboxGroup('rams', 'RAM Size', facets.rams, (v) => `${v} GB`, true)}
    ${makeCheckboxGroup('storages', 'Storage Capacity', facets.storages, (v) => formatStorage(v), true)}
    ${makeCheckboxGroup('oses', 'Operating System (OS)', facets.oses)}
    ${makeCheckboxGroup('processorBrands', 'Processor Brand', facets.processorBrands)}
    ${makeCheckboxGroup('processorTiers', 'Processor Series', facets.processorTiers)}

    <!-- Weight -->
    <div class="filter-group ${state.collapsedGroups.has('weightBrackets') ? 'collapsed' : ''}">
      <button type="button" class="filter-group-head" data-toggle-group="weightBrackets">
        <span>Laptop Weight</span>
        <span>${state.collapsedGroups.has('weightBrackets') ? '+' : '−'}</span>
      </button>
      <div class="filter-group-body">
        ${[
          { value: 'under-1.2', label: 'Ultra-light (Under 1.2 kg)' },
          { value: '1.2-1.6', label: 'Light (1.2 – 1.6 kg)' },
          { value: '1.6-2.2', label: 'Standard (1.6 – 2.2 kg)' },
          { value: 'over-2.2', label: 'Performance / Heavy (> 2.2 kg)' }
        ]
          .map(
            (o) => `
          <label class="filter-option">
            <span class="filter-option-left">
              <input type="checkbox" data-filter-array="weightBrackets" data-numeric="0" value="${o.value}" ${
                f.weightBrackets.includes(o.value) ? 'checked' : ''
              } />
              <span>${o.label}</span>
            </span>
          </label>`
          )
          .join('')}
        <div class="range-inputs">
          <input id="fltMaxWeight" type="number" step="0.1" min="0.5" placeholder="Max kg" value="${escapeHtml(f.maxWeight)}" />
          <span class="muted" style="font-size:0.76rem">kg max</span>
          <button id="applyWeightBtn" type="button" class="btn btn-outline btn-sm">Go</button>
        </div>
      </div>
    </div>

    <!-- Battery Life -->
    <div class="filter-group ${state.collapsedGroups.has('batteryBrackets') ? 'collapsed' : ''}">
      <button type="button" class="filter-group-head" data-toggle-group="batteryBrackets">
        <span>Battery Life</span>
        <span>${state.collapsedGroups.has('batteryBrackets') ? '+' : '−'}</span>
      </button>
      <div class="filter-group-body">
        ${[
          { value: '12-plus', label: '12+ hours (All-day)' },
          { value: '9-12', label: '9 – 12 hours' },
          { value: '6-9', label: '6 – 9 hours' },
          { value: 'under-6', label: 'Under 6 hours' }
        ]
          .map(
            (o) => `
          <label class="filter-option">
            <span class="filter-option-left">
              <input type="checkbox" data-filter-array="batteryBrackets" data-numeric="0" value="${o.value}" ${
                f.batteryBrackets.includes(o.value) ? 'checked' : ''
              } />
              <span>${o.label}</span>
            </span>
          </label>`
          )
          .join('')}
        <div class="range-inputs">
          <input id="fltMinBattery" type="number" step="0.5" min="1" placeholder="Min hrs" value="${escapeHtml(f.minBattery)}" />
          <span class="muted" style="font-size:0.76rem">hrs min</span>
          <button id="applyBatteryBtn" type="button" class="btn btn-outline btn-sm">Go</button>
        </div>
      </div>
    </div>

    ${makeCheckboxGroup('graphicsTypes', 'Graphics Type', facets.graphicsTypes)}
    ${makeStaticBracketGroup('gpus', 'Dedicated GPU Model', [
      { value: 'RTX 4050', label: 'NVIDIA GeForce RTX 4050' },
      { value: 'RTX 4060', label: 'NVIDIA GeForce RTX 4060' },
      { value: 'RTX 4070', label: 'NVIDIA GeForce RTX 4070' },
      { value: 'RTX 4080', label: 'NVIDIA GeForce RTX 4080' }
    ])}
    ${makeStaticBracketGroup('displaySizes', 'Display Size', [
      { value: 'under-13.5', label: 'Under 13.5"' },
      { value: '13.5-14.5', label: '13.5" – 14.5"' },
      { value: '15-15.9', label: '15.0" – 15.9"' },
      { value: '16-plus', label: '16.0" & Above' }
    ])}
    ${makeCheckboxGroup('resolutionTiers', 'Display Resolution', facets.resolutionTiers)}
    ${makeCheckboxGroup('panelTypes', 'Display Panel Type', facets.panelTypes)}
    ${makeCheckboxGroup('refreshRates', 'Refresh Rate', facets.refreshRates, (v) => `${v} Hz`, true)}

    <!-- Display Features -->
    <div class="filter-group">
      <button type="button" class="filter-group-head" data-toggle-group="displayExtras">
        <span>Screen Features</span>
        <span>${state.collapsedGroups.has('displayExtras') ? '+' : '−'}</span>
      </button>
      <div class="filter-group-body ${state.collapsedGroups.has('displayExtras') ? 'hidden' : ''}">
        <label class="filter-option">
          <span class="filter-option-left">
            <input type="checkbox" id="fltTouchscreen" ${f.touchscreen === '1' ? 'checked' : ''} />
            <span>Touchscreen Only</span>
          </span>
        </label>
        <label class="filter-option">
          <span class="filter-option-left">
            <input type="checkbox" id="fltAntiGlare" ${f.antiGlare === '1' ? 'checked' : ''} />
            <span>Anti-Glare Display</span>
          </span>
        </label>
      </div>
    </div>

    ${makeCheckboxGroup('categories', 'Category / Use Case', facets.categories)}
    ${makeCheckboxGroup('ramTypes', 'RAM Type', facets.ramTypes)}
    ${makeCheckboxGroup('storageTypes', 'Storage Type', facets.storageTypes)}
    ${makeCheckboxGroup('ports', 'Ports & Connectivity', facets.ports)}
    ${makeCheckboxGroup('conditions', 'Condition', facets.conditions)}
    ${makeCheckboxGroup(
      'shopIds',
      'Shop / Seller',
      (facets.shops || []).map((s) => ({ value: s.id, label: `${s.shop_name} (${s.city})`, count: s.count })),
      (v) => v,
      true
    )}
    ${makeCheckboxGroup('cities', 'Shop City', facets.cities)}
  `;

  container.innerHTML = html;
}

function renderActiveFilterChips() {
  const bar = document.getElementById('activeFiltersBar');
  const f = state.filters;
  const chips = [];

  if (f.q) chips.push({ label: `Search: "${f.q}"`, clear: () => (f.q = '') });
  if (f.minPrice !== '' || f.maxPrice !== '') {
    chips.push({
      label: `Price: ${f.minPrice ? '$' + f.minPrice : '$0'} – ${f.maxPrice ? '$' + f.maxPrice : 'Any'}`,
      clear: () => {
        f.minPrice = '';
        f.maxPrice = '';
      }
    });
  }
  if (f.maxWeight !== '') {
    chips.push({ label: `Max Weight: ${f.maxWeight} kg`, clear: () => (f.maxWeight = '') });
  }
  if (f.minBattery !== '') {
    chips.push({ label: `Min Battery: ${f.minBattery} hrs`, clear: () => (f.minBattery = '') });
  }
  if (f.onSale) chips.push({ label: 'On Sale', clear: () => (f.onSale = false) });
  if (f.includeOutOfStock) {
    chips.push({ label: 'Including Out-of-Stock', clear: () => (f.includeOutOfStock = false) });
  }
  if (f.minRating) chips.push({ label: `${f.minRating}★ & up`, clear: () => (f.minRating = '') });
  if (f.touchscreen === '1') chips.push({ label: 'Touchscreen', clear: () => (f.touchscreen = '') });
  if (f.antiGlare === '1') chips.push({ label: 'Anti-Glare', clear: () => (f.antiGlare = '') });

  const arrayLabels = [
    ['brands', 'Brand'],
    ['rams', 'RAM', (v) => `${v} GB`],
    ['storages', 'Storage', (v) => formatStorage(v)],
    ['oses', 'OS'],
    ['processorBrands', 'CPU Brand'],
    ['processorTiers', 'CPU'],
    ['graphicsTypes', 'GPU Type'],
    ['gpus', 'GPU'],
    ['displaySizes', 'Screen'],
    ['resolutionTiers', 'Resolution'],
    ['panelTypes', 'Panel'],
    ['refreshRates', 'Refresh', (v) => `${v}Hz`],
    ['weightBrackets', 'Weight'],
    ['batteryBrackets', 'Battery'],
    ['categories', 'Category'],
    ['ramTypes', 'RAM Type'],
    ['storageTypes', 'Storage Type'],
    ['ports', 'Feature'],
    ['conditions', 'Condition'],
    ['cities', 'City']
  ];

  for (const [key, prefix, fmt] of arrayLabels) {
    for (const val of f[key]) {
      const displayVal = fmt ? fmt(val) : val;
      chips.push({
        label: `${prefix}: ${displayVal}`,
        clear: () => {
          f[key] = f[key].filter((x) => x !== val);
        }
      });
    }
  }

  for (const sid of f.shopIds) {
    const shopMatch = (state.facets?.shops || []).find((s) => s.id === sid);
    chips.push({
      label: `Shop: ${shopMatch ? shopMatch.shop_name : '#' + sid}`,
      clear: () => {
        f.shopIds = f.shopIds.filter((x) => x !== sid);
      }
    });
  }

  if (!chips.length) {
    bar.classList.add('hidden');
    bar.innerHTML = '';
    return;
  }

  bar.classList.remove('hidden');
  bar.innerHTML = chips
    .map(
      (c, idx) => `
      <span class="active-chip">
        ${escapeHtml(c.label)}
        <button type="button" data-clear-chip="${idx}" aria-label="Remove filter">&times;</button>
      </span>
    `
    )
    .join('');

  bar.querySelectorAll('[data-clear-chip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.clearChip);
      chips[idx].clear();
      document.getElementById('globalSearchInput').value = state.filters.q;
      loadCustomerCatalog();
    });
  });
}

function renderCustomerResults() {
  const headline = document.getElementById('resultsHeadline');
  const subline = document.getElementById('resultsSubline');
  const grid = document.getElementById('productGrid');
  const empty = document.getElementById('customerEmptyState');

  headline.textContent = `${state.totalMatchingModels} Matching Laptop ${
    state.totalMatchingModels === 1 ? 'Model' : 'Models'
  }`;
  subline.textContent = `Available across ${state.totalShopsRepresented} ${
    state.totalShopsRepresented === 1 ? 'shop' : 'shops'
  } (${state.totalMatchingListings} shop ${state.totalMatchingListings === 1 ? 'listing' : 'listings'})`;

  if (!state.products.length) {
    grid.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  grid.innerHTML = state.products
    .map((group, idx) => {
      const l = group.primary;
      const inStockCount = group.in_stock_shop_count;
      const hasDiscount = l.mrp && l.mrp > l.price;
      const discountPct = hasDiscount ? Math.round(((l.mrp - l.price) / l.mrp) * 100) : 0;

      const shopsHtml = group.available_shops
        .map((s) => {
          const stockClass = s.is_out_of_stock ? 'out' : s.stock_qty <= 3 ? 'low' : 'in';
          const stockText = s.is_out_of_stock ? 'Out of Stock' : `${s.stock_qty} in stock`;
          return `
            <div class="shop-offer-row ${s.is_out_of_stock ? 'oos' : ''}">
              <div>
                <span class="shop-offer-name">${escapeHtml(s.shop_name)}</span>
                <span class="shop-offer-city">&bull; ${escapeHtml(s.city)} &bull; ${escapeHtml(s.color)}</span>
              </div>
              <div class="shop-offer-right">
                <strong>${formatMoney(s.price)}</strong>
                <span class="stock-pill ${stockClass}">${stockText}</span>
              </div>
            </div>
          `;
        })
        .join('');

      const availLabel =
        inStockCount > 0
          ? `Available in ${inStockCount} ${inStockCount === 1 ? 'Shop' : 'Shops'}`
          : 'Currently Out of Stock in Matching Shops';

      return `
        <article class="product-card">
          <div class="laptop-visual">
            <span class="brand-pill">${escapeHtml(l.brand)}</span>
            <div>
              <div class="visual-screen">
                <span>${l.display_size_inch}" ${escapeHtml(l.panel_type)}<br/>${l.refresh_rate_hz}Hz</span>
              </div>
              <div class="visual-base"></div>
            </div>
            <div class="visual-metrics">
              ${l.weight_kg} kg &bull; ${l.battery_life_hours}h battery
            </div>
          </div>

          <div class="product-body">
            <div class="product-top">
              <div>
                <h3 class="product-title">${escapeHtml(l.brand)} ${escapeHtml(l.model_name)}</h3>
                <div class="product-badges">
                  <span class="badge badge-cat">${escapeHtml(l.category)}</span>
                  <span class="badge badge-rating">&starf; ${l.rating.toFixed(1)} (${l.review_count})</span>
                  <span class="badge">${escapeHtml(l.condition)}</span>
                  ${hasDiscount ? `<span class="badge badge-deal">Save ${discountPct}%</span>` : ''}
                  ${l.touchscreen ? '<span class="badge">Touchscreen</span>' : ''}
                </div>
              </div>
              <div class="price-block">
                <span class="price-main">${
                  group.lowest_price !== group.highest_price
                    ? `${formatMoney(group.lowest_price)} – ${formatMoney(group.highest_price)}`
                    : formatMoney(group.lowest_price)
                }</span>
                ${hasDiscount ? `<span class="price-mrp">${formatMoney(l.mrp)}</span>` : ''}
              </div>
            </div>

            <div class="spec-grid">
              <div class="spec-item"><span>Processor</span><strong>${escapeHtml(l.processor_model)}</strong></div>
              <div class="spec-item"><span>RAM</span><strong>${l.ram_gb} GB ${escapeHtml(l.ram_type)}</strong></div>
              <div class="spec-item"><span>Storage</span><strong>${formatStorage(l.storage_gb)} ${escapeHtml(l.storage_type)}</strong></div>
              <div class="spec-item"><span>OS</span><strong>${escapeHtml(l.os)}</strong></div>
              <div class="spec-item"><span>Graphics</span><strong>${escapeHtml(l.gpu_model)}</strong></div>
              <div class="spec-item"><span>Display</span><strong>${l.display_size_inch}" ${escapeHtml(l.display_resolution_tier)}</strong></div>
              <div class="spec-item"><span>Weight</span><strong>${l.weight_kg} kg</strong></div>
              <div class="spec-item"><span>Battery Life</span><strong>${l.battery_life_hours} hrs</strong></div>
            </div>

            <div class="port-tags">
              ${l.ports_features.map((p) => `<span class="port-tag">${escapeHtml(p)}</span>`).join('')}
            </div>

            <div class="shops-availability-box ${inStockCount === 0 ? 'none-in-stock' : ''}">
              <div class="shops-box-header">
                <span>${availLabel}</span>
                <button type="button" class="link-btn" data-open-detail="${idx}">View Full Specs &amp; Shop Info &rarr;</button>
              </div>
              <div class="shop-offer-list">${shopsHtml}</div>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function openProductDetailModal(groupIndex) {
  const group = state.products[groupIndex];
  if (!group) return;
  const l = group.primary;

  document.getElementById('detailBrandCat').textContent = `${l.brand} • ${l.category} • ${l.condition}`;
  document.getElementById('detailTitle').textContent = `${l.brand} ${l.model_name}`;

  const shopRows = group.available_shops
    .map((s) => {
      const stockClass = s.is_out_of_stock ? 'out' : s.stock_qty <= 3 ? 'low' : 'in';
      const stockText = s.is_out_of_stock ? 'Out of Stock' : `${s.stock_qty} units available`;
      return `
        <div class="shop-offer-row ${s.is_out_of_stock ? 'oos' : ''}" style="padding:12px;">
          <div>
            <div class="shop-offer-name">${escapeHtml(s.shop_name)} (${escapeHtml(s.city)})</div>
            <div class="shop-offer-city">${escapeHtml(s.address)} &bull; Phone: ${escapeHtml(s.phone)}</div>
            <div class="shop-offer-city">Color: ${escapeHtml(s.color)} &bull; Warranty: ${s.warranty_months} months</div>
          </div>
          <div class="shop-offer-right">
            <strong style="font-size:1.1rem">${formatMoney(s.price)}</strong>
            <span class="stock-pill ${stockClass}">${stockText}</span>
          </div>
        </div>
      `;
    })
    .join('');

  document.getElementById('detailBody').innerHTML = `
    <p style="margin-top:0">${escapeHtml(l.description || 'Verified shop listing.')}</p>
    <div class="spec-grid" style="grid-template-columns:repeat(3, minmax(0, 1fr));">
      <div class="spec-item"><span>Processor</span><strong>${escapeHtml(l.processor_model)}</strong></div>
      <div class="spec-item"><span>RAM</span><strong>${l.ram_gb} GB ${escapeHtml(l.ram_type)}</strong></div>
      <div class="spec-item"><span>Storage</span><strong>${formatStorage(l.storage_gb)} ${escapeHtml(l.storage_type)}</strong></div>
      <div class="spec-item"><span>Display</span><strong>${l.display_size_inch}" ${escapeHtml(l.display_resolution)}</strong></div>
      <div class="spec-item"><span>Panel &amp; Refresh</span><strong>${escapeHtml(l.panel_type)} &bull; ${l.refresh_rate_hz} Hz</strong></div>
      <div class="spec-item"><span>Touch / Anti-Glare</span><strong>${l.touchscreen ? 'Touchscreen' : 'Non-Touch'} / ${l.anti_glare ? 'Anti-Glare' : 'Glossy'}</strong></div>
      <div class="spec-item"><span>Graphics (${escapeHtml(l.graphics_type)})</span><strong>${escapeHtml(l.gpu_model)}</strong></div>
      <div class="spec-item"><span>Operating System</span><strong>${escapeHtml(l.os)}</strong></div>
      <div class="spec-item"><span>Weight &amp; Battery</span><strong>${l.weight_kg} kg &bull; ${l.battery_life_hours} hrs (${l.battery_wh || 60}Wh)</strong></div>
    </div>
    <h4>Ports &amp; Connectivity</h4>
    <div class="port-tags">${l.ports_features.map((p) => `<span class="port-tag">${escapeHtml(p)}</span>`).join('')}</div>
    <h4>Shop Availability (${group.in_stock_shop_count} in stock)</h4>
    <div class="shop-offer-list">${shopRows}</div>
  `;

  document.getElementById('detailModal').classList.remove('hidden');
}

// --- Business (Shopkeeper) Dashboard ---
async function loadBusinessDashboard() {
  const params = new URLSearchParams();
  params.set('status', state.bizStatusFilter);
  if (state.bizSearch.trim()) params.set('q', state.bizSearch.trim());

  const data = await apiFetch(`/api/business/laptops?${params.toString()}`);
  state.shop = data.shop;
  state.bizLaptops = data.laptops;

  document.getElementById('bizShopName').textContent = data.shop.shop_name;
  document.getElementById('bizCityBadge').textContent = data.shop.city;
  document.getElementById('bizShopMeta').textContent = `${data.shop.address} • ${data.shop.phone}${
    data.shop.description ? ' — ' + data.shop.description : ''
  }`;
  document.getElementById('userSubLabel').textContent = `${data.shop.shop_name} (${data.shop.city})`;

  document.getElementById('kpiTotal').textContent = data.summary.total;
  document.getElementById('kpiInStock').textContent = data.summary.inStock;
  document.getElementById('kpiOutOfStock').textContent = data.summary.outOfStock;
  document.getElementById('kpiLowStock').textContent = data.summary.lowStock;
  document.getElementById('kpiUnits').textContent = data.summary.totalUnits;

  renderBusinessInventory();
}

function renderBusinessInventory() {
  const list = document.getElementById('bizInventoryList');
  const empty = document.getElementById('bizEmptyState');

  if (!state.bizLaptops.length) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  list.innerHTML = state.bizLaptops
    .map((l) => {
      const stockClass = l.is_out_of_stock ? 'out' : l.stock_qty <= 3 ? 'low' : 'in';
      const stockLabel = l.is_out_of_stock ? 'OUT OF STOCK' : `${l.stock_qty} in stock`;
      return `
        <article class="biz-item-card ${l.is_out_of_stock ? 'is-oos' : ''}">
          <div>
            <div class="biz-item-head">
              <h3>${escapeHtml(l.brand)} ${escapeHtml(l.model_name)}</h3>
              <span class="badge badge-cat">${escapeHtml(l.category)}</span>
              <span class="stock-pill ${stockClass}">${stockLabel}</span>
              ${l.sku ? `<span class="badge">SKU: ${escapeHtml(l.sku)}</span>` : ''}
            </div>
            <div class="biz-specs-line">
              <strong>${formatMoney(l.price)}</strong>
              ${l.mrp ? ` <span class="price-mrp">${formatMoney(l.mrp)}</span>` : ''}
              &bull; ${escapeHtml(l.processor_model)}
              &bull; ${l.ram_gb}GB ${escapeHtml(l.ram_type)}
              &bull; ${formatStorage(l.storage_gb)} ${escapeHtml(l.storage_type)}
              &bull; ${escapeHtml(l.gpu_model)}
            </div>
            <div class="biz-specs-line">
              ${l.display_size_inch}" ${escapeHtml(l.display_resolution)} (${l.refresh_rate_hz}Hz ${escapeHtml(l.panel_type)})
              &bull; ${escapeHtml(l.os)}
              &bull; ${l.weight_kg} kg
              &bull; ${l.battery_life_hours} hrs battery
              &bull; ${escapeHtml(l.condition)}
            </div>
          </div>

          <div class="biz-actions">
            <div class="biz-stock-controls">
              <label style="font-size:0.78rem; color:var(--muted)">Qty:</label>
              <input type="number" min="0" value="${l.stock_qty}" data-qty-input="${l.id}" />
              <button type="button" class="btn btn-outline btn-sm" data-save-qty="${l.id}">Update Stock</button>
              ${
                l.is_out_of_stock
                  ? `<button type="button" class="btn btn-success-outline btn-sm" data-toggle-oos="${l.id}" data-next-oos="0">Restock (5)</button>`
                  : `<button type="button" class="btn btn-danger-outline btn-sm" data-toggle-oos="${l.id}" data-next-oos="1">Mark Out of Stock</button>`
              }
            </div>
            <div class="biz-btn-row">
              <button type="button" class="btn btn-outline btn-sm" data-edit-laptop="${l.id}">Edit All Specs</button>
              <button type="button" class="btn btn-danger-outline btn-sm" data-delete-laptop="${l.id}">Delete</button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function renderPortsCheckboxes(selectedPorts) {
  const selected = new Set(selectedPorts || []);
  const wrap = document.getElementById('fPortsGroup');
  wrap.innerHTML = ALL_PORTS_OPTIONS.map(
    (p) => `
    <label class="checkbox-label">
      <input type="checkbox" name="ports" value="${escapeHtml(p)}" ${selected.has(p) ? 'checked' : ''} />
      <span>${escapeHtml(p)}</span>
    </label>
  `
  ).join('');
}

function openLaptopModal(laptop = null) {
  state.editingLaptopId = laptop ? laptop.id : null;
  document.getElementById('laptopModalTitle').textContent = laptop
    ? `Edit ${laptop.brand} ${laptop.model_name}`
    : 'Add New Laptop to Your Shop';
  document.getElementById('laptopFormAlert').classList.add('hidden');

  document.getElementById('fBrand').value = laptop?.brand || 'Lenovo';
  document.getElementById('fModel').value = laptop?.model_name || '';
  document.getElementById('fCategory').value = laptop?.category || 'Ultrabook';
  document.getElementById('fPrice').value = laptop?.price ?? '';
  document.getElementById('fMrp').value = laptop?.mrp ?? '';
  document.getElementById('fSku').value = laptop?.sku || '';
  document.getElementById('fStockQty').value = laptop?.stock_qty ?? 5;
  document.getElementById('fOutOfStock').checked = Boolean(laptop?.is_out_of_stock);
  document.getElementById('fCondition').value = laptop?.condition || 'New';
  document.getElementById('fColor').value = laptop?.color || 'Space Gray';
  document.getElementById('fWarranty').value = laptop?.warranty_months ?? 12;

  document.getElementById('fProcBrand').value = laptop?.processor_brand || 'Intel';
  document.getElementById('fProcTier').value = laptop?.processor_tier || 'Core Ultra 7';
  document.getElementById('fProcModel').value = laptop?.processor_model || '';
  document.getElementById('fRamGb').value = String(laptop?.ram_gb ?? 16);
  document.getElementById('fRamType').value = laptop?.ram_type || 'LPDDR5X';
  document.getElementById('fStorageGb').value = String(laptop?.storage_gb ?? 512);
  document.getElementById('fStorageType').value = laptop?.storage_type || 'NVMe PCIe 4.0 SSD';

  document.getElementById('fDisplaySize').value = laptop?.display_size_inch ?? 14.0;
  document.getElementById('fResTier').value = laptop?.display_resolution_tier || 'Full HD';
  document.getElementById('fDisplayRes').value = laptop?.display_resolution || 'FHD+ (1920x1200)';
  document.getElementById('fPanelType').value = laptop?.panel_type || 'IPS';
  document.getElementById('fRefreshRate').value = String(laptop?.refresh_rate_hz ?? 60);
  document.getElementById('fGraphicsType').value = laptop?.graphics_type || 'Integrated';
  document.getElementById('fGpuModel').value = laptop?.gpu_model || 'Intel Arc Graphics';
  document.getElementById('fTouchscreen').checked = Boolean(laptop?.touchscreen);
  document.getElementById('fAntiGlare').checked = laptop ? Boolean(laptop.anti_glare) : true;

  document.getElementById('fOs').value = laptop?.os || 'Windows 11 Home';
  document.getElementById('fWeight').value = laptop?.weight_kg ?? 1.4;
  document.getElementById('fBatteryHours').value = laptop?.battery_life_hours ?? 12;
  document.getElementById('fBatteryWh').value = laptop?.battery_wh ?? 60;
  document.getElementById('fDescription').value = laptop?.description || '';

  renderPortsCheckboxes(laptop?.ports_features || []);
  document.getElementById('laptopFormModal').classList.remove('hidden');
}

async function handleSaveLaptop(e) {
  e.preventDefault();
  const alertEl = document.getElementById('laptopFormAlert');
  alertEl.classList.add('hidden');

  const ports = [...document.querySelectorAll('#fPortsGroup input[name="ports"]:checked')].map(
    (el) => el.value
  );
  const stockQty = Number(document.getElementById('fStockQty').value);
  const isOut = document.getElementById('fOutOfStock').checked || stockQty <= 0;

  const payload = {
    brand: document.getElementById('fBrand').value,
    model_name: document.getElementById('fModel').value.trim(),
    category: document.getElementById('fCategory').value,
    price: Number(document.getElementById('fPrice').value),
    mrp: document.getElementById('fMrp').value ? Number(document.getElementById('fMrp').value) : null,
    sku: document.getElementById('fSku').value.trim(),
    stock_qty: isOut ? 0 : stockQty,
    is_out_of_stock: isOut,
    condition: document.getElementById('fCondition').value,
    color: document.getElementById('fColor').value.trim(),
    warranty_months: Number(document.getElementById('fWarranty').value || 12),

    processor_brand: document.getElementById('fProcBrand').value,
    processor_tier: document.getElementById('fProcTier').value,
    processor_model: document.getElementById('fProcModel').value.trim(),
    ram_gb: Number(document.getElementById('fRamGb').value),
    ram_type: document.getElementById('fRamType').value,
    storage_gb: Number(document.getElementById('fStorageGb').value),
    storage_type: document.getElementById('fStorageType').value,

    display_size_inch: Number(document.getElementById('fDisplaySize').value),
    display_resolution_tier: document.getElementById('fResTier').value,
    display_resolution: document.getElementById('fDisplayRes').value.trim(),
    panel_type: document.getElementById('fPanelType').value,
    refresh_rate_hz: Number(document.getElementById('fRefreshRate').value),
    graphics_type: document.getElementById('fGraphicsType').value,
    gpu_model: document.getElementById('fGpuModel').value.trim(),
    touchscreen: document.getElementById('fTouchscreen').checked,
    anti_glare: document.getElementById('fAntiGlare').checked,

    os: document.getElementById('fOs').value,
    weight_kg: Number(document.getElementById('fWeight').value),
    battery_life_hours: Number(document.getElementById('fBatteryHours').value),
    battery_wh: Number(document.getElementById('fBatteryWh').value || 60),
    ports_features: ports,
    description: document.getElementById('fDescription').value.trim()
  };

  try {
    if (state.editingLaptopId) {
      await apiFetch(`/api/business/laptops/${state.editingLaptopId}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      showToast('Laptop updated in your shop.');
    } else {
      await apiFetch('/api/business/laptops', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      showToast('New laptop added to your shop.');
    }
    document.getElementById('laptopFormModal').classList.add('hidden');
    await loadBusinessDashboard();
  } catch (err) {
    alertEl.textContent = err.message;
    alertEl.classList.remove('hidden');
  }
}

// --- Event Binding ---
function bindEvents() {
  // Portal tabs & auth mode
  document.querySelectorAll('.portal-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.authRole = btn.dataset.role;
      showAuthError('');
      syncAuthFormUI();
    });
  });

  document.getElementById('modeSignInBtn').addEventListener('click', () => {
    state.authMode = 'login';
    showAuthError('');
    syncAuthFormUI();
  });

  document.getElementById('modeRegisterBtn').addEventListener('click', () => {
    state.authMode = 'register';
    showAuthError('');
    syncAuthFormUI();
  });

  document.getElementById('authForm').addEventListener('submit', handleAuthSubmit);

  // Quick demo buttons
  document.getElementById('authView').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-demo-email]');
    if (!btn) return;
    state.authRole = btn.dataset.demoRole;
    state.authMode = 'login';
    syncAuthFormUI();
    document.getElementById('authEmail').value = btn.dataset.demoEmail;
    document.getElementById('authPassword').value = 'Demo@123';
    document.getElementById('authForm').requestSubmit();
  });

  // Logout
  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    clearSession();
    state.filters = createDefaultFilters();
    showAuthView();
    showToast('Logged out.');
  });

  // Customer Search & Sort
  const runSearch = () => {
    state.filters.q = document.getElementById('globalSearchInput').value;
    loadCustomerCatalog();
  };
  document.getElementById('globalSearchBtn').addEventListener('click', runSearch);
  document.getElementById('globalSearchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') runSearch();
  });

  document.getElementById('sortSelect').addEventListener('change', (e) => {
    state.filters.sort = e.target.value;
    loadCustomerCatalog();
  });

  const resetAllFilters = () => {
    state.filters = createDefaultFilters();
    document.getElementById('globalSearchInput').value = '';
    document.getElementById('sortSelect').value = 'featured';
    loadCustomerCatalog();
  };
  document.getElementById('clearFiltersBtn').addEventListener('click', resetAllFilters);
  document.getElementById('emptyResetBtn').addEventListener('click', resetAllFilters);

  document.getElementById('mobileFilterToggle').addEventListener('click', () => {
    document.getElementById('filterSidebar').classList.toggle('open-mobile');
  });

  // Customer Sidebar Filters delegation
  document.getElementById('filterGroups').addEventListener('click', (e) => {
    const toggleBtn = e.target.closest('[data-toggle-group]');
    if (toggleBtn) {
      const key = toggleBtn.dataset.toggleGroup;
      if (state.collapsedGroups.has(key)) state.collapsedGroups.delete(key);
      else state.collapsedGroups.add(key);
      renderFilterSidebar();
      return;
    }

    const pricePreset = e.target.closest('[data-price-min]');
    if (pricePreset) {
      const min = pricePreset.dataset.priceMin;
      const max = pricePreset.dataset.priceMax;
      if (String(state.filters.minPrice) === min && String(state.filters.maxPrice) === max) {
        state.filters.minPrice = '';
        state.filters.maxPrice = '';
      } else {
        state.filters.minPrice = min;
        state.filters.maxPrice = max;
      }
      loadCustomerCatalog();
      return;
    }

    if (e.target.id === 'applyPriceBtn') {
      state.filters.minPrice = document.getElementById('fltMinPrice').value.trim();
      state.filters.maxPrice = document.getElementById('fltMaxPrice').value.trim();
      loadCustomerCatalog();
      return;
    }

    if (e.target.id === 'applyWeightBtn') {
      state.filters.maxWeight = document.getElementById('fltMaxWeight').value.trim();
      loadCustomerCatalog();
      return;
    }

    if (e.target.id === 'applyBatteryBtn') {
      state.filters.minBattery = document.getElementById('fltMinBattery').value.trim();
      loadCustomerCatalog();
    }
  });

  document.getElementById('filterGroups').addEventListener('change', (e) => {
    const input = e.target;
    if (input.dataset.filterArray) {
      const key = input.dataset.filterArray;
      const val = input.dataset.numeric === '1' ? Number(input.value) : input.value;
      if (input.checked) {
        if (!state.filters[key].includes(val)) state.filters[key].push(val);
      } else {
        state.filters[key] = state.filters[key].filter((x) => x !== val);
      }
      loadCustomerCatalog();
      return;
    }

    if (input.id === 'fltIncludeOos') {
      state.filters.includeOutOfStock = input.checked;
      loadCustomerCatalog();
    } else if (input.id === 'fltOnSale') {
      state.filters.onSale = input.checked;
      loadCustomerCatalog();
    } else if (input.dataset.rating) {
      state.filters.minRating = input.checked ? input.dataset.rating : '';
      loadCustomerCatalog();
    } else if (input.id === 'fltTouchscreen') {
      state.filters.touchscreen = input.checked ? '1' : '';
      loadCustomerCatalog();
    } else if (input.id === 'fltAntiGlare') {
      state.filters.antiGlare = input.checked ? '1' : '';
      loadCustomerCatalog();
    }
  });

  // Product detail modal
  document.getElementById('productGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-detail]');
    if (btn) openProductDetailModal(Number(btn.dataset.openDetail));
  });
  document.getElementById('closeDetailModal').addEventListener('click', () => {
    document.getElementById('detailModal').classList.add('hidden');
  });

  // Business Dashboard controls
  document.querySelectorAll('.status-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.status-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.bizStatusFilter = btn.dataset.status;
      loadBusinessDashboard();
    });
  });

  let bizTimer;
  document.getElementById('bizSearchInput').addEventListener('input', (e) => {
    state.bizSearch = e.target.value;
    clearTimeout(bizTimer);
    bizTimer = setTimeout(loadBusinessDashboard, 220);
  });

  document.getElementById('addLaptopBtn').addEventListener('click', () => openLaptopModal(null));
  document.getElementById('closeLaptopModal').addEventListener('click', () => {
    document.getElementById('laptopFormModal').classList.add('hidden');
  });
  document.getElementById('cancelLaptopModal').addEventListener('click', () => {
    document.getElementById('laptopFormModal').classList.add('hidden');
  });
  document.getElementById('laptopForm').addEventListener('submit', handleSaveLaptop);

  // Sync stock qty & out of stock checkbox inside modal
  document.getElementById('fOutOfStock').addEventListener('change', (e) => {
    const qtyEl = document.getElementById('fStockQty');
    if (e.target.checked) {
      qtyEl.value = 0;
    } else if (Number(qtyEl.value) <= 0) {
      qtyEl.value = 5;
    }
  });
  document.getElementById('fStockQty').addEventListener('input', (e) => {
    document.getElementById('fOutOfStock').checked = Number(e.target.value) <= 0;
  });

  // Business inventory list row actions
  document.getElementById('bizInventoryList').addEventListener('click', async (e) => {
    const saveQtyBtn = e.target.closest('[data-save-qty]');
    if (saveQtyBtn) {
      const id = Number(saveQtyBtn.dataset.saveQty);
      const qtyInput = document.querySelector(`[data-qty-input="${id}"]`);
      const qty = Number(qtyInput.value);
      try {
        await apiFetch(`/api/business/laptops/${id}/stock`, {
          method: 'PATCH',
          body: JSON.stringify({ stock_qty: qty, is_out_of_stock: qty <= 0 })
        });
        showToast(qty <= 0 ? 'Marked as Out of Stock.' : `Stock updated to ${qty}.`);
        await loadBusinessDashboard();
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    const oosBtn = e.target.closest('[data-toggle-oos]');
    if (oosBtn) {
      const id = Number(oosBtn.dataset.toggleOos);
      const nextOos = oosBtn.dataset.nextOos === '1';
      try {
        await apiFetch(`/api/business/laptops/${id}/stock`, {
          method: 'PATCH',
          body: JSON.stringify({ stock_qty: nextOos ? 0 : 5, is_out_of_stock: nextOos })
        });
        showToast(nextOos ? 'Laptop marked as Out of Stock.' : 'Laptop restocked (5 units).');
        await loadBusinessDashboard();
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    const editBtn = e.target.closest('[data-edit-laptop]');
    if (editBtn) {
      const id = Number(editBtn.dataset.editLaptop);
      const item = state.bizLaptops.find((x) => x.id === id);
      if (item) openLaptopModal(item);
      return;
    }

    const delBtn = e.target.closest('[data-delete-laptop]');
    if (delBtn) {
      const id = Number(delBtn.dataset.deleteLaptop);
      if (!confirm('Remove this laptop from your shop inventory?')) return;
      try {
        await apiFetch(`/api/business/laptops/${id}`, { method: 'DELETE' });
        showToast('Laptop removed.');
        await loadBusinessDashboard();
      } catch (err) {
        showToast(err.message);
      }
    }
  });

  // Edit Shop Modal
  document.getElementById('editShopBtn').addEventListener('click', () => {
    if (!state.shop) return;
    document.getElementById('sName').value = state.shop.shop_name;
    document.getElementById('sCity').value = state.shop.city;
    document.getElementById('sPhone').value = state.shop.phone;
    document.getElementById('sAddress').value = state.shop.address;
    document.getElementById('sDesc').value = state.shop.description || '';
    document.getElementById('shopFormAlert').classList.add('hidden');
    document.getElementById('shopEditModal').classList.remove('hidden');
  });

  const closeShopModal = () => document.getElementById('shopEditModal').classList.add('hidden');
  document.getElementById('closeShopEditModal').addEventListener('click', closeShopModal);
  document.getElementById('cancelShopEdit').addEventListener('click', closeShopModal);

  document.getElementById('shopEditForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/business/shop', {
        method: 'PUT',
        body: JSON.stringify({
          shop_name: document.getElementById('sName').value.trim(),
          city: document.getElementById('sCity').value.trim(),
          phone: document.getElementById('sPhone').value.trim(),
          address: document.getElementById('sAddress').value.trim(),
          description: document.getElementById('sDesc').value.trim()
        })
      });
      state.shop = res.shop;
      closeShopModal();
      await loadBusinessDashboard();
      showToast('Shop profile updated.');
    } catch (err) {
      const alertEl = document.getElementById('shopFormAlert');
      alertEl.textContent = err.message;
      alertEl.classList.remove('hidden');
    }
  });
}

init();
