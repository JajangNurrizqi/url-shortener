import { Dialog } from 'https://cdn.jsdelivr.net/npm/bootstrap@6.0.0-alpha.1/dist/js/bootstrap.bundle.min.js';
let isQuotaFull = false;

// 1. Cek Sesi Login
async function checkAuth() {
  try {
    const res = await fetch('/api/me', { credentials: 'same-origin' });
    const data = await res.json();
    if (!data.authenticated) {
      window.location.replace('/login.html');
      return;
    }
    loadMyUrls();
  } catch {
    window.location.replace('/login.html');
  }
}


// 2. Pendekkan URL
async function handleShorten(e) {
  e.preventDefault();
  if (isQuotaFull) return;

  const urlInput = document.getElementById('urlInput');
  const shortenBtn = document.getElementById('shortenBtn');
  const resultDiv = document.getElementById('result');
  const originalUrl = urlInput.value.trim();

  if (!originalUrl) return;

  resultDiv.textContent = 'Memproses...';
  shortenBtn.disabled = true;

  try {
    const res = await fetch('/api/shorten', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ originalUrl })
    });

    const data = await res.json();
    resultDiv.innerHTML = '';

    if (res.ok && data.shortUrl) {
      const label = document.createTextNode('Link Pendek: ');
      const link = document.createElement('a');
      link.href = data.shortUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = data.shortUrl;
      resultDiv.append(label, link);

      urlInput.value = '';
      await loadMyUrls();
    } else {
      const errSpan = document.createElement('span');
      errSpan.className = 'fg-danger';
      errSpan.textContent = data.error || 'Gagal memendekkan link';
      resultDiv.appendChild(errSpan);
    }
  } catch {
    resultDiv.textContent = 'Terjadi kesalahan koneksi';
  } finally {
    // Hanya aktifkan kembali tombol jika kuota belum penuh
    shortenBtn.disabled = isQuotaFull;
  }
}

// 3. Muat Daftar URL
async function loadMyUrls() {
  const tbody = document.getElementById('urlList');
  const quotaBadge = document.getElementById('quotaBadge');
  const urlInput = document.getElementById('urlInput');
  const shortenBtn = document.getElementById('shortenBtn');

  try {
    const res = await fetch('/api/my-urls', { credentials: 'same-origin' });
    const data = await res.json();

    const urls = data.urls || [];
    const profile = data.profile || {};
    const stats = data.stats || {};
    const maxLinks = profile.maxLinks;

    // 1. Update Info Profil User
    const username = profile.username || 'User';
    document.getElementById('navUsername').textContent = `${username}`;
    document.getElementById('profileUsername').textContent = username;
    document.getElementById('profileAvatar').textContent = username.charAt(0).toUpperCase();

    if (profile.createdAt) {
      const joinedDate = new Date(profile.createdAt).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      });
      document.getElementById('profileJoined').textContent = `Bergabung sejak ${joinedDate}`;
    }

    // 2. Update Kartu Statistik
    document.getElementById('statTotalLinks').textContent = stats.totalLinks ?? 0;
    document.getElementById('statActiveLinks').textContent = stats.activeLinks ?? 0;
    document.getElementById('statTotalClicks').textContent = (stats.totalClicks ?? 0).toLocaleString('id-ID');

    // 3. Update Status Kuota & Form
    if (maxLinks === null || maxLinks < 0) {
      isQuotaFull = false;
      quotaBadge.className = 'badge theme-info';
      quotaBadge.textContent = 'Paket Unlimited';
      document.getElementById('statRemainingQuota').textContent = '∞';
    } else {
      const used = stats.totalLinks ?? 0;
      const remaining = Math.max(0, maxLinks - used);
      isQuotaFull = used >= maxLinks;

      quotaBadge.className = `badge ${isQuotaFull ? 'theme-danger' : 'theme-primary'}`;
      quotaBadge.textContent = `Kuota: ${used} / ${maxLinks}`;
      document.getElementById('statRemainingQuota').textContent = remaining;
    }

    urlInput.disabled = isQuotaFull;
    shortenBtn.disabled = isQuotaFull;
    urlInput.placeholder = isQuotaFull
      ? 'Kuota link penuh. Hapus link lama untuk membuat baru.'
      : 'Masukkan link panjang (contoh: https://google.com)';

    // 4. Render Tabel URL
    tbody.innerHTML = '';
    if (!urls.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center fg-3">Belum ada link dibuat.</td></tr>';
      return;
    }

    urls.forEach(u => {
      const tr = document.createElement('tr');
      if (!u.is_active) tr.className = 'bg-2 fg-3';

      // Kolom Short Link
      const tdShort = document.createElement('td');
      const aShort = document.createElement('a');
      aShort.href = `/${u.short_code}`;
      aShort.target = '_blank';
      aShort.rel = 'noopener noreferrer';
      aShort.textContent = `${window.location.host}/${u.short_code}`;
      if (!u.is_active) aShort.className = 'text-decoration-line-through fg-3';
      tdShort.appendChild(aShort);

      // Kolom URL Asli
      const tdOrig = document.createElement('td');
      tdOrig.className = 'text-truncate';
      tdOrig.style.maxWidth = '200px';
      tdOrig.title = u.original_url;
      tdOrig.textContent = u.original_url;

      // Kolom Klik
      const tdClicks = document.createElement('td');
      tdClicks.className = 'text-center';
      const badgeClicks = document.createElement('span');
      badgeClicks.className = 'badge theme-secondary';
      badgeClicks.textContent = u.clicks;
      tdClicks.appendChild(badgeClicks);

      // Kolom Status
      const tdStatus = document.createElement('td');
      tdStatus.className = 'text-center';
      const badgeStatus = document.createElement('span');
      badgeStatus.className = `badge ${u.is_active ? 'theme-success' : 'theme-danger'}`;
      badgeStatus.textContent = u.is_active ? 'Aktif' : 'Nonaktif';
      tdStatus.appendChild(badgeStatus);

      // Kolom Aksi
      const tdAction = document.createElement('td');
      tdAction.className = 'text-end text-nowrap';

      const btnEdit = document.createElement('button');
      btnEdit.className = 'btn btn-sm btn-solid theme-info me-1';
      btnEdit.textContent = 'Edit';
      btnEdit.addEventListener('click', () => openEditModal(u.id, u.original_url));

      const btnToggle = document.createElement('button');
      btnToggle.className = `btn btn-sm btn-solid ${u.is_active ? 'theme-warning' : 'theme-success'} me-1`;
      btnToggle.textContent = u.is_active ? 'Disable' : 'Enable';
      btnToggle.addEventListener('click', () => toggleUrl(u.id));

      const btnDelete = document.createElement('button');
      btnDelete.className = 'btn btn-sm btn-solid theme-danger';
      btnDelete.textContent = 'Hapus';
      btnDelete.addEventListener('click', () => deleteUrl(u.id));

      tdAction.append(btnEdit, btnToggle, btnDelete);
      tr.append(tdShort, tdOrig, tdClicks, tdStatus, tdAction);
      tbody.appendChild(tr);

      // Tombol Copy
      const btnCopy = document.createElement('button');
      btnCopy.type = 'button';
      btnCopy.className = 'btn btn-sm btn-outline theme-secondary ms-2 py-0 px-2';
      btnCopy.textContent = 'Copy';
      btnCopy.addEventListener('click', async () => {
        const fullUrl = `${window.location.origin}/${u.short_code}`;
        await navigator.clipboard.writeText(fullUrl);
        btnCopy.textContent = 'Copied!';
        btnCopy.className = 'btn btn-sm btn-solid theme-success ms-2 py-0 px-2';
        setTimeout(() => {
          btnCopy.textContent = 'Copy';
          btnCopy.className = 'btn btn-sm btn-outline theme-secondary ms-2 py-0 px-2';
        }, 1500);
      });
      tdShort.appendChild(btnCopy);
    });
  } catch {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center fg-danger">Gagal memuat data.</td></tr>';
  }
}

// 4. Dialog Edit URL (Bootstrap v6 menggunakan Dialog)
function openEditModal(id, currentUrl) {
  document.getElementById('editUrlId').value = id;
  document.getElementById('editOriginalUrl').value = currentUrl;
  const dialogEl = document.getElementById('editModal');
  Dialog.getOrCreateInstance(dialogEl).show();
}

async function saveEditUrl() {
  const id = document.getElementById('editUrlId').value;
  const originalUrl = document.getElementById('editOriginalUrl').value.trim();
  if (!originalUrl) return alert('URL tidak boleh kosong');

  const res = await fetch(`/api/urls/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ originalUrl })
  });

  const data = await res.json();
  if (!res.ok) return alert(data.error || 'Gagal mengedit URL');

  const dialogEl = document.getElementById('editModal');
  Dialog.getOrCreateInstance(dialogEl).hide();
  loadMyUrls();
}

// 5. Disable / Enable & Delete
async function toggleUrl(id) {
  const res = await fetch(`/api/urls/${id}/toggle`, {
    method: 'PATCH',
    credentials: 'same-origin'
  });
  if (res.ok) loadMyUrls();
}

async function deleteUrl(id) {
  if (!confirm('Yakin ingin menghapus permanen link ini?')) return;
  const res = await fetch(`/api/urls/${id}`, {
    method: 'DELETE',
    credentials: 'same-origin'
  });
  if (res.ok) loadMyUrls();
}

// 6. Logout
async function logout() {
  await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
  window.location.replace('/login.html');
}

// Inisialisasi Event Listeners
document.addEventListener('DOMContentLoaded', () => {
  checkAuth();
  document.getElementById('shortenForm').addEventListener('submit', handleShorten);
  document.getElementById('saveEditBtn').addEventListener('click', saveEditUrl);
  document.getElementById('logoutBtn').addEventListener('click', logout);
});

window.addEventListener('pageshow', checkAuth);
