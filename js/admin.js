// ─── CONFIG ───────────────────────────────────────────────────────
const GITHUB_OWNER = 'callumbrown01';
const GITHUB_REPO = 'julieannbrown-website';
const CLOUDINARY_CLOUD = 'fqtug4al';
const CLOUDINARY_PRESET = 'julieannbrown-website';
const ADMIN_PASSWORD_HASH = 'c9374488070ef72bbc2b6a766efe60e2af03f27ac5d09d3e0fee87337a6ef928'; // hash of password
const API_BASE = '/.netlify/functions';

// Store admin credentials for passing to serverless functions
let adminPassword = '';
let githubPAT = '';

// ─── LOGIN ────────────────────────────────────────────────────────
async function sha256(message) {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function checkLogin() {
  const pat = document.getElementById('pat-input').value;
  const pwd = document.getElementById('pwd-input').value;
  const hash = await sha256(pwd);

  if (!pat.trim()) {
    document.getElementById('login-error').textContent = 'GitHub PAT is required.';
    return;
  }

  if (hash === ADMIN_PASSWORD_HASH) {
    githubPAT = pat;
    adminPassword = pwd;
    document.getElementById('login-screen').classList.add('hidden');
    document.getElementById('admin-panel').classList.remove('hidden');
    loadAdminData();
  } else {
    document.getElementById('login-error').textContent = 'Incorrect password.';
  }
}

// ─── DATA ─────────────────────────────────────────────────────────
let galleryData = [];
let shopData = [];
let workshopsData = [];
let editingGalleryIndex = -1;

async function fetchJSON(file) {
  try {
    const res = await fetch(`${API_BASE}/github-fetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file, token: githubPAT })
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const json = await res.json();
    return { data: json.data, sha: json.sha };
  } catch (e) {
    console.log(`Netlify function failed, loading local ${file}:`, e);
    // Fallback to local JSON file
    try {
      const res = await fetch(`data/${file}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return { data, sha: '' };
    } catch (fallbackError) {
      console.error(`Failed to load ${file}:`, fallbackError);
      alert(`Error loading ${file}: ${fallbackError.message}`);
      return { data: [], sha: '' };
    }
  }
}

async function loadAdminData() {
  const g = await fetchJSON('gallery.json');
  galleryData = g.data;
  const s = await fetchJSON('shop.json');
  shopData = s.data;
  const w = await fetchJSON('workshops.json');
  workshopsData = w.data;
  renderAdminGallery();
  renderAdminShop();
  renderAdminWorkshops();
}

// ─── CLOUDINARY UPLOAD ────────────────────────────────────────────
async function uploadToCloudinary(file, folder) {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('upload_preset', CLOUDINARY_PRESET);
  fd.append('folder', folder);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`, { method: 'POST', body: fd });
  const json = await res.json();
  return json.secure_url;
}

// ─── GALLERY ──────────────────────────────────────────────────────
async function uploadGalleryImage() {
  const file = document.getElementById('gallery-file').files[0];
  const title = document.getElementById('gallery-title').value;
  const categorySelect = document.getElementById('gallery-category');
  const featured = document.getElementById('gallery-featured').checked;

  // Get selected categories (even though it's single select in this context)
  const categories = Array.from(categorySelect.selectedOptions).map(opt => opt.value).filter(v => v);

  if (!file || !title) return alert('Please select a file and enter a title.');
  if (categories.length === 0) return alert('Please select at least one category.');

  const url = await uploadToCloudinary(file, 'gallery');
  galleryData.push({
    id: 'g' + Date.now(),
    title,
    src: url,
    categories: categories,
    featured: featured,
    order: galleryData.length
  });

  // Clear form
  document.getElementById('gallery-file').value = '';
  document.getElementById('gallery-title').value = '';
  document.getElementById('gallery-category').value = '';
  document.getElementById('gallery-featured').checked = false;

  renderAdminGallery();
}

function renderAdminGallery() {
  const list = document.getElementById('gallery-admin-list');
  list.innerHTML = '';

  galleryData.forEach((item, i) => {
    const div = document.createElement('div');
    div.className = 'admin-thumb';
    div.draggable = true;
    div.dataset.index = i;

    const categories = Array.isArray(item.categories) ? item.categories.join(', ') : item.categories || 'No category';

    div.innerHTML = `
      <span class="drag-handle">⠿</span>
      <img src="${item.src}" alt="${item.title}" title="${item.title}" />
      <small style="display:block;text-align:center;margin-top:4px;font-weight:bold">${item.title}</small>
      <small style="display:block;text-align:center;color:#666;font-size:0.8rem">${categories}</small>
      ${item.featured ? '<small style="display:block;text-align:center;color:#f69;font-weight:bold">⭐ Featured</small>' : ''}
      <div style="display:flex;gap:4px;margin-top:4px">
        <button class="btn" onclick="editGalleryItem(${i})" style="flex:1;font-size:0.8rem;padding:0.3rem">Edit</button>
        <button class="remove-btn" onclick="removeGalleryItem(${i})">×</button>
      </div>
    `;

    div.addEventListener('dragstart', e => {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', i);
    });

    div.addEventListener('dragover', e => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      div.style.opacity = '0.7';
    });

    div.addEventListener('dragleave', e => {
      div.style.opacity = '1';
    });

    div.addEventListener('drop', e => {
      e.preventDefault();
      div.style.opacity = '1';
      const from = parseInt(e.dataTransfer.getData('text/plain'));
      const to = i;

      if (from !== to) {
        const moved = galleryData.splice(from, 1)[0];
        galleryData.splice(to, 0, moved);
        galleryData.forEach((item, idx) => item.order = idx);
        renderAdminGallery();
      }
    });

    list.appendChild(div);
  });
}

function editGalleryItem(i) {
  editingGalleryIndex = i;
  const item = galleryData[i];

  // Populate modal with current data
  document.getElementById('modal-gallery-preview').src = item.src;
  document.getElementById('modal-gallery-title').value = item.title;
  document.getElementById('modal-gallery-featured').checked = item.featured || false;

  // Set categories in multi-select
  const categorySelect = document.getElementById('modal-gallery-categories');
  const itemCategories = Array.isArray(item.categories) ? item.categories : [item.categories || ''];

  Array.from(categorySelect.options).forEach(option => {
    option.selected = itemCategories.includes(option.value);
  });

  // Show modal
  document.getElementById('edit-gallery-modal').style.display = 'block';
}

function closeEditGalleryModal() {
  document.getElementById('edit-gallery-modal').style.display = 'none';
  editingGalleryIndex = -1;
}

function saveEditGalleryImage() {
  if (editingGalleryIndex < 0 || editingGalleryIndex >= galleryData.length) {
    alert('Error: No image selected for editing.');
    return;
  }

  const title = document.getElementById('modal-gallery-title').value;
  const categorySelect = document.getElementById('modal-gallery-categories');
  const categories = Array.from(categorySelect.selectedOptions).map(opt => opt.value);
  const featured = document.getElementById('modal-gallery-featured').checked;

  if (!title) {
    alert('Please enter a title.');
    return;
  }

  if (categories.length === 0) {
    alert('Please select at least one category.');
    return;
  }

  // Update the gallery item
  galleryData[editingGalleryIndex].title = title;
  galleryData[editingGalleryIndex].categories = categories;
  galleryData[editingGalleryIndex].featured = featured;

  closeEditGalleryModal();
  renderAdminGallery();
}

function removeGalleryItem(i) {
  if (!confirm('Remove this image?')) return;
  galleryData.splice(i, 1);
  galleryData.forEach((item, idx) => item.order = idx);
  renderAdminGallery();
}

// Close modal when clicking outside of it
window.onclick = function (event) {
  const modal = document.getElementById('edit-gallery-modal');
  if (event.target === modal) {
    closeEditGalleryModal();
  }
}

// ─── SHOP ─────────────────────────────────────────────────────────
async function uploadShopItem() {
  const file = document.getElementById('shop-file').files[0];
  const title = document.getElementById('shop-title').value;
  const price = parseFloat(document.getElementById('shop-price').value);
  const medium = document.getElementById('shop-medium').value;
  const stripeLink = document.getElementById('shop-stripe').value;
  if (!file || !title) return alert('Please select a file and enter a title.');
  const url = await uploadToCloudinary(file, 'shop');
  shopData.push({ id: 's' + Date.now(), title, src: url, price, medium, sold: false, stripeLink, order: shopData.length });
  renderAdminShop();
}

function renderAdminShop() {
  const list = document.getElementById('shop-admin-list');
  list.innerHTML = '';
  shopData.sort((a, b) => a.order - b.order).forEach((item, i) => {
    const div = document.createElement('div');
    div.className = 'admin-thumb';
    div.draggable = true;
    div.dataset.index = i;
    div.innerHTML = `<span class="drag-handle">⠿</span>
      <img src="${item.src}" alt="${item.title}" title="${item.title}" />
      <small style="display:block;text-align:center;margin-top:4px">${item.title}</small>
      <label style="display:block;text-align:center"><input type="checkbox" ${item.sold ? 'checked' : ''} onchange="toggleSold(${i}, this.checked)"> Sold</label>
      <button class="remove-btn" onclick="removeShopItem(${i})">×</button>`;
    div.addEventListener('dragstart', e => e.dataTransfer.setData('text/plain', i));
    div.addEventListener('drop', e => {
      e.preventDefault();
      const from = parseInt(e.dataTransfer.getData('text/plain'));
      const to = parseInt(div.dataset.index);
      const moved = shopData.splice(from, 1)[0];
      shopData.splice(to, 0, moved);
      shopData.forEach((item, idx) => item.order = idx);
      renderAdminShop();
    });
    list.appendChild(div);
  });
}

function removeShopItem(i) {
  if (!confirm('Remove this item from the shop?')) return;
  shopData.splice(i, 1);
  shopData.forEach((item, idx) => item.order = idx);
  renderAdminShop();
}

function toggleSold(i, val) {
  shopData[i].sold = val;
}

// ─── WORKSHOPS ────────────────────────────────────────────────────
async function uploadWorkshop() {
  const file = document.getElementById('workshop-file').files[0];
  const title = document.getElementById('workshop-title').value;
  const date = document.getElementById('workshop-date').value;
  const time = document.getElementById('workshop-time').value;
  const duration = document.getElementById('workshop-duration').value;
  const description = document.getElementById('workshop-description').value;
  const cost = parseFloat(document.getElementById('workshop-cost').value);
  const maxSlots = parseInt(document.getElementById('workshop-slots').value);
  const multiDay = document.getElementById('workshop-multiday').checked;
  const daysAvailable = multiDay ? parseInt(document.getElementById('workshop-days-available').value) : 1;
  const stripeLink = document.getElementById('workshop-stripe').value;

  if (!title || !date || !time || !cost || !maxSlots) {
    return alert('Please fill in all required fields (title, date, time, cost, max slots).');
  }

  let imageUrl = '';
  if (file) {
    imageUrl = await uploadToCloudinary(file, 'workshops');
  }

  workshopsData.push({
    id: 'w' + Date.now(),
    title,
    date,
    time,
    duration,
    description,
    image: imageUrl,
    cost,
    maxSlots,
    enrolledCount: 0,
    multiDay,
    daysAvailable,
    stripeLink
  });

  document.getElementById('workshop-form').reset();
  document.getElementById('workshop-days-group').classList.add('hidden');
  renderAdminWorkshops();
}

function renderAdminWorkshops() {
  const list = document.getElementById('workshops-admin-list');
  list.innerHTML = '';

  workshopsData.forEach((workshop, i) => {
    const div = document.createElement('div');
    div.className = 'admin-workshop-item';
    div.innerHTML = `
      <div class="workshop-admin-header">
        <strong>${workshop.title}</strong>
        <span class="workshop-date">${workshop.date} @ ${workshop.time}</span>
      </div>
      <div class="workshop-admin-details">
        <small>Cost: $${workshop.cost} | Slots: ${workshop.enrolledCount}/${workshop.maxSlots}</small>
        ${workshop.image ? `<br><small>Image: ✓</small>` : ''}
        ${workshop.multiDay ? `<br><small>Multi-day: ${workshop.daysAvailable} days</small>` : ''}
      </div>
      <div class="workshop-admin-actions">
        <button class="btn-small" onclick="editWorkshop(${i})">Edit</button>
        <button class="btn-small btn-danger" onclick="removeWorkshop(${i})">Delete</button>
        <button class="btn-small" onclick="viewWorkshopEnrollments(${i})">View Enrollments (${workshop.enrolledCount})</button>
      </div>
    `;
    list.appendChild(div);
  });
}

function removeWorkshop(i) {
  if (!confirm('Delete this workshop?')) return;
  workshopsData.splice(i, 1);
  renderAdminWorkshops();
}

function editWorkshop(i) {
  const workshop = workshopsData[i];
  document.getElementById('workshop-title').value = workshop.title;
  document.getElementById('workshop-date').value = workshop.date;
  document.getElementById('workshop-time').value = workshop.time;
  document.getElementById('workshop-duration').value = workshop.duration;
  document.getElementById('workshop-description').value = workshop.description;
  document.getElementById('workshop-cost').value = workshop.cost;
  document.getElementById('workshop-slots').value = workshop.maxSlots;
  document.getElementById('workshop-multiday').checked = workshop.multiDay;
  if (workshop.multiDay) {
    document.getElementById('workshop-days-group').classList.remove('hidden');
    document.getElementById('workshop-days-available').value = workshop.daysAvailable;
  }
  document.getElementById('workshop-stripe').value = workshop.stripeLink;

  // Remove the old workshop and update after save
  workshopsData.splice(i, 1);
  renderAdminWorkshops();

  // Scroll to form
  document.getElementById('workshop-form').scrollIntoView({ behavior: 'smooth' });
}

function viewWorkshopEnrollments(i) {
  const workshop = workshopsData[i];
  const enrollments = JSON.parse(localStorage.getItem('workshopEnrollments') || '[]')
    .filter(e => e.workshopId === workshop.id);

  let html = `<h3>Enrollments for: ${workshop.title}</h3>`;
  html += `<p>Total: ${enrollments.length}</p>`;

  if (enrollments.length === 0) {
    html += '<p>No enrollments yet.</p>';
  } else {
    html += '<table border="1" cellpadding="8"><tr><th>Name</th><th>Email</th><th>Phone</th><th>Days</th><th>Cost</th><th>Date</th></tr>';
    enrollments.forEach(e => {
      html += `<tr><td>${e.firstName} ${e.lastName}</td><td>${e.email}</td><td>${e.phone}</td><td>${e.days}</td><td>$${e.cost}</td><td>${new Date(e.timestamp).toLocaleDateString()}</td></tr>`;
    });
    html += '</table>';
  }

  const win = window.open();
  win.document.write(html);
  win.document.close();
}

function toggleWorkshopMultiDay() {
  const isChecked = document.getElementById('workshop-multiday').checked;
  const daysGroup = document.getElementById('workshop-days-group');
  if (isChecked) {
    daysGroup.classList.remove('hidden');
  } else {
    daysGroup.classList.add('hidden');
  }
}

// ─── SAVE TO GITHUB ───────────────────────────────────────────────
async function saveChanges() {
  document.getElementById('save-status').textContent = 'Saving...';
  try {
    await saveFile('gallery.json', galleryData);
    await saveFile('shop.json', shopData);
    await saveFile('workshops.json', workshopsData);
    document.getElementById('save-status').textContent = '✅ Saved! Site will update in ~1 minute.';
  } catch (e) {
    document.getElementById('save-status').textContent = '❌ Error: ' + e.message;
  }
}

// ─── SHOP ─────────────────────────────────────────────────────────
async function uploadShopItem() {
  const file = document.getElementById('shop-file').files[0];
  const title = document.getElementById('shop-title').value;
  const price = parseFloat(document.getElementById('shop-price').value);
  const medium = document.getElementById('shop-medium').value;
  const stripeLink = document.getElementById('shop-stripe').value;
  if (!file || !title) return alert('Please select a file and enter a title.');
  const url = await uploadToCloudinary(file, 'shop');
  shopData.push({ id: 's' + Date.now(), title, src: url, price, medium, sold: false, stripeLink, order: shopData.length });
  renderAdminShop();
}

function renderAdminShop() {
  const list = document.getElementById('shop-admin-list');
  list.innerHTML = '';
  shopData.sort((a, b) => a.order - b.order).forEach((item, i) => {
    const div = document.createElement('div');
    div.className = 'admin-thumb';
    div.draggable = true;
    div.dataset.index = i;
    div.innerHTML = `<span class="drag-handle">⠿</span>
      <img src="${item.src}" alt="${item.title}" title="${item.title}" />
      <small style="display:block;text-align:center;margin-top:4px">${item.title}</small>
      <label style="display:block;text-align:center"><input type="checkbox" ${item.sold ? 'checked' : ''} onchange="toggleSold(${i}, this.checked)"> Sold</label>
      <button class="remove-btn" onclick="removeShopItem(${i})">×</button>`;
    div.addEventListener('dragstart', e => e.dataTransfer.setData('text/plain', i));
    div.addEventListener('drop', e => {
      e.preventDefault();
      const from = parseInt(e.dataTransfer.getData('text/plain'));
      const to = parseInt(div.dataset.index);
      const moved = shopData.splice(from, 1)[0];
      shopData.splice(to, 0, moved);
      shopData.forEach((item, idx) => item.order = idx);
      renderAdminShop();
    });
    list.appendChild(div);
  });
}

function removeShopItem(i) {
  if (!confirm('Remove this item from the shop?')) return;
  shopData.splice(i, 1);
  shopData.forEach((item, idx) => item.order = idx);
  renderAdminShop();
}

function toggleSold(i, val) {
  shopData[i].sold = val;
}

// ─── WORKSHOPS ────────────────────────────────────────────────────
async function uploadWorkshop() {
  const file = document.getElementById('workshop-file').files[0];
  const title = document.getElementById('workshop-title').value;
  const date = document.getElementById('workshop-date').value;
  const time = document.getElementById('workshop-time').value;
  const duration = document.getElementById('workshop-duration').value;
  const description = document.getElementById('workshop-description').value;
  const cost = parseFloat(document.getElementById('workshop-cost').value);
  const maxSlots = parseInt(document.getElementById('workshop-slots').value);
  const multiDay = document.getElementById('workshop-multiday').checked;
  const daysAvailable = multiDay ? parseInt(document.getElementById('workshop-days-available').value) : 1;
  const stripeLink = document.getElementById('workshop-stripe').value;

  if (!title || !date || !time || !cost || !maxSlots) {
    return alert('Please fill in all required fields (title, date, time, cost, max slots).');
  }

  let imageUrl = '';
  if (file) {
    imageUrl = await uploadToCloudinary(file, 'workshops');
  }

  workshopsData.push({
    id: 'w' + Date.now(),
    title,
    date,
    time,
    duration,
    description,
    image: imageUrl,
    cost,
    maxSlots,
    enrolledCount: 0,
    multiDay,
    daysAvailable,
    stripeLink
  });

  document.getElementById('workshop-form').reset();
  document.getElementById('workshop-days-group').classList.add('hidden');
  renderAdminWorkshops();
}

function renderAdminWorkshops() {
  const list = document.getElementById('workshops-admin-list');
  list.innerHTML = '';

  workshopsData.forEach((workshop, i) => {
    const div = document.createElement('div');
    div.className = 'admin-workshop-item';
    div.innerHTML = `
      <div class="workshop-admin-header">
        <strong>${workshop.title}</strong>
        <span class="workshop-date">${workshop.date} @ ${workshop.time}</span>
      </div>
      <div class="workshop-admin-details">
        <small>Cost: $${workshop.cost} | Slots: ${workshop.enrolledCount}/${workshop.maxSlots}</small>
        ${workshop.image ? `<br><small>Image: ✓</small>` : ''}
        ${workshop.multiDay ? `<br><small>Multi-day: ${workshop.daysAvailable} days</small>` : ''}
      </div>
      <div class="workshop-admin-actions">
        <button class="btn-small" onclick="editWorkshop(${i})">Edit</button>
        <button class="btn-small btn-danger" onclick="removeWorkshop(${i})">Delete</button>
        <button class="btn-small" onclick="viewWorkshopEnrollments(${i})">View Enrollments (${workshop.enrolledCount})</button>
      </div>
    `;
    list.appendChild(div);
  });
}

function removeWorkshop(i) {
  if (!confirm('Delete this workshop?')) return;
  workshopsData.splice(i, 1);
  renderAdminWorkshops();
}

function editWorkshop(i) {
  const workshop = workshopsData[i];
  document.getElementById('workshop-title').value = workshop.title;
  document.getElementById('workshop-date').value = workshop.date;
  document.getElementById('workshop-time').value = workshop.time;
  document.getElementById('workshop-duration').value = workshop.duration;
  document.getElementById('workshop-description').value = workshop.description;
  document.getElementById('workshop-cost').value = workshop.cost;
  document.getElementById('workshop-slots').value = workshop.maxSlots;
  document.getElementById('workshop-multiday').checked = workshop.multiDay;
  if (workshop.multiDay) {
    document.getElementById('workshop-days-group').classList.remove('hidden');
    document.getElementById('workshop-days-available').value = workshop.daysAvailable;
  }
  document.getElementById('workshop-stripe').value = workshop.stripeLink;

  // Remove the old workshop and update after save
  workshopsData.splice(i, 1);
  renderAdminWorkshops();

  // Scroll to form
  document.getElementById('workshop-form').scrollIntoView({ behavior: 'smooth' });
}

function viewWorkshopEnrollments(i) {
  const workshop = workshopsData[i];
  const enrollments = JSON.parse(localStorage.getItem('workshopEnrollments') || '[]')
    .filter(e => e.workshopId === workshop.id);

  let html = `<h3>Enrollments for: ${workshop.title}</h3>`;
  html += `<p>Total: ${enrollments.length}</p>`;

  if (enrollments.length === 0) {
    html += '<p>No enrollments yet.</p>';
  } else {
    html += '<table border="1" cellpadding="8"><tr><th>Name</th><th>Email</th><th>Phone</th><th>Days</th><th>Cost</th><th>Date</th></tr>';
    enrollments.forEach(e => {
      html += `<tr><td>${e.firstName} ${e.lastName}</td><td>${e.email}</td><td>${e.phone}</td><td>${e.days}</td><td>$${e.cost}</td><td>${new Date(e.timestamp).toLocaleDateString()}</td></tr>`;
    });
    html += '</table>';
  }

  const win = window.open();
  win.document.write(html);
  win.document.close();
}

function toggleWorkshopMultiDay() {
  const isChecked = document.getElementById('workshop-multiday').checked;
  const daysGroup = document.getElementById('workshop-days-group');
  if (isChecked) {
    daysGroup.classList.remove('hidden');
  } else {
    daysGroup.classList.add('hidden');
  }
}

// ─── SAVE TO GITHUB ───────────────────────────────────────────────
async function saveChanges() {
  document.getElementById('save-status').textContent = 'Saving...';
  try {
    await saveFile('gallery.json', galleryData);
    await saveFile('shop.json', shopData);
    await saveFile('workshops.json', workshopsData);
    document.getElementById('save-status').textContent = '✅ Saved! Site will update in ~1 minute.';
  } catch (e) {
    document.getElementById('save-status').textContent = '❌ Error: ' + e.message;
  }
}

async function saveFile(file, data) {
  const res = await fetch(`${API_BASE}/github-save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      file,
      data,
      password: adminPassword,
      token: githubPAT
    })
  });

  if (!res.ok) {
    let errorMessage = `HTTP ${res.status}`;
    try {
      const contentType = res.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const error = await res.json();
        errorMessage = error.error || errorMessage;
      } else {
        const text = await res.text();
        errorMessage = text.substring(0, 200) || errorMessage;
      }
    } catch (e) {
      console.error('Could not parse error response:', e);
    }
    throw new Error(errorMessage);
  }

  const contentType = res.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    throw new Error('Invalid response format: expected JSON');
  }

  return await res.json();
}

// ─── GITHUB TOKEN MANAGEMENT ──────────────────────────────────────
// GitHub PAT is now stored as a repository secret in Netlify - no manual configuration needed!

// ─── BOOKINGS MANAGEMENT ──────────────────────────────────────────
let bookingsData = {};
let currentBookingsFilter = '';

async function loadBookings() {
  try {
    const res = await fetch(`${API_BASE}/admin-bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: adminPassword })
    });
    if (res.ok) {
      bookingsData = (await res.json()).bookings || {};
    } else {
      bookingsData = {};
    }
  } catch (e) {
    console.error('Failed to load bookings:', e);
    bookingsData = {};
  }
  
  // Populate workshop filter dropdown
  const filterSelect = document.getElementById('bookings-filter-workshop');
  filterSelect.innerHTML = '<option value="">All Workshops</option>';
  
  workshopsData.forEach(workshop => {
    if (Array.isArray(workshop.sessions) && workshop.sessions.length > 0) {
      const option = document.createElement('option');
      option.value = workshop.id;
      option.textContent = workshop.title;
      filterSelect.appendChild(option);
    }
  });
  
  renderBookings();
}

function filterBookings() {
  const filterSelect = document.getElementById('bookings-filter-workshop');
  currentBookingsFilter = filterSelect.value;
  renderBookings();
}

function renderBookings() {
  const container = document.getElementById('bookings-admin-list');
  
  if (Object.keys(bookingsData).length === 0) {
    container.innerHTML = '<p style="padding:1rem;text-align:center;color:#666">No bookings yet.</p>';
    return;
  }

  let html = '<table style="width:100%;border-collapse:collapse">';
  html += '<thead><tr style="background:#f5f5f5;border-bottom:2px solid #ddd">';
  html += '<th style="padding:0.75rem;text-align:left;border-right:1px solid #ddd">Workshop</th>';
  html += '<th style="padding:0.75rem;text-align:left;border-right:1px solid #ddd">Name</th>';
  html += '<th style="padding:0.75rem;text-align:left;border-right:1px solid #ddd">Email</th>';
  html += '<th style="padding:0.75rem;text-align:left;border-right:1px solid #ddd">Status</th>';
  html += '<th style="padding:0.75rem;text-align:left;border-right:1px solid #ddd">Booked</th>';
  html += '<th style="padding:0.75rem;text-align:left">Actions</th>';
  html += '</tr></thead>';
  html += '<tbody>';

  let bookingCount = 0;
  for (const [workshopId, bookings] of Object.entries(bookingsData)) {
    if (currentBookingsFilter && workshopId !== currentBookingsFilter) continue;
    
    const workshop = workshopsData.find(w => w.id === workshopId);
    const workshopTitle = workshop?.title || workshopId;

    bookings.forEach(booking => {
      if (booking.status !== 'confirmed') return; // Only show confirmed bookings
      
      bookingCount++;
      const confirmedDate = booking.confirmedAt ? new Date(booking.confirmedAt).toLocaleDateString('en-AU') : '—';
      const statusClass = booking.status === 'confirmed' ? 'style="color:green;font-weight:bold"' : '';
      
      html += `<tr style="border-bottom:1px solid #eee;hover-background:#f9f9f9">`;
      html += `<td style="padding:0.75rem;border-right:1px solid #eee">${workshopTitle}${booking.classLabel ? `<br><small style="color:#666">${booking.classLabel}</small>` : ''}</td>`;
      html += `<td style="padding:0.75rem;border-right:1px solid #eee">${booking.name}</td>`;
      html += `<td style="padding:0.75rem;border-right:1px solid #eee;font-size:0.9rem"><a href="mailto:${booking.email}">${booking.email}</a></td>`;
      html += `<td style="padding:0.75rem;border-right:1px solid #eee" ${statusClass}>${booking.status}</td>`;
      html += `<td style="padding:0.75rem;border-right:1px solid #eee;font-size:0.9rem">${confirmedDate}</td>`;
      html += `<td style="padding:0.75rem"><button class="btn" style="font-size:0.85rem;padding:0.4rem 0.8rem" onclick="copyToClipboard('${booking.email}')">Copy Email</button></td>`;
      html += `</tr>`;
    });
  }

  if (bookingCount === 0) {
    html = '<tr><td colspan="6" style="padding:1rem;text-align:center;color:#666">No confirmed bookings found.</td></tr>';
  }

  html += '</tbody></table>';
  container.innerHTML = html;
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    alert(`Copied: ${text}`);
  });
}

// Load bookings when admin data loads
function originalLoadAdminData() {
  return loadAdminData;
}

// Override loadAdminData to also load bookings
const originalLoad = window.loadAdminData;
window.loadAdminData = async function() {
  await originalLoad();
  await loadBookings();
};

// The serverless functions will automatically use it from environment variables.