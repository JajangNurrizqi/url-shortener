import { Dialog, Toast } from 'https://cdn.jsdelivr.net/npm/bootstrap@6.0.0-alpha.1/dist/js/bootstrap.bundle.min.js';
import { MESSAGES } from './messages.js';

const state = {
  isQuotaFull: false,
  allUrls: [],
  pendingDeleteId: null,
};

// --- Helpers ---
const MAX_TOASTS = 3;

function showToast({ title = 'Notifikasi', message, theme = 'success', delay = 4000, actionEl = null } = {}) {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toastKey = `${title}::${message}`;

  // 1. Deduplikasi: Hapus toast lama jika memiliki judul & pesan yang sama persis
  const existingSame = container.querySelector(`[data-toast-key="${CSS.escape(toastKey)}"]`);
  if (existingSame) {
    Toast.getInstance(existingSame)?.dispose();
    existingSame.remove();
  }

  // 2. Batasi jumlah maksimal toast di layar (hapus yang paling tua jika melebihi batas)
  while (container.children.length >= MAX_TOASTS) {
    const oldest = container.firstElementChild;
    Toast.getInstance(oldest)?.dispose();
    oldest.remove();
  }

  const toastEl = createEl('div', {
    className: `toast theme-${theme}`,
    attrs: {
      role: 'status',
      'aria-live': 'polite',
      'aria-atomic': 'true',
      'data-toast-key': toastKey,
    },
  });

  const header = createEl('div', { className: 'toast-header' });
  header.append(
    createEl('strong', { className: 'me-auto', text: title }),
    createEl('button', {
      className: 'btn-close',
      attrs: { type: 'button', 'data-bs-dismiss': 'toast', 'aria-label': 'Tutup' },
    })
  );

  const body = createEl('div', { className: 'toast-body d-flex flex-column gap-2' });
  body.append(createEl('span', { text: message }));
  if (actionEl) body.append(actionEl);

  toastEl.append(header, body);
  container.appendChild(toastEl);
  toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());

  new Toast(toastEl, { autohide: true, delay }).show();
}

async function apiRequest(url, options = {}) {
  const config = { credentials: 'same-origin', ...options };

  if (config.body && typeof config.body === 'object') {
    config.headers = { 'Content-Type': 'application/json', ...config.headers };
    config.body = JSON.stringify(config.body);
  }

  const res = await fetch(url, config);
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

function createEl(tag, { className, text, attrs = {} } = {}) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  Object.entries(attrs).forEach(([key, val]) => el.setAttribute(key, val));
  return el;
}

function toLocalDatetimeInput(dateString) {
  const d = new Date(dateString);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function isUrlExpired(expiresAt, now = new Date()) {
  return Boolean(expiresAt && new Date(expiresAt) <= now);
}

function formatDisplayName(username) {
  const rawName = username.includes('@') ? username.split('@')[0] : username;
  return rawName ? rawName[0].toUpperCase() + rawName.slice(1) : 'User';
}

// --- 1. Autentikasi ---
async function checkAuth() {
  try {
    const { data } = await apiRequest('/api/me');
    if (!data.authenticated) {
      window.location.replace('/login.html');
      return;
    }
    await loadMyUrls();
  } catch {
    window.location.replace('/login.html');
  }
}

// --- 2. Pendekkan URL ---
async function handleShorten(e) {
  e.preventDefault();
  if (state.isQuotaFull) return;

  const urlInput = document.getElementById('urlInput');
  const expiresInput = document.getElementById('expiresInput');
  const shortenBtn = document.getElementById('shortenBtn');
  const resultDiv = document.getElementById('result');

  const originalUrl = urlInput.value.trim();
  const expiresAt = expiresInput.value ? new Date(expiresInput.value).toISOString() : null;
  if (!originalUrl) return;

  resultDiv.textContent = MESSAGES.common.processing;
  shortenBtn.disabled = true;

  try {
    const { ok, data } = await apiRequest('/api/shorten', {
      method: 'POST',
      body: { originalUrl, expiresAt },
    });

    resultDiv.innerHTML = '';

    if (ok && data.shortUrl) {
      const linkAttrs = { href: data.shortUrl, target: '_blank', rel: 'noopener noreferrer' };
      resultDiv.append('Link Pendek: ', createEl('a', { text: data.shortUrl, attrs: linkAttrs }));

      showToast({
        title: MESSAGES.shorten.successTitle,
        message: MESSAGES.shorten.successBody,
        theme: 'success',
        delay: 5000,
        actionEl: createEl('a', { className: 'fw-semibold text-break', text: data.shortUrl, attrs: linkAttrs }),
      });

      urlInput.value = '';
      expiresInput.value = '';
      await loadMyUrls();
    } else {
      const errorMsg = data.error || MESSAGES.shorten.failDefault;
      resultDiv.append(createEl('span', { className: 'fg-danger', text: errorMsg }));
      showToast({ title: MESSAGES.shorten.failTitle, message: errorMsg, theme: 'danger' });
    }
  } catch {
    resultDiv.textContent = MESSAGES.common.connectionError;
    showToast({ title: MESSAGES.shorten.failTitle, message: MESSAGES.common.connectionError, theme: 'danger' });
  } finally {
    shortenBtn.disabled = state.isQuotaFull;
  }
}
// --- 3. Muat Daftar URL, Profil & Statistik ---
function updateProfileAndStats(profile = {}, stats = {}) {
  const username = profile.username || 'User';
  const displayName = formatDisplayName(username);
  
  document.getElementById('navUsername').textContent = displayName;
  document.getElementById('profileUsername').textContent = username;
  document.getElementById('profileAvatar').textContent = displayName.charAt(0);


  if (profile.createdAt) {
    const joinedDate = new Date(profile.createdAt).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    document.getElementById('profileJoined').textContent = `Bergabung sejak ${joinedDate}`;
  }

  document.getElementById('statTotalLinks').textContent = stats.totalLinks ?? 0;
  document.getElementById('statActiveLinks').textContent = stats.activeLinks ?? 0;
  document.getElementById('statTotalClicks').textContent = (stats.totalClicks ?? 0).toLocaleString('id-ID');

  const quotaBadge = document.getElementById('quotaBadge');
  const maxLinks = profile.maxLinks;

  if (maxLinks === null || maxLinks < 0) {
    state.isQuotaFull = false;
    quotaBadge.className = 'badge theme-info';
    quotaBadge.textContent = 'Paket Unlimited';
    document.getElementById('statRemainingQuota').textContent = '∞';
  } else {
    const used = stats.totalLinks ?? 0;
    const remaining = Math.max(0, maxLinks - used);
    state.isQuotaFull = used >= maxLinks;
    quotaBadge.className = state.isQuotaFull ? 'badge theme-danger' : 'badge theme-primary';
    quotaBadge.textContent = `Kuota: ${used} / ${maxLinks}`;
    document.getElementById('statRemainingQuota').textContent = remaining;
  }

  document.getElementById('urlInput').disabled = state.isQuotaFull;
  document.getElementById('expiresInput').disabled = state.isQuotaFull;
  document.getElementById('shortenBtn').disabled = state.isQuotaFull;
}

async function loadMyUrls() {
  const tbody = document.getElementById('urlList');
  try {
    const { ok, data } = await apiRequest('/api/my-urls');
    if (!ok) throw new Error();

    state.allUrls = data.urls || [];
    updateProfileAndStats(data.profile, data.stats);
    renderUrlTable();
  } catch {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center fg-danger">${MESSAGES.common.loadFailed}</td></tr>`;
  }
}

// --- 4. Render Tabel URL ---
function createUrlRow(urlObj, now) {
  const expired = isUrlExpired(urlObj.expires_at, now);
  const inactive = !urlObj.is_active || expired;

  const tr = createEl('tr', { className: inactive ? 'bg-2 fg-3' : '' });

  // Kolom Short URL & Aksi Cepat
  const tdShort = createEl('td');
  const shortUrlPath = `/${urlObj.short_code}`;
  const fullShortUrl = `${window.location.origin}${shortUrlPath}`;

  const aShort = createEl('a', {
    className: inactive ? 'text-decoration-line-through fg-3' : '',
    text: `${window.location.host}${shortUrlPath}`,
    attrs: { href: shortUrlPath, target: '_blank', rel: 'noopener noreferrer' },
  });

  const btnCopy = createEl('button', {
    className: 'btn btn-sm btn-outline theme-secondary ms-2 py-0 px-2',
    text: 'Copy',
    attrs: { type: 'button' },
  });
  btnCopy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(fullShortUrl);
      btnCopy.textContent = 'Copied!';
      showToast({
        title: MESSAGES.clipboard.successTitle,
        message: MESSAGES.clipboard.successBody(fullShortUrl),
        theme: 'info',
        delay: 2500,
      });
      setTimeout(() => { btnCopy.textContent = 'Copy'; }, 1500);
    } catch {
      showToast({ title: MESSAGES.clipboard.failTitle, message: MESSAGES.clipboard.failBody, theme: 'danger' });
    }
  });

  const btnQr = createEl('button', {
    className: 'btn btn-sm btn-outline theme-primary ms-1 py-0 px-2',
    text: 'QR',
    attrs: { type: 'button' },
  });
  btnQr.addEventListener('click', () => openQrModal(urlObj.short_code));

  tdShort.append(aShort, btnCopy, btnQr);

  if (urlObj.expires_at) {
    const expStr = new Date(urlObj.expires_at).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    tdShort.appendChild(
      createEl('div', {
        className: `small mt-1 ${expired ? 'fg-danger' : 'fg-3'}`,
        text: `${expired ? 'Kedaluwarsa: ' : 'Aktif s/d: '}${expStr}`,
      })
    );
  }

  // Kolom Original URL
  const tdOrig = createEl('td', {
    className: 'text-truncate',
    text: urlObj.original_url,
    attrs: { title: urlObj.original_url },
  });
  tdOrig.style.maxWidth = '200px';

  // Kolom Klik
  const tdClicks = createEl('td', { className: 'text-center' });
  tdClicks.append(createEl('span', { className: 'badge theme-secondary', text: urlObj.clicks }));

  // Kolom Status
  const tdStatus = createEl('td', { className: 'text-center' });
  const statusConfig = expired
    ? { className: 'badge theme-warning', text: 'Expired' }
    : urlObj.is_active
      ? { className: 'badge theme-success', text: 'Aktif' }
      : { className: 'badge theme-danger', text: 'Nonaktif' };
  tdStatus.append(createEl('span', statusConfig));

  // Kolom Aksi
  const tdAction = createEl('td', { className: 'text-end text-nowrap' });

  const btnEdit = createEl('button', { className: 'btn btn-sm btn-solid theme-info me-1', text: 'Edit' });
  btnEdit.addEventListener('click', () => openEditModal(urlObj));

  const btnToggle = createEl('button', {
    className: `btn btn-sm btn-solid ${urlObj.is_active ? 'theme-warning' : 'theme-success'} me-1`,
    text: urlObj.is_active ? 'Disable' : 'Enable',
  });
  btnToggle.addEventListener('click', () => toggleUrl(urlObj.id));

  const btnDelete = createEl('button', { className: 'btn btn-sm btn-solid theme-danger', text: 'Hapus' });
  btnDelete.addEventListener('click', () => openDeleteModal(urlObj));

  tdAction.append(btnEdit, btnToggle, btnDelete);
  tr.append(tdShort, tdOrig, tdClicks, tdStatus, tdAction);

  return tr;
}

function renderUrlTable() {
  const tbody = document.getElementById('urlList');
  const keyword = document.getElementById('searchInput').value.toLowerCase().trim();
  const statusFilter = document.getElementById('statusFilter').value;
  const now = new Date();

  const filtered = state.allUrls.filter((u) => {
    const expired = isUrlExpired(u.expires_at, now);
    const matchKeyword =
      u.short_code.toLowerCase().includes(keyword) ||
      u.original_url.toLowerCase().includes(keyword);

    if (!matchKeyword) return false;
    if (statusFilter === 'active') return u.is_active && !expired;
    if (statusFilter === 'inactive') return !u.is_active;
    if (statusFilter === 'expired') return expired;
    return true;
  });

  tbody.innerHTML = '';
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center fg-3">${MESSAGES.common.emptyList}</td></tr>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  filtered.forEach((u) => fragment.appendChild(createUrlRow(u, now)));
  tbody.appendChild(fragment);
}
// --- 5. Dialog QR Code ---
function openQrModal(shortCode) {
  const fullUrl = `${window.location.origin}/${shortCode}`;
  const canvas = document.createElement('canvas');

  window.QrCreator.render(
    { text: fullUrl, radius: 0.2, ecLevel: 'H', fill: '#000000', background: '#ffffff', size: 300 },
    canvas
  );

  const dataUrl = canvas.toDataURL('image/png');
  document.getElementById('qrImage').src = dataUrl;
  document.getElementById('qrLinkText').textContent = fullUrl;

  const downloadBtn = document.getElementById('downloadQrBtn');
  downloadBtn.href = dataUrl;
  downloadBtn.download = `qr-${shortCode}.png`;

  Dialog.getOrCreateInstance(document.getElementById('qrModal')).show();
}

// --- 6. Dialog Edit URL ---
function openEditModal(urlObj) {
  document.getElementById('editUrlId').value = urlObj.id;
  document.getElementById('editOriginalUrl').value = urlObj.original_url;

  const expInput = document.getElementById('editExpiresAt');
  if (expInput) {
    expInput.value = urlObj.expires_at ? toLocalDatetimeInput(urlObj.expires_at) : '';
  }

  Dialog.getOrCreateInstance(document.getElementById('editModal')).show();
}

async function saveEditUrl() {
  const id = document.getElementById('editUrlId').value;
  const originalUrl = document.getElementById('editOriginalUrl').value.trim();
  const expInput = document.getElementById('editExpiresAt');
  const expiresAt = expInput?.value ? new Date(expInput.value).toISOString() : null;

  if (!originalUrl) {
    showToast({ title: MESSAGES.edit.emptyUrlTitle, message: MESSAGES.edit.emptyUrlBody, theme: 'warning' });
    return;
  }

  try {
    const { ok, data } = await apiRequest(`/api/urls/${id}`, {
      method: 'PUT',
      body: { originalUrl, expiresAt },
    });

    if (!ok) {
      showToast({ title: MESSAGES.edit.failTitle, message: data.error || MESSAGES.edit.failDefault, theme: 'danger' });
      return;
    }

    Dialog.getOrCreateInstance(document.getElementById('editModal')).hide();
    showToast({ title: MESSAGES.edit.successTitle, message: MESSAGES.edit.successBody, theme: 'success' });
    await loadMyUrls();
  } catch {
    showToast({ title: MESSAGES.edit.failTitle, message: MESSAGES.edit.connectionError, theme: 'danger' });
  }
}

// --- 7. Dialog Ganti Password ---
function openChangePwdModal() {
  document.getElementById('changePwdForm').reset();
  document.getElementById('changePwdMsg').textContent = '';
  Dialog.getOrCreateInstance(document.getElementById('changePwdModal')).show();
}

async function handleChangePassword(e) {
  e.preventDefault();
  const currentPassword = document.getElementById('currentPassword').value;
  const newPassword = document.getElementById('newPassword').value;
  const msgEl = document.getElementById('changePwdMsg');
  const saveBtn = document.getElementById('savePwdBtn');

  saveBtn.disabled = true;
  msgEl.className = 'small fw-semibold fg-3';
  msgEl.textContent = MESSAGES.common.processing;

  try {
    const { ok, data } = await apiRequest('/api/change-password', {
      method: 'PATCH',
      body: { currentPassword, newPassword },
    });

    if (ok) {
      const successMsg = data.message || MESSAGES.password.successDefault;
      msgEl.className = 'small fw-semibold fg-success';
      msgEl.textContent = successMsg;
      showToast({ title: MESSAGES.password.successTitle, message: successMsg, theme: 'success' });
      setTimeout(() => {
        Dialog.getOrCreateInstance(document.getElementById('changePwdModal')).hide();
      }, 800);
    } else {
      msgEl.className = 'small fw-semibold fg-danger';
      msgEl.textContent = data.error || MESSAGES.password.failDefault;
    }
  } catch {
    msgEl.className = 'small fw-semibold fg-danger';
    msgEl.textContent = MESSAGES.common.connectionError;
  } finally {
    saveBtn.disabled = false;
  }
}

// --- 8. Dialog Konfirmasi Hapus, Toggle & Logout ---
function openDeleteModal(urlObj) {
  state.pendingDeleteId = urlObj.id;
  document.getElementById('deleteShortCodeText').textContent = `/${urlObj.short_code}`;
  Dialog.getOrCreateInstance(document.getElementById('deleteModal')).show();
}

async function confirmDeleteUrl() {
  const id = state.pendingDeleteId;
  if (!id) return;

  const confirmBtn = document.getElementById('confirmDeleteBtn');
  confirmBtn.disabled = true;

  try {
    const { ok, data } = await apiRequest(`/api/urls/${id}`, { method: 'DELETE' });
    Dialog.getOrCreateInstance(document.getElementById('deleteModal')).hide();

    if (ok) {
      showToast({ title: MESSAGES.delete.successTitle, message: MESSAGES.delete.successBody, theme: 'success' });
      await loadMyUrls();
    } else {
      showToast({ title: MESSAGES.delete.failTitle, message: data.error || MESSAGES.delete.failDefault, theme: 'danger' });
    }
  } catch {
    Dialog.getOrCreateInstance(document.getElementById('deleteModal')).hide();
    showToast({ title: MESSAGES.delete.failTitle, message: MESSAGES.delete.connectionError, theme: 'danger' });
  } finally {
    confirmBtn.disabled = false;
    state.pendingDeleteId = null;
  }
}

async function toggleUrl(id) {
  try {
    const { ok, data } = await apiRequest(`/api/urls/${id}/toggle`, { method: 'PATCH' });
    if (ok) {
      showToast({ title: MESSAGES.toggle.successTitle, message: MESSAGES.toggle.successBody, theme: 'info', delay: 3000 });
      await loadMyUrls();
    } else {
      showToast({ title: MESSAGES.toggle.failTitle, message: data.error || MESSAGES.toggle.failDefault, theme: 'danger' });
    }
  } catch {
    showToast({ title: MESSAGES.toggle.failTitle, message: MESSAGES.common.connectionError, theme: 'danger' });
  }
}

async function logout() {
  try {
    await apiRequest('/api/logout', { method: 'POST' });
  } finally {
    window.location.replace('/login.html');
  }
}

// --- Inisialisasi ---
document.addEventListener('DOMContentLoaded', () => {
  checkAuth();
  document.getElementById('shortenForm').addEventListener('submit', handleShorten);
  document.getElementById('saveEditBtn').addEventListener('click', saveEditUrl);
  document.getElementById('confirmDeleteBtn').addEventListener('click', confirmDeleteUrl);
  document.getElementById('logoutBtn').addEventListener('click', logout);
  document.getElementById('openChangePwdBtn').addEventListener('click', openChangePwdModal);
  document.getElementById('changePwdForm').addEventListener('submit', handleChangePassword);
  document.getElementById('searchInput').addEventListener('input', renderUrlTable);
  document.getElementById('statusFilter').addEventListener('change', renderUrlTable);
});

window.addEventListener('pageshow', checkAuth);
