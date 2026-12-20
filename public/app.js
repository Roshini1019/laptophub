const TOKEN_KEY = 'laptophub_auth_token';
const SAVED_KEY = 'laptophub_saved_models';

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
    status: 'all',
    sort: 'featured'
  };
}

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  user: null,
  shop: null,
  authRole: 'customer',
  authMode: 'login',

  // Customer state
  custFilters: createDefaultFilters(),
  custFacets: null,
  custProducts: [],
  custStats: { listings: 0, models: 0, shops: 0 },
  custCollapsed: new Set(['panelTypes', 'refreshRates', 'ports', 'ramTypes', 'storageTypes', 'cities']),
  savedGroups: loadSavedGroups(),
  compareGroups: [],
  custReservations: [],

  // Business (Shopkeeper) state — uses the exact same Amazon-style filter object!
  bizFilters: createDefaultFilters(),
  bizFacets: null,
  bizLaptops: [],
  bizSummary: null,
  bizCollapsed: new Set(['panelTypes', 'refreshRates', 'ports', 'ramTypes', 'storageTypes']),
  bizViewMode: 'cards',
  bizWorkspaceTab: 'inventory',
  bizReservations: [],
  editingLaptopId: null
};

function loadSavedGroups() {
  try {
    return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
  } catch {
    return [];
  }
}

function persistSavedGroups() {
  localStorage.setItem(SAVED_KEY, JSON.stringify(state.savedGroups));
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

// --- Studio Laptop SVG Illustration Generator ---
function getChassisColors(laptop) {
  const c = (laptop.color || '').toLowerCase();
  if (c.includes('black') || c.includes('obsidian') || c.includes('midnight') || c.includes('carbon')) {
    return { shell: '#1e293b', bezel: '#090d16', deck: '#334155', base: '#0f172a' };
  }
  if (c.includes('blue') || c.includes('sapphire')) {
    return { shell: '#1e3a5f', bezel: '#0b1628', deck: '#2b4c7e', base: '#152842' };
  }
  if (c.includes('starlight') || c.includes('white') || c.includes('pearl')) {
    return { shell: '#e2e8f0', bezel: '#1e293b', deck: '#cbd5e1', base: '#94a3b8' };
  }
  return { shell: '#94a3b8', bezel: '#111827', deck: '#cbd5e1', base: '#64748b' };
}

function renderLaptopStudioSvg(laptop) {
  const colors = getChassisColors(laptop);
  const isGaming = laptop.category === 'Gaming';
  const isCreator = laptop.category === 'Creator' || laptop.panel_type === 'OLED';
  const isApple = laptop.brand === 'Apple';
  const isThinkPad = laptop.brand === 'Lenovo' && laptop.model_name.toLowerCase().includes('thinkpad');

  let gradStart = '#0f172a';
  let gradMid = '#2563eb';
  let gradEnd = '#38bdf8';
  if (isGaming) {
    gradStart = '#140b29';
    gradMid = '#be123c';
    gradEnd = '#f97316';
  } else if (isCreator) {
    gradStart = '#0f172a';
    gradMid = '#7c3aed';
    gradEnd = '#ec4899';
  } else if (isApple) {
    gradStart = '#0c4a6e';
    gradMid = '#0284c7';
    gradEnd = '#f59e0b';
  }

  const uid = `g_${laptop.id}_${Math.random().toString(36).slice(2, 6)}`;
  const keyStroke = isGaming ? '#f43f5e' : '#94a3b8';

  return `
    <svg viewBox="0 0 210 132" width="188" height="118" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${gradStart}"/>
          <stop offset="55%" stop-color="${gradMid}"/>
          <stop offset="100%" stop-color="${gradEnd}"/>
        </linearGradient>
      </defs>
      <!-- Outer Lid -->
      <rect x="28" y="8" width="154" height="88" rx="7" fill="${colors.bezel}" stroke="${colors.shell}" stroke-width="2.5"/>
      <!-- Glowing Screen -->
      <rect x="34" y="14" width="142" height="76" rx="3" fill="url(#${uid})"/>
      <!-- Abstract Wallpaper Curves -->
      <path d="M34 68 Q75 40 112 58 T176 42 L176 90 L34 90 Z" fill="rgba(255,255,255,0.16)"/>
      <circle cx="148" cy="34" r="14" fill="rgba(255,255,255,0.18)"/>
      ${isApple ? `<rect x="96" y="14" width="18" height="4" rx="1.5" fill="${colors.bezel}"/>` : ''}
      <!-- Screen Spec Callout -->
      <rect x="42" y="23" width="76" height="18" rx="4" fill="rgba(15,23,42,0.7)"/>
      <text x="48" y="35" fill="#fff" font-size="8.5" font-weight="700" font-family="sans-serif">${laptop.display_size_inch}" ${escapeHtml(laptop.panel_type)} ${laptop.refresh_rate_hz}Hz</text>
      ${
        laptop.graphics_type === 'Dedicated'
          ? `<rect x="42" y="46" width="60" height="15" rx="4" fill="rgba(16,185,129,0.88)"/>
             <text x="47" y="56.5" fill="#fff" font-size="7.5" font-weight="800" font-family="sans-serif">RTX / GPU</text>`
          : ''
      }
      <!-- Keyboard Deck Perspective -->
      <polygon points="28,96 182,96 202,118 8,118" fill="${colors.deck}" stroke="${colors.shell}" stroke-width="1"/>
      <!-- Keyboard Keys Grid -->
      <line x1="36" y1="101" x2="174" y2="101" stroke="${keyStroke}" stroke-width="2" stroke-dasharray="7 3" opacity="0.85"/>
      <line x1="31" y1="105" x2="179" y2="105" stroke="${keyStroke}" stroke-width="2" stroke-dasharray="8 3" opacity="0.85"/>
      ${isThinkPad ? `<circle cx="105" cy="103" r="2.2" fill="#ef4444"/>` : ''}
      <!-- Trackpad -->
      <rect x="82" y="109" width="46" height="7" rx="2" fill="rgba(15,23,42,0.22)"/>
      <!-- Front Lip -->
      <rect x="8" y="118" width="194" height="5" rx="2.5" fill="${colors.base}"/>
      <rect x="92" y="118" width="26" height="2" rx="1" fill="${colors.shell}"/>
    </svg>
  `;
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
  document.getElementById('customerHeaderActions').classList.add('hidden');
  document.getElementById('businessHeaderActions').classList.add('hidden');
  document.getElementById('subnavRibbon').classList.add('hidden');
  document.getElementById('compareTray').classList.add('hidden');
  syncAuthFormUI();
}

async function enterAuthenticatedView() {
  document.getElementById('authView').classList.add('hidden');
  document.getElementById('topbarUserWrap').classList.remove('hidden');
  document.getElementById('topbarSearchWrap').classList.remove('hidden');
  document.getElementById('subnavRibbon').classList.remove('hidden');

  const roleBadge = document.getElementById('userRoleBadge');
  roleBadge.textContent = state.user.role === 'business' ? 'Shopkeeper' : 'Customer';
  roleBadge.className = `role-badge ${state.user.role}`;

  document.getElementById('userDisplayName').textContent = state.user.full_name;
  document.getElementById('userSubLabel').textContent =
    state.user.role === 'business' && state.shop
      ? `${state.shop.shop_name} (${state.shop.city})`
      : state.user.email;

  if (state.user.role === 'customer') {
    document.getElementById('businessView').classList.add('hidden');
    document.getElementById('businessHeaderActions').classList.add('hidden');
    document.getElementById('customerView').classList.remove('hidden');
    document.getElementById('customerHeaderActions').classList.remove('hidden');
    syncSearchControlsFromFilters(state.custFilters);
    updateCustomerBadges();
    await Promise.all([loadCustomerCatalog(), loadCustomerReservations()]);
  } else {
    document.getElementById('customerView').classList.add('hidden');
    document.getElementById('customerHeaderActions').classList.add('hidden');
    document.getElementById('compareTray').classList.add('hidden');
    document.getElementById('businessView').classList.remove('hidden');
    document.getElementById('businessHeaderActions').classList.remove('hidden');
    syncSearchControlsFromFilters(state.bizFilters);
    await Promise.all([loadBusinessDashboard(), loadBusinessReservations()]);
  }
}

function getActiveRoleFilters() {
  return state.user?.role === 'business' ? state.bizFilters : state.custFilters;
}

function reloadActiveRoleView() {
  if (state.user?.role === 'business') {
    return loadBusinessDashboard();
  }
  return loadCustomerCatalog();
}

function syncSearchControlsFromFilters(filters) {
  document.getElementById('globalSearchInput').value = filters.q || '';
  document.getElementById('searchCategoryScope').value =
    filters.categories.length === 1 ? filters.categories[0] : '';
  syncSubnavActiveState(filters);
}

function syncSubnavActiveState(filters) {
  document.querySelectorAll('#subnavRibbon .subnav-chip').forEach((btn) => {
    const q = btn.dataset.quick;
    let isActive = false;
    if (q === 'all') {
      isActive =
        !filters.categories.length &&
        !filters.panelTypes.length &&
        !filters.maxPrice &&
        !filters.maxWeight &&
        !filters.minBattery &&
        !filters.onSale;
    } else if (q.startsWith('cat:')) {
      isActive = filters.categories.includes(q.slice(4));
    } else if (q.startsWith('panel:')) {
      isActive = filters.panelTypes.includes(q.slice(6));
    } else if (q === 'under1000') {
      isActive = String(filters.maxPrice) === '1000';
    } else if (q === 'ultralight') {
      isActive = String(filters.maxWeight) === '1.2';
    } else if (q === 'allday') {
      isActive = String(filters.minBattery) === '12';
    } else if (q === 'deals') {
      isActive = Boolean(filters.onSale);
    }
    btn.classList.toggle('active', isActive);
  });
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
            <small>${escapeHtml(data.customer.email)} — Search all shops</small>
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
          <span>Open Seller Suite &rarr;</span>
        </button>
      `
      )
      .join('');
  } catch {
    // ignore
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
    submitBtn.textContent = isBiz ? 'Sign In to Business Seller Suite' : 'Sign In as Customer';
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

// --- SHARED AMAZON-STYLE FILTER ENGINE (Used by BOTH Customer & Shopkeeper) ---
function buildFilterQueryString(f, includeStatus = false) {
  const p = new URLSearchParams();

  if (includeStatus && f.status) p.set('status', f.status);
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

function renderSharedFilterSidebar({ role, containerId, filters, facets, collapsedGroups, summary }) {
  const container = document.getElementById(containerId);
  const f = filters;
  const fc = facets || {};
  const prefix = role === 'business' ? 'biz' : 'cust';

  const makeCheckboxGroup = (key, title, items, formatter = (v) => v, isNumeric = false) => {
    const collapsed = collapsedGroups.has(key) ? 'collapsed' : '';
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
          ${optionsHtml || '<small class="muted">No matching options</small>'}
        </div>
      </div>
    `;
  };

  const makeStaticBracketGroup = (key, title, options) => {
    const collapsed = collapsedGroups.has(key) ? 'collapsed' : '';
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

  const topAvailabilitySection =
    role === 'business'
      ? `
      <div class="filter-group ${collapsedGroups.has('stockStatus') ? 'collapsed' : ''}">
        <button type="button" class="filter-group-head" data-toggle-group="stockStatus">
          <span>Shop Stock Status</span>
          <span>${collapsedGroups.has('stockStatus') ? '+' : '−'}</span>
        </button>
        <div class="filter-group-body">
          ${[
            { value: 'all', label: 'All Shop Laptops', count: summary?.total ?? 0 },
            { value: 'in_stock', label: 'In Stock Only', count: summary?.inStock ?? 0 },
            { value: 'low_stock', label: 'Low Stock (≤ 3 units)', count: summary?.lowStock ?? 0 },
            { value: 'out_of_stock', label: 'Out of Stock Only', count: summary?.outOfStock ?? 0 }
          ]
            .map(
              (s) => `
              <label class="filter-option">
                <span class="filter-option-left">
                  <input type="radio" name="${prefix}_status" data-biz-status="${s.value}" ${f.status === s.value ? 'checked' : ''} />
                  <span>${s.label}</span>
                </span>
                <span class="filter-count">${s.count}</span>
              </label>
            `
            )
            .join('')}
          <label class="filter-option" style="margin-top:4px; padding-top:4px; border-top:1px dashed var(--border);">
            <span class="filter-option-left">
              <input type="checkbox" data-flt-flag="onSale" ${f.onSale ? 'checked' : ''} />
              <span>Discounted / On Sale Only</span>
            </span>
          </label>
        </div>
      </div>
    `
      : `
      <div class="filter-group ${collapsedGroups.has('availability') ? 'collapsed' : ''}">
        <button type="button" class="filter-group-head" data-toggle-group="availability">
          <span>Availability &amp; Deals</span>
          <span>${collapsedGroups.has('availability') ? '+' : '−'}</span>
        </button>
        <div class="filter-group-body">
          <label class="filter-option">
            <span class="filter-option-left">
              <input type="checkbox" data-flt-flag="includeOutOfStock" ${f.includeOutOfStock ? 'checked' : ''} />
              <span>Include Out-of-Stock items</span>
            </span>
          </label>
          <label class="filter-option">
            <span class="filter-option-left">
              <input type="checkbox" data-flt-flag="onSale" ${f.onSale ? 'checked' : ''} />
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
    `;

  const shopLocationSections =
    role === 'customer'
      ? `
      ${makeCheckboxGroup(
        'shopIds',
        'Shop / Seller',
        (fc.shops || []).map((s) => ({ value: s.id, label: `${s.shop_name} (${s.city})`, count: s.count })),
        (v) => v,
        true
      )}
      ${makeCheckboxGroup('cities', 'Shop City', fc.cities)}
    `
      : '';

  container.innerHTML = `
    ${topAvailabilitySection}

    <div class="filter-group ${collapsedGroups.has('price') ? 'collapsed' : ''}">
      <button type="button" class="filter-group-head" data-toggle-group="price">
        <span>Cost / Price Range ($)</span>
        <span>${collapsedGroups.has('price') ? '+' : '−'}</span>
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
          <input data-range-min-price type="number" min="0" placeholder="Min $" value="${escapeHtml(f.minPrice)}" />
          <input data-range-max-price type="number" min="0" placeholder="Max $" value="${escapeHtml(f.maxPrice)}" />
          <button data-apply-price type="button" class="btn btn-outline btn-sm">Go</button>
        </div>
      </div>
    </div>

    ${makeCheckboxGroup('brands', 'Brand', fc.brands)}
    ${makeCheckboxGroup('rams', 'RAM Size', fc.rams, (v) => `${v} GB`, true)}
    ${makeCheckboxGroup('storages', 'Storage Capacity', fc.storages, (v) => formatStorage(v), true)}
    ${makeCheckboxGroup('oses', 'Operating System (OS)', fc.oses)}
    ${makeCheckboxGroup('processorBrands', 'Processor Brand', fc.processorBrands)}
    ${makeCheckboxGroup('processorTiers', 'Processor Series', fc.processorTiers)}

    <div class="filter-group ${collapsedGroups.has('weightBrackets') ? 'collapsed' : ''}">
      <button type="button" class="filter-group-head" data-toggle-group="weightBrackets">
        <span>Laptop Weight</span>
        <span>${collapsedGroups.has('weightBrackets') ? '+' : '−'}</span>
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
          <input data-range-max-weight type="number" step="0.1" min="0.5" placeholder="Max kg" value="${escapeHtml(f.maxWeight)}" />
          <span class="muted" style="font-size:0.75rem">kg max</span>
          <button data-apply-weight type="button" class="btn btn-outline btn-sm">Go</button>
        </div>
      </div>
    </div>

    <div class="filter-group ${collapsedGroups.has('batteryBrackets') ? 'collapsed' : ''}">
      <button type="button" class="filter-group-head" data-toggle-group="batteryBrackets">
        <span>Battery Life</span>
        <span>${collapsedGroups.has('batteryBrackets') ? '+' : '−'}</span>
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
          <input data-range-min-battery type="number" step="0.5" min="1" placeholder="Min hrs" value="${escapeHtml(f.minBattery)}" />
          <span class="muted" style="font-size:0.75rem">hrs min</span>
          <button data-apply-battery type="button" class="btn btn-outline btn-sm">Go</button>
        </div>
      </div>
    </div>

    ${makeCheckboxGroup('graphicsTypes', 'Graphics Type', fc.graphicsTypes)}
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
    ${makeCheckboxGroup('resolutionTiers', 'Display Resolution', fc.resolutionTiers)}
    ${makeCheckboxGroup('panelTypes', 'Display Panel Type', fc.panelTypes)}
    ${makeCheckboxGroup('refreshRates', 'Refresh Rate', fc.refreshRates, (v) => `${v} Hz`, true)}

    <div class="filter-group ${collapsedGroups.has('displayExtras') ? 'collapsed' : ''}">
      <button type="button" class="filter-group-head" data-toggle-group="displayExtras">
        <span>Screen Features</span>
        <span>${collapsedGroups.has('displayExtras') ? '+' : '−'}</span>
      </button>
      <div class="filter-group-body">
        <label class="filter-option">
          <span class="filter-option-left">
            <input type="checkbox" data-flt-screen="touchscreen" ${f.touchscreen === '1' ? 'checked' : ''} />
            <span>Touchscreen Only</span>
          </span>
        </label>
        <label class="filter-option">
          <span class="filter-option-left">
            <input type="checkbox" data-flt-screen="antiGlare" ${f.antiGlare === '1' ? 'checked' : ''} />
            <span>Anti-Glare Display</span>
          </span>
        </label>
      </div>
    </div>

    ${makeCheckboxGroup('categories', 'Category / Use Case', fc.categories)}
    ${makeCheckboxGroup('ramTypes', 'RAM Type', fc.ramTypes)}
    ${makeCheckboxGroup('storageTypes', 'Storage Type', fc.storageTypes)}
    ${makeCheckboxGroup('ports', 'Ports & Connectivity', fc.ports)}
    ${makeCheckboxGroup('conditions', 'Condition', fc.conditions)}
    ${shopLocationSections}
  `;
}

function bindSharedSidebarEvents({ containerId, getFilters, getCollapsed, rerenderOnly, reload }) {
  const el = document.getElementById(containerId);

  el.addEventListener('click', (e) => {
    const f = getFilters();
    const collapsed = getCollapsed();

    const toggleBtn = e.target.closest('[data-toggle-group]');
    if (toggleBtn) {
      const key = toggleBtn.dataset.toggleGroup;
      if (collapsed.has(key)) collapsed.delete(key);
      else collapsed.add(key);
      rerenderOnly();
      return;
    }

    const pricePreset = e.target.closest('[data-price-min]');
    if (pricePreset) {
      const min = pricePreset.dataset.priceMin;
      const max = pricePreset.dataset.priceMax;
      if (String(f.minPrice) === min && String(f.maxPrice) === max) {
        f.minPrice = '';
        f.maxPrice = '';
      } else {
        f.minPrice = min;
        f.maxPrice = max;
      }
      reload();
      return;
    }

    if (e.target.closest('[data-apply-price]')) {
      f.minPrice = el.querySelector('[data-range-min-price]').value.trim();
      f.maxPrice = el.querySelector('[data-range-max-price]').value.trim();
      reload();
      return;
    }

    if (e.target.closest('[data-apply-weight]')) {
      f.maxWeight = el.querySelector('[data-range-max-weight]').value.trim();
      reload();
      return;
    }

    if (e.target.closest('[data-apply-battery]')) {
      f.minBattery = el.querySelector('[data-range-min-battery]').value.trim();
      reload();
    }
  });

  el.addEventListener('change', (e) => {
    const f = getFilters();
    const input = e.target;

    if (input.dataset.bizStatus) {
      f.status = input.dataset.bizStatus;
      reload();
      return;
    }

    if (input.dataset.filterArray) {
      const key = input.dataset.filterArray;
      const val = input.dataset.numeric === '1' ? Number(input.value) : input.value;
      if (input.checked) {
        if (!f[key].includes(val)) f[key].push(val);
      } else {
        f[key] = f[key].filter((x) => x !== val);
      }
      reload();
      return;
    }

    if (input.dataset.fltFlag === 'includeOutOfStock') {
      f.includeOutOfStock = input.checked;
      reload();
    } else if (input.dataset.fltFlag === 'onSale') {
      f.onSale = input.checked;
      reload();
    } else if (input.dataset.rating) {
      f.minRating = input.checked ? input.dataset.rating : '';
      reload();
    } else if (input.dataset.fltScreen === 'touchscreen') {
      f.touchscreen = input.checked ? '1' : '';
      reload();
    } else if (input.dataset.fltScreen === 'antiGlare') {
      f.antiGlare = input.checked ? '1' : '';
      reload();
    }
  });
}

function renderActiveFilterChips({ filters, facets, barId, onReload }) {
  const bar = document.getElementById(barId);
  const f = filters;
  const chips = [];

  if (f.status && f.status !== 'all') {
    const labels = { in_stock: 'In Stock Only', low_stock: 'Low Stock', out_of_stock: 'Out of Stock Only' };
    chips.push({ label: `Stock: ${labels[f.status] || f.status}`, clear: () => (f.status = 'all') });
  }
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
  if (f.maxWeight !== '') chips.push({ label: `Max Weight: ${f.maxWeight} kg`, clear: () => (f.maxWeight = '') });
  if (f.minBattery !== '') chips.push({ label: `Min Battery: ${f.minBattery} hrs`, clear: () => (f.minBattery = '') });
  if (f.onSale) chips.push({ label: 'On Sale', clear: () => (f.onSale = false) });
  if (f.includeOutOfStock) chips.push({ label: 'Including Out-of-Stock', clear: () => (f.includeOutOfStock = false) });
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
      chips.push({
        label: `${prefix}: ${fmt ? fmt(val) : val}`,
        clear: () => {
          f[key] = f[key].filter((x) => x !== val);
        }
      });
    }
  }

  for (const sid of f.shopIds) {
    const shopMatch = (facets?.shops || []).find((s) => s.id === sid);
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
      chips[Number(btn.dataset.clearChip)].clear();
      syncSearchControlsFromFilters(f);
      onReload();
    });
  });
}

// --- Customer Marketplace ---
async function loadCustomerCatalog() {
  const qs = buildFilterQueryString(state.custFilters, false);
  const data = await apiFetch(`/api/customer/laptops?${qs}`);
  state.custFacets = data.facets;
  state.custProducts = data.products;
  state.custStats = {
    listings: data.totalMatchingListings,
    models: data.totalMatchingModels,
    shops: data.totalShopsRepresented
  };

  syncSearchControlsFromFilters(state.custFilters);
  renderCustomerSidebarOnly();
  renderActiveFilterChips({
    filters: state.custFilters,
    facets: state.custFacets,
    barId: 'custActiveFiltersBar',
    onReload: loadCustomerCatalog
  });
  renderCustomerResults();
}

function renderCustomerSidebarOnly() {
  renderSharedFilterSidebar({
    role: 'customer',
    containerId: 'customerFilterGroups',
    filters: state.custFilters,
    facets: state.custFacets,
    collapsedGroups: state.custCollapsed
  });
}

function updateCustomerBadges() {
  document.getElementById('savedCountBadge').textContent = state.savedGroups.length;
  document.getElementById('compareCountBadge').textContent = state.compareGroups.length;
  document.getElementById('customerOrdersBadge').textContent = state.custReservations.length;
  renderCompareTray();
}

function renderCustomerResults() {
  document.getElementById('custStatModels').textContent = state.custStats.models;
  document.getElementById('custStatShops').textContent = state.custStats.shops;

  document.getElementById('resultsHeadline').textContent = `${state.custStats.models} Matching Laptop ${
    state.custStats.models === 1 ? 'Model' : 'Models'
  }`;
  document.getElementById('resultsSubline').textContent = `Available across ${state.custStats.shops} ${
    state.custStats.shops === 1 ? 'shop' : 'shops'
  } (${state.custStats.listings} shop ${state.custStats.listings === 1 ? 'listing' : 'listings'})`;

  const grid = document.getElementById('productGrid');
  const empty = document.getElementById('customerEmptyState');

  if (!state.custProducts.length) {
    grid.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }

  empty.classList.add('hidden');
  const savedKeys = new Set(state.savedGroups.map((g) => g.group_key));
  const compareKeys = new Set(state.compareGroups.map((g) => g.group_key));

  grid.innerHTML = state.custProducts
    .map((group, idx) => {
      const l = group.primary;
      const inStockCount = group.in_stock_shop_count;
      const hasDiscount = l.mrp && l.mrp > l.price;
      const discountPct = hasDiscount ? Math.round(((l.mrp - l.price) / l.mrp) * 100) : 0;
      const isSaved = savedKeys.has(group.group_key);
      const isCompare = compareKeys.has(group.group_key);

      const shopsHtml = group.available_shops
        .map((s) => {
          const stockClass = s.is_out_of_stock ? 'out' : s.stock_qty <= 3 ? 'low' : 'in';
          const stockText = s.is_out_of_stock
            ? 'Out of Stock'
            : s.stock_qty <= 3
            ? `Only ${s.stock_qty} left`
            : `${s.stock_qty} in stock`;
          return `
            <div class="shop-offer-row ${s.is_out_of_stock ? 'oos' : ''}">
              <div>
                <span class="shop-offer-name">${escapeHtml(s.shop_name)}</span>
                <span class="shop-offer-city">&bull; ${escapeHtml(s.city)} &bull; ${escapeHtml(s.color)} &bull; ${s.warranty_months}m warranty</span>
              </div>
              <div class="shop-offer-right">
                <strong>${formatMoney(s.price)}</strong>
                <span class="stock-pill ${stockClass}">${stockText}</span>
                ${
                  !s.is_out_of_stock
                    ? `<button type="button" class="btn btn-accent btn-sm" data-quick-reserve="${idx}" data-laptop-id="${s.laptop_id}">Reserve Pickup</button>`
                    : ''
                }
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
          <div class="laptop-studio-box">
            <div class="studio-top-row">
              <span class="brand-pill">${escapeHtml(l.brand)}</span>
              <button type="button" class="save-heart-btn ${isSaved ? 'saved' : ''}" data-toggle-save="${idx}" title="${isSaved ? 'Remove from Saved' : 'Save laptop'}">
                ${isSaved ? '&#9829;' : '&#9825;'}
              </button>
            </div>
            <div class="studio-svg-wrap">${renderLaptopStudioSvg(l)}</div>
            <div class="studio-bottom-actions">
              <span>${l.weight_kg} kg &bull; ${l.battery_life_hours}h</span>
              <button type="button" class="compare-check-pill ${isCompare ? 'checked' : ''}" data-toggle-compare="${idx}">
                ${isCompare ? '&#10003; Comparing' : '+ Compare'}
              </button>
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
                  ${hasDiscount ? `<span class="badge badge-deal">-${discountPct}% Deal</span>` : ''}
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
                <span class="price-emi">From ${formatMoney(Math.round(group.lowest_price / 12))}/mo</span>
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
                <button type="button" class="link-btn" data-open-detail="${idx}">Full Specs, Reviews &amp; Shop Addresses &rarr;</button>
              </div>
              <div class="shop-offer-list">${shopsHtml}</div>
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function openProductDetailModal(groupIndex, preselectLaptopId = null) {
  const group = state.custProducts[groupIndex];
  if (!group) return;
  const l = group.primary;

  document.getElementById('detailBrandCat').textContent = `${l.brand} • ${l.category} • ${l.condition}`;
  document.getElementById('detailTitle').textContent = `${l.brand} ${l.model_name}`;

  const fivePct = Math.min(92, Math.round(l.rating * 16));
  const fourPct = 100 - fivePct - 6;

  const shopRows = group.available_shops
    .map((s) => {
      const stockClass = s.is_out_of_stock ? 'out' : s.stock_qty <= 3 ? 'low' : 'in';
      const stockText = s.is_out_of_stock ? 'Out of Stock' : `${s.stock_qty} units available`;
      const isHighlighted = preselectLaptopId === s.laptop_id;
      return `
        <div class="shop-offer-row ${s.is_out_of_stock ? 'oos' : ''}" style="padding:12px; display:block; ${
          isHighlighted ? 'border:2px solid var(--primary);' : ''
        }">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
            <div>
              <div class="shop-offer-name">${escapeHtml(s.shop_name)} (${escapeHtml(s.city)})</div>
              <div class="shop-offer-city">${escapeHtml(s.address)} &bull; Phone: ${escapeHtml(s.phone)}</div>
              <div class="shop-offer-city">Color: ${escapeHtml(s.color)} &bull; Warranty: ${s.warranty_months} months</div>
            </div>
            <div class="shop-offer-right">
              <strong style="font-size:1.12rem">${formatMoney(s.price)}</strong>
              <span class="stock-pill ${stockClass}">${stockText}</span>
            </div>
          </div>
          ${
            !s.is_out_of_stock
              ? `
            <form class="pickup-inline-form" data-reserve-form="${s.laptop_id}">
              <input type="text" name="note" placeholder="Optional pickup note (e.g. Pickup at 5 PM)" />
              <button type="submit" class="btn btn-accent btn-sm">Confirm Store Pickup Hold</button>
            </form>
          `
              : ''
          }
        </div>
      `;
    })
    .join('');

  document.getElementById('detailBody').innerHTML = `
    <div class="detail-top-grid">
      <div class="laptop-studio-box" style="min-height:210px">
        <span class="brand-pill">${escapeHtml(l.brand)}</span>
        <div class="studio-svg-wrap">${renderLaptopStudioSvg(l)}</div>
        <div class="muted" style="font-size:0.78rem">${l.weight_kg} kg &bull; ${l.battery_life_hours} hrs battery</div>
      </div>
      <div>
        <p style="margin-top:0">${escapeHtml(l.description || 'Verified dealer listing.')}</p>
        <div style="display:flex; gap:18px; align-items:center; margin-bottom:10px;">
          <div>
            <strong style="font-size:1.5rem">${l.rating.toFixed(1)} &starf;</strong>
            <div class="muted" style="font-size:0.78rem">${l.review_count} verified ratings</div>
          </div>
          <div style="flex:1">
            <div class="rating-bars">
              <div class="rating-bar-row"><span>5★</span><div class="rating-bar-track"><div class="rating-bar-fill" style="width:${fivePct}%"></div></div><span>${fivePct}%</span></div>
              <div class="rating-bar-row"><span>4★</span><div class="rating-bar-track"><div class="rating-bar-fill" style="width:${fourPct}%"></div></div><span>${fourPct}%</span></div>
              <div class="rating-bar-row"><span>3★</span><div class="rating-bar-track"><div class="rating-bar-fill" style="width:6%"></div></div><span>6%</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>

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

    <h4 style="margin:12px 0 6px">Ports &amp; Connectivity</h4>
    <div class="port-tags">${l.ports_features.map((p) => `<span class="port-tag">${escapeHtml(p)}</span>`).join('')}</div>

    <h4 style="margin:14px 0 8px">Shop Availability &amp; Reserve for Pickup (${group.in_stock_shop_count} in stock)</h4>
    <div class="shop-offer-list">${shopRows}</div>
  `;

  document.getElementById('detailModal').classList.remove('hidden');
}

function renderCompareTray() {
  const tray = document.getElementById('compareTray');
  const itemsWrap = document.getElementById('compareTrayItems');
  if (!state.compareGroups.length || state.user?.role !== 'customer') {
    tray.classList.add('hidden');
    return;
  }
  tray.classList.remove('hidden');
  itemsWrap.innerHTML = state.compareGroups
    .map(
      (g, i) => `
      <span class="compare-tray-pill">
        <span>${escapeHtml(g.primary.brand)} ${escapeHtml(g.primary.model_name)} (${formatMoney(g.lowest_price)})</span>
        <button type="button" data-remove-compare="${i}">&times;</button>
      </span>
    `
    )
    .join('');
}

function openCompareModal() {
  if (state.compareGroups.length < 2) {
    showToast('Select at least 2 laptops to compare side-by-side.');
    return;
  }

  const gs = state.compareGroups;
  const minPrice = Math.min(...gs.map((g) => g.lowest_price));
  const maxRam = Math.max(...gs.map((g) => g.primary.ram_gb));
  const maxStorage = Math.max(...gs.map((g) => g.primary.storage_gb));
  const minWeight = Math.min(...gs.map((g) => g.primary.weight_kg));
  const maxBattery = Math.max(...gs.map((g) => g.primary.battery_life_hours));

  const cols = gs
    .map((g) => `<td><strong>${escapeHtml(g.primary.brand)} ${escapeHtml(g.primary.model_name)}</strong></td>`)
    .join('');

  const row = (label, fn) => `<tr><th>${label}</th>${gs.map((g) => fn(g)).join('')}</tr>`;

  document.getElementById('compareModalBody').innerHTML = `
    <div style="overflow-x:auto">
      <table class="compare-table">
        <thead><tr><th>Specification</th>${cols}</tr></thead>
        <tbody>
          ${row('Best Price', (g) => `<td class="${g.lowest_price === minPrice ? 'compare-win' : ''}">${formatMoney(g.lowest_price)}</td>`)}
          ${row('Available Shops', (g) => `<td>${g.in_stock_shop_count} shop(s): ${escapeHtml(g.available_shops.map((s) => s.shop_name).join(', '))}</td>`)}
          ${row('Processor', (g) => `<td>${escapeHtml(g.primary.processor_model)}</td>`)}
          ${row('RAM', (g) => `<td class="${g.primary.ram_gb === maxRam ? 'compare-win' : ''}">${g.primary.ram_gb} GB ${escapeHtml(g.primary.ram_type)}</td>`)}
          ${row('Storage', (g) => `<td class="${g.primary.storage_gb === maxStorage ? 'compare-win' : ''}">${formatStorage(g.primary.storage_gb)} ${escapeHtml(g.primary.storage_type)}</td>`)}
          ${row('Graphics', (g) => `<td>${escapeHtml(g.primary.gpu_model)}</td>`)}
          ${row('Display', (g) => `<td>${g.primary.display_size_inch}" ${escapeHtml(g.primary.display_resolution)} (${g.primary.refresh_rate_hz}Hz ${escapeHtml(g.primary.panel_type)})</td>`)}
          ${row('Operating System', (g) => `<td>${escapeHtml(g.primary.os)}</td>`)}
          ${row('Weight', (g) => `<td class="${g.primary.weight_kg === minWeight ? 'compare-win' : ''}">${g.primary.weight_kg} kg</td>`)}
          ${row('Battery Life', (g) => `<td class="${g.primary.battery_life_hours === maxBattery ? 'compare-win' : ''}">${g.primary.battery_life_hours} hrs</td>`)}
          ${row('Ports', (g) => `<td>${escapeHtml(g.primary.ports_features.join(', '))}</td>`)}
        </tbody>
      </table>
    </div>
  `;
  document.getElementById('compareModal').classList.remove('hidden');
}

async function loadCustomerReservations() {
  try {
    const data = await apiFetch('/api/customer/reservations');
    state.custReservations = data.reservations || [];
    updateCustomerBadges();
  } catch {
    // ignore
  }
}

function openSavedDrawer() {
  document.getElementById('customerDrawerTitle').textContent = `Saved Laptops (${state.savedGroups.length})`;
  const body = document.getElementById('customerDrawerBody');
  if (!state.savedGroups.length) {
    body.innerHTML = '<div class="empty-state"><h3>No saved laptops yet</h3><p>Click the heart icon on any laptop card to save it for later.</p></div>';
  } else {
    body.innerHTML = `<div class="reservations-grid">${state.savedGroups
      .map(
        (g, idx) => `
      <div class="reservation-card">
        <div>
          <strong>${escapeHtml(g.primary.brand)} ${escapeHtml(g.primary.model_name)}</strong>
          <div class="muted" style="font-size:0.82rem">${g.primary.ram_gb}GB &bull; ${formatStorage(g.primary.storage_gb)} &bull; ${escapeHtml(g.primary.os)} &bull; From ${formatMoney(g.lowest_price)}</div>
        </div>
        <button type="button" class="btn btn-danger-outline btn-sm" data-remove-saved="${idx}">Remove</button>
      </div>
    `
      )
      .join('')}</div>`;
  }
  document.getElementById('customerDrawerModal').classList.remove('hidden');
}

async function openCustomerPickupsDrawer() {
  await loadCustomerReservations();
  document.getElementById('customerDrawerTitle').textContent = `My Store Pickup Reservations (${state.custReservations.length})`;
  const body = document.getElementById('customerDrawerBody');
  if (!state.custReservations.length) {
    body.innerHTML = '<div class="empty-state"><h3>No pickup reservations yet</h3><p>Click "Reserve Pickup" on any shop offer to hold a laptop at that store.</p></div>';
  } else {
    body.innerHTML = `<div class="reservations-grid">${state.custReservations
      .map((r) => {
        const badgeCls = r.status.split(' ')[0];
        return `
        <div class="reservation-card">
          <div>
            <strong>${escapeHtml(r.brand)} ${escapeHtml(r.model_name)}</strong>
            <div class="muted" style="font-size:0.82rem">
              Shop: <strong>${escapeHtml(r.shop_name)}</strong> (${escapeHtml(r.shop_city)}) &bull; ${escapeHtml(r.shop_address)} &bull; ${escapeHtml(r.shop_phone)}
            </div>
            ${r.customer_note ? `<div class="muted" style="font-size:0.78rem">Note: ${escapeHtml(r.customer_note)}</div>` : ''}
          </div>
          <div style="text-align:right">
            <strong>${formatMoney(r.price)}</strong><br/>
            <span class="res-status-badge ${badgeCls}">${escapeHtml(r.status)}</span>
          </div>
        </div>
      `;
      })
      .join('')}</div>`;
  }
  document.getElementById('customerDrawerModal').classList.remove('hidden');
}

// --- Business (Shopkeeper) Dashboard WITH FULL AMAZON-STYLE FILTERS ---
async function loadBusinessDashboard() {
  const qs = buildFilterQueryString(state.bizFilters, true);
  const data = await apiFetch(`/api/business/laptops?${qs}`);
  state.shop = data.shop;
  state.bizSummary = data.summary;
  state.bizFacets = data.facets;
  state.bizLaptops = data.laptops;

  document.getElementById('bizShopName').textContent = data.shop.shop_name;
  document.getElementById('bizCityBadge').textContent = data.shop.city;
  document.getElementById('bizShopMeta').textContent = `${data.shop.address} • ${data.shop.phone}${
    data.shop.description ? ' — ' + data.shop.description : ''
  }`;
  document.getElementById('userSubLabel').textContent = `${data.shop.shop_name} (${data.shop.city})`;

  const s = data.summary;
  document.getElementById('kpiTotal').textContent = s.total;
  document.getElementById('kpiInStock').textContent = s.inStock;
  document.getElementById('kpiOutOfStock').textContent = s.outOfStock;
  document.getElementById('kpiLowStock').textContent = s.lowStock;
  document.getElementById('kpiUnits').textContent = s.totalUnits;
  document.getElementById('kpiValue').textContent = `${formatMoney(s.inventoryValue || 0)} stock value`;
  document.getElementById('kpiReservations').textContent = s.pendingReservations || 0;
  document.getElementById('bizResTabBadge').textContent = s.pendingReservations || 0;

  const pct = s.total > 0 ? Math.round((s.inStock / s.total) * 100) : 0;
  document.getElementById('kpiStockRateBar').style.width = `${pct}%`;

  document.getElementById('bizResultsHeadline').textContent = `${data.laptops.length} ${
    data.laptops.length === 1 ? 'Laptop' : 'Laptops'
  } Matching Filters`;
  document.getElementById('bizResultsSubline').textContent = `Showing from ${data.shop.shop_name} (${s.total} total models in shop)`;

  syncSearchControlsFromFilters(state.bizFilters);
  renderBusinessSidebarOnly();
  renderActiveFilterChips({
    filters: state.bizFilters,
    facets: state.bizFacets,
    barId: 'bizActiveFiltersBar',
    onReload: loadBusinessDashboard
  });
  renderBusinessInventory();
}

function renderBusinessSidebarOnly() {
  renderSharedFilterSidebar({
    role: 'business',
    containerId: 'bizFilterGroups',
    filters: state.bizFilters,
    facets: state.bizFacets,
    collapsedGroups: state.bizCollapsed,
    summary: state.bizSummary
  });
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

  if (state.bizViewMode === 'table') {
    list.innerHTML = `
      <div class="pro-table-wrap">
        <table class="pro-table">
          <thead>
            <tr>
              <th>Laptop &amp; SKU</th>
              <th>CPU / GPU</th>
              <th>RAM / Storage</th>
              <th>OS / Display</th>
              <th>Weight / Battery</th>
              <th>Price</th>
              <th>Stock</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${state.bizLaptops
              .map((l) => {
                const stockClass = l.is_out_of_stock ? 'out' : l.stock_qty <= 3 ? 'low' : 'in';
                const stockLabel = l.is_out_of_stock ? 'OUT OF STOCK' : `${l.stock_qty} in stock`;
                return `
                  <tr class="${l.is_out_of_stock ? 'is-oos' : ''}">
                    <td>
                      <strong>${escapeHtml(l.brand)} ${escapeHtml(l.model_name)}</strong>
                      <div class="muted" style="font-size:0.75rem">${escapeHtml(l.category)} ${l.sku ? '• ' + escapeHtml(l.sku) : ''}</div>
                    </td>
                    <td>${escapeHtml(l.processor_tier)}<div class="muted" style="font-size:0.74rem">${escapeHtml(l.gpu_model)}</div></td>
                    <td>${l.ram_gb}GB ${escapeHtml(l.ram_type)}<div class="muted" style="font-size:0.74rem">${formatStorage(l.storage_gb)} ${escapeHtml(l.storage_type)}</div></td>
                    <td>${escapeHtml(l.os)}<div class="muted" style="font-size:0.74rem">${l.display_size_inch}" ${escapeHtml(l.panel_type)} ${l.refresh_rate_hz}Hz</div></td>
                    <td>${l.weight_kg} kg<div class="muted" style="font-size:0.74rem">${l.battery_life_hours} hrs</div></td>
                    <td><strong>${formatMoney(l.price)}</strong>${l.mrp ? `<div class="price-mrp">${formatMoney(l.mrp)}</div>` : ''}</td>
                    <td>
                      <span class="stock-pill ${stockClass}">${stockLabel}</span>
                      <div style="margin-top:4px; display:flex; gap:4px;">
                        <input type="number" min="0" value="${l.stock_qty}" data-qty-input="${l.id}" style="width:52px; padding:3px 5px; border:1px solid var(--border-strong); border-radius:4px;" />
                        <button type="button" class="btn btn-outline btn-sm" data-save-qty="${l.id}">Set</button>
                      </div>
                    </td>
                    <td>
                      <div style="display:flex; gap:5px; flex-wrap:wrap;">
                        ${
                          l.is_out_of_stock
                            ? `<button type="button" class="btn btn-success-outline btn-sm" data-toggle-oos="${l.id}" data-next-oos="0">Restock</button>`
                            : `<button type="button" class="btn btn-danger-outline btn-sm" data-toggle-oos="${l.id}" data-next-oos="1">Out of Stock</button>`
                        }
                        <button type="button" class="btn btn-outline btn-sm" data-edit-laptop="${l.id}">Edit</button>
                        <button type="button" class="btn btn-danger-outline btn-sm" data-delete-laptop="${l.id}">Del</button>
                      </div>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;
    return;
  }

  list.innerHTML = state.bizLaptops
    .map((l) => {
      const stockClass = l.is_out_of_stock ? 'out' : l.stock_qty <= 3 ? 'low' : 'in';
      const stockLabel = l.is_out_of_stock ? 'OUT OF STOCK' : `${l.stock_qty} in stock`;
      const hasDiscount = l.mrp && l.mrp > l.price;
      const discountPct = hasDiscount ? Math.round(((l.mrp - l.price) / l.mrp) * 100) : 0;

      return `
        <article class="biz-card ${l.is_out_of_stock ? 'is-oos' : ''}">
          <div class="laptop-studio-box" style="min-height:175px">
            <div class="studio-top-row">
              <span class="brand-pill">${escapeHtml(l.brand)}</span>
              <span class="stock-pill ${stockClass}">${stockLabel}</span>
            </div>
            <div class="studio-svg-wrap">${renderLaptopStudioSvg(l)}</div>
            <div class="muted" style="font-size:0.74rem">${l.sku ? 'SKU: ' + escapeHtml(l.sku) : escapeHtml(l.color)}</div>
          </div>

          <div>
            <div class="product-top">
              <div>
                <h3 class="product-title">${escapeHtml(l.brand)} ${escapeHtml(l.model_name)}</h3>
                <div class="product-badges">
                  <span class="badge badge-cat">${escapeHtml(l.category)}</span>
                  <span class="badge">${escapeHtml(l.condition)}</span>
                  ${hasDiscount ? `<span class="badge badge-deal">-${discountPct}% Deal</span>` : ''}
                  ${l.touchscreen ? '<span class="badge">Touchscreen</span>' : ''}
                </div>
              </div>
              <div class="price-block">
                <span class="price-main">${formatMoney(l.price)}</span>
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

            <div class="biz-card-footer">
              <div class="biz-stock-controls">
                <label style="font-size:0.78rem; color:var(--muted)">Stock Qty:</label>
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
          </div>
        </article>
      `;
    })
    .join('');
}

async function loadBusinessReservations() {
  try {
    const data = await apiFetch('/api/business/reservations');
    state.bizReservations = data.reservations || [];
    renderBusinessReservations();
  } catch {
    // ignore
  }
}

function renderBusinessReservations() {
  const wrap = document.getElementById('bizReservationsList');
  if (!state.bizReservations.length) {
    wrap.innerHTML =
      '<div class="empty-state"><h3>No customer pickup requests yet</h3><p>When customers reserve a laptop from your shop, their pickup requests will appear here.</p></div>';
    return;
  }

  wrap.innerHTML = state.bizReservations
    .map((r) => {
      const badgeCls = r.status.split(' ')[0];
      return `
      <div class="reservation-card">
        <div>
          <strong>${escapeHtml(r.brand)} ${escapeHtml(r.model_name)}</strong>
          <span class="res-status-badge ${badgeCls}" style="margin-left:8px">${escapeHtml(r.status)}</span>
          <div class="muted" style="font-size:0.84rem; margin-top:4px">
            Customer: <strong>${escapeHtml(r.customer_name)}</strong> (${escapeHtml(r.customer_email)} ${r.customer_phone ? '• ' + escapeHtml(r.customer_phone) : ''})
            &bull; Qty: ${r.quantity} &bull; ${formatMoney(r.price)}
          </div>
          ${r.customer_note ? `<div class="muted" style="font-size:0.8rem">Note: "${escapeHtml(r.customer_note)}"</div>` : ''}
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${r.status === 'Pending' ? `<button type="button" class="btn btn-primary btn-sm" data-res-id="${r.id}" data-res-status="Ready for Pickup">Mark Ready for Pickup</button>` : ''}
          ${r.status !== 'Completed' && r.status !== 'Cancelled' ? `<button type="button" class="btn btn-success-outline btn-sm" data-res-id="${r.id}" data-res-status="Completed">Complete</button>` : ''}
          ${r.status !== 'Cancelled' && r.status !== 'Completed' ? `<button type="button" class="btn btn-danger-outline btn-sm" data-res-id="${r.id}" data-res-status="Cancelled">Cancel</button>` : ''}
        </div>
      </div>
    `;
    })
    .join('');
}

// --- Laptop Form Modal (Business) ---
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

  const ports = [...document.querySelectorAll('#fPortsGroup input[name="ports"]:checked')].map((el) => el.value);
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
  // Portal tabs & auth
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

  document.getElementById('authView').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-demo-email]');
    if (!btn) return;
    state.authRole = btn.dataset.demoRole;
    state.authMode = 'login';
    syncAuthFormUI();
    document.getElementById('authEmail').value = btn.dataset.demoEmail;
    document.getElementById('authPassword').value = 'Demo@123';
    document.getElementById('authForm').requestSubmit();
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    clearSession();
    state.custFilters = createDefaultFilters();
    state.bizFilters = createDefaultFilters();
    state.compareGroups = [];
    showAuthView();
    showToast('Logged out.');
  });

  // Shared Top Search + Category Scope + Quick Ribbon (Works for BOTH Customer & Shopkeeper!)
  const runGlobalSearch = () => {
    const f = getActiveRoleFilters();
    f.q = document.getElementById('globalSearchInput').value;
    const scope = document.getElementById('searchCategoryScope').value;
    f.categories = scope ? [scope] : [];
    reloadActiveRoleView();
  };
  document.getElementById('globalSearchBtn').addEventListener('click', runGlobalSearch);
  document.getElementById('globalSearchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') runGlobalSearch();
  });
  document.getElementById('searchCategoryScope').addEventListener('change', runGlobalSearch);

  document.getElementById('subnavRibbon').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-quick]');
    if (!chip) return;
    const q = chip.dataset.quick;
    const fresh = createDefaultFilters();
    if (q.startsWith('cat:')) fresh.categories = [q.slice(4)];
    else if (q.startsWith('panel:')) fresh.panelTypes = [q.slice(6)];
    else if (q === 'under1000') fresh.maxPrice = '1000';
    else if (q === 'ultralight') fresh.maxWeight = '1.2';
    else if (q === 'allday') fresh.minBattery = '12';
    else if (q === 'deals') fresh.onSale = true;

    if (state.user?.role === 'business') state.bizFilters = fresh;
    else state.custFilters = fresh;
    reloadActiveRoleView();
  });

  // Bind Shared Sidebars (Customer & Shopkeeper!)
  bindSharedSidebarEvents({
    containerId: 'customerFilterGroups',
    getFilters: () => state.custFilters,
    getCollapsed: () => state.custCollapsed,
    rerenderOnly: renderCustomerSidebarOnly,
    reload: loadCustomerCatalog
  });

  bindSharedSidebarEvents({
    containerId: 'bizFilterGroups',
    getFilters: () => state.bizFilters,
    getCollapsed: () => state.bizCollapsed,
    rerenderOnly: renderBusinessSidebarOnly,
    reload: loadBusinessDashboard
  });

  // Customer Sort & Reset
  document.getElementById('custSortSelect').addEventListener('change', (e) => {
    state.custFilters.sort = e.target.value;
    loadCustomerCatalog();
  });

  const resetCustomer = () => {
    state.custFilters = createDefaultFilters();
    document.getElementById('custSortSelect').value = 'featured';
    loadCustomerCatalog();
  };
  document.getElementById('custClearFiltersBtn').addEventListener('click', resetCustomer);
  document.getElementById('custEmptyResetBtn').addEventListener('click', resetCustomer);
  document.getElementById('custMobileFilterToggle').addEventListener('click', () => {
    document.getElementById('customerFilterSidebar').classList.toggle('open-mobile');
  });

  // Customer Card Actions (Detail, Quick Reserve, Save, Compare)
  document.getElementById('productGrid').addEventListener('click', (e) => {
    const detailBtn = e.target.closest('[data-open-detail]');
    if (detailBtn) {
      openProductDetailModal(Number(detailBtn.dataset.openDetail));
      return;
    }

    const reserveBtn = e.target.closest('[data-quick-reserve]');
    if (reserveBtn) {
      openProductDetailModal(Number(reserveBtn.dataset.quickReserve), Number(reserveBtn.dataset.laptopId));
      return;
    }

    const saveBtn = e.target.closest('[data-toggle-save]');
    if (saveBtn) {
      const g = state.custProducts[Number(saveBtn.dataset.toggleSave)];
      if (!g) return;
      const exists = state.savedGroups.some((x) => x.group_key === g.group_key);
      if (exists) {
        state.savedGroups = state.savedGroups.filter((x) => x.group_key !== g.group_key);
        showToast('Removed from Saved laptops.');
      } else {
        state.savedGroups.push(g);
        showToast('Saved laptop to your list.');
      }
      persistSavedGroups();
      updateCustomerBadges();
      renderCustomerResults();
      return;
    }

    const cmpBtn = e.target.closest('[data-toggle-compare]');
    if (cmpBtn) {
      const g = state.custProducts[Number(cmpBtn.dataset.toggleCompare)];
      if (!g) return;
      const exists = state.compareGroups.some((x) => x.group_key === g.group_key);
      if (exists) {
        state.compareGroups = state.compareGroups.filter((x) => x.group_key !== g.group_key);
      } else {
        if (state.compareGroups.length >= 3) {
          showToast('You can compare up to 3 laptops at once.');
          return;
        }
        state.compareGroups.push(g);
      }
      updateCustomerBadges();
      renderCustomerResults();
    }
  });

  // Store Pickup Reserve submit inside Detail Modal
  document.getElementById('detailBody').addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-reserve-form]');
    if (!form) return;
    e.preventDefault();
    const laptopId = Number(form.dataset.reserveForm);
    const note = form.querySelector('input[name="note"]').value.trim();
    try {
      await apiFetch('/api/customer/reservations', {
        method: 'POST',
        body: JSON.stringify({ laptop_id: laptopId, quantity: 1, customer_note: note })
      });
      await loadCustomerReservations();
      document.getElementById('detailModal').classList.add('hidden');
      showToast('Pickup reservation sent to the shop!');
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('closeDetailModal').addEventListener('click', () => {
    document.getElementById('detailModal').classList.add('hidden');
  });

  // Compare Tray & Header Buttons
  document.getElementById('compareTrayItems').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-compare]');
    if (!btn) return;
    state.compareGroups.splice(Number(btn.dataset.removeCompare), 1);
    updateCustomerBadges();
    renderCustomerResults();
  });
  document.getElementById('clearCompareBtn').addEventListener('click', () => {
    state.compareGroups = [];
    updateCustomerBadges();
    renderCustomerResults();
  });
  document.getElementById('launchCompareModalBtn').addEventListener('click', openCompareModal);
  document.getElementById('openCompareHeaderBtn').addEventListener('click', openCompareModal);
  document.getElementById('closeCompareModal').addEventListener('click', () => {
    document.getElementById('compareModal').classList.add('hidden');
  });

  // Saved & My Pickups Drawers
  document.getElementById('openSavedBtn').addEventListener('click', openSavedDrawer);
  document.getElementById('openCustomerOrdersBtn').addEventListener('click', openCustomerPickupsDrawer);
  document.getElementById('closeCustomerDrawer').addEventListener('click', () => {
    document.getElementById('customerDrawerModal').classList.add('hidden');
  });
  document.getElementById('customerDrawerBody').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-saved]');
    if (!btn) return;
    state.savedGroups.splice(Number(btn.dataset.removeSaved), 1);
    persistSavedGroups();
    updateCustomerBadges();
    openSavedDrawer();
    renderCustomerResults();
  });

  // Business Controls: Tabs, View Mode, Sort, Reset, Mobile Filter Toggle
  document.getElementById('bizTabInventory').addEventListener('click', () => {
    state.bizWorkspaceTab = 'inventory';
    document.getElementById('bizTabInventory').classList.add('active');
    document.getElementById('bizTabReservations').classList.remove('active');
    document.getElementById('bizInventorySection').classList.remove('hidden');
    document.getElementById('bizReservationsSection').classList.add('hidden');
  });

  document.getElementById('bizTabReservations').addEventListener('click', () => {
    state.bizWorkspaceTab = 'reservations';
    document.getElementById('bizTabReservations').classList.add('active');
    document.getElementById('bizTabInventory').classList.remove('active');
    document.getElementById('bizInventorySection').classList.add('hidden');
    document.getElementById('bizReservationsSection').classList.remove('hidden');
    loadBusinessReservations();
  });

  document.getElementById('refreshReservationsBtn').addEventListener('click', loadBusinessReservations);
  document.getElementById('bizReservationsList').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-res-id]');
    if (!btn) return;
    try {
      await apiFetch(`/api/business/reservations/${btn.dataset.resId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: btn.dataset.resStatus })
      });
      showToast(`Reservation updated to ${btn.dataset.resStatus}.`);
      await Promise.all([loadBusinessReservations(), loadBusinessDashboard()]);
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('bizViewCardsBtn').addEventListener('click', () => {
    state.bizViewMode = 'cards';
    document.getElementById('bizViewCardsBtn').classList.add('active');
    document.getElementById('bizViewTableBtn').classList.remove('active');
    renderBusinessInventory();
  });

  document.getElementById('bizViewTableBtn').addEventListener('click', () => {
    state.bizViewMode = 'table';
    document.getElementById('bizViewTableBtn').classList.add('active');
    document.getElementById('bizViewCardsBtn').classList.remove('active');
    renderBusinessInventory();
  });

  document.getElementById('bizSortSelect').addEventListener('change', (e) => {
    state.bizFilters.sort = e.target.value;
    loadBusinessDashboard();
  });

  const resetBusiness = () => {
    state.bizFilters = createDefaultFilters();
    document.getElementById('bizSortSelect').value = 'featured';
    loadBusinessDashboard();
  };
  document.getElementById('bizClearFiltersBtn').addEventListener('click', resetBusiness);
  document.getElementById('bizEmptyResetBtn').addEventListener('click', resetBusiness);
  document.getElementById('bizMobileFilterToggle').addEventListener('click', () => {
    document.getElementById('bizFilterSidebar').classList.toggle('open-mobile');
  });

  // Add/Edit Laptop Modals
  document.getElementById('addLaptopBtn').addEventListener('click', () => openLaptopModal(null));
  document.getElementById('headerAddLaptopBtn').addEventListener('click', () => openLaptopModal(null));
  document.getElementById('closeLaptopModal').addEventListener('click', () => {
    document.getElementById('laptopFormModal').classList.add('hidden');
  });
  document.getElementById('cancelLaptopModal').addEventListener('click', () => {
    document.getElementById('laptopFormModal').classList.add('hidden');
  });
  document.getElementById('laptopForm').addEventListener('submit', handleSaveLaptop);

  document.getElementById('fOutOfStock').addEventListener('change', (e) => {
    const qtyEl = document.getElementById('fStockQty');
    if (e.target.checked) qtyEl.value = 0;
    else if (Number(qtyEl.value) <= 0) qtyEl.value = 5;
  });
  document.getElementById('fStockQty').addEventListener('input', (e) => {
    document.getElementById('fOutOfStock').checked = Number(e.target.value) <= 0;
  });

  document.getElementById('bizInventoryList').addEventListener('click', async (e) => {
    const saveQtyBtn = e.target.closest('[data-save-qty]');
    if (saveQtyBtn) {
      const id = Number(saveQtyBtn.dataset.saveQty);
      const qty = Number(document.querySelector(`[data-qty-input="${id}"]`).value);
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
      const item = state.bizLaptops.find((x) => x.id === Number(editBtn.dataset.editLaptop));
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

  // Edit Shop Info Modal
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
