// 重要事件记录 - 本地存储
// 数据结构：分类(categories) + 事件(events，每条事件归属一个分类)
const CAT_KEY = 'important_categories_v1';
const EVT_KEY = 'important_events_v1';
const COLORS = ['#4f6ef7', '#0f6e56', '#534ab7', '#d85a30', '#ba7517', '#993556'];

let categories = loadCategories();
let events = loadEvents();
migrateLegacyEvents();

let currentCategoryId = null; // 当前打开的分类
let editingEventId = null;
let editingCategoryId = null; // 正在编辑(重命名)的分类
let selectedColor = COLORS[0];
let pendingConfirm = null; // 当前确认弹窗的回调

// ---------- 存储 ----------
function loadCategories() {
  try {
    const raw = localStorage.getItem(CAT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}
function saveCategories() {
  try { localStorage.setItem(CAT_KEY, JSON.stringify(categories)); }
  catch (e) { showToast('保存失败，请检查存储空间'); }
}
function loadEvents() {
  try {
    const raw = localStorage.getItem(EVT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
}
function saveEvents() {
  try { localStorage.setItem(EVT_KEY, JSON.stringify(events)); }
  catch (e) { showToast('保存失败，请检查存储空间'); }
}

// 旧版本没有分类概念，若发现没有 categoryId 的历史事件，自动归入"未分类"
function migrateLegacyEvents() {
  const orphans = events.filter(e => !e.categoryId);
  if (orphans.length === 0) return;
  let defaultCat = categories.find(c => c.name === '未分类');
  if (!defaultCat) {
    defaultCat = { id: genId(), name: '未分类', color: COLORS[0], createdAt: Date.now() };
    categories.push(defaultCat);
    saveCategories();
  }
  orphans.forEach(e => { e.categoryId = defaultCat.id; });
  saveEvents();
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---------- 小工具：toast / 确认弹窗 / 操作菜单 ----------
const toastEl = document.getElementById('toast');
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2000);
}

const confirmOverlay = document.getElementById('confirmOverlay');
const confirmTitle = document.getElementById('confirmTitle');
const confirmMsg = document.getElementById('confirmMsg');
const confirmOkBtn = document.getElementById('confirmOkBtn');
const confirmCancelBtn = document.getElementById('confirmCancelBtn');

function showConfirm({ title, message, okText = '删除', danger = true, onConfirm }) {
  confirmTitle.textContent = title;
  confirmMsg.textContent = message;
  confirmOkBtn.textContent = okText;
  confirmOkBtn.className = 'ok-btn' + (danger ? '' : ' primary-ok');
  pendingConfirm = onConfirm;
  confirmOverlay.classList.add('open');
}
function closeConfirm() { confirmOverlay.classList.remove('open'); pendingConfirm = null; }
confirmOkBtn.addEventListener('click', () => { const fn = pendingConfirm; closeConfirm(); if (fn) fn(); });
confirmCancelBtn.addEventListener('click', closeConfirm);
confirmOverlay.addEventListener('click', (e) => { if (e.target === confirmOverlay) closeConfirm(); });

const actionOverlay = document.getElementById('categoryActionOverlay');
document.getElementById('actionCancel').addEventListener('click', () => actionOverlay.classList.remove('open'));
actionOverlay.addEventListener('click', (e) => { if (e.target === actionOverlay) actionOverlay.classList.remove('open'); });

// ---------- 视图切换 ----------
const viewHome = document.getElementById('viewHome');
const viewCategory = document.getElementById('viewCategory');

function openCategory(catId) {
  currentCategoryId = catId;
  renderCategoryHeader();
  renderEventList();
  viewCategory.classList.add('active');
}
function goBackHome() {
  viewCategory.classList.remove('active');
  currentCategoryId = null;
  renderHome();
}
document.getElementById('backBtn').addEventListener('click', goBackHome);

// ---------- 首页：分类网格 ----------
const categoryGrid = document.getElementById('categoryGrid');
const homeSubtitle = document.getElementById('homeSubtitle');

function countEventsOf(catId) {
  return events.filter(e => e.categoryId === catId).length;
}

function renderHome() {
  homeSubtitle.textContent = `共 ${categories.length} 个分类`;

  const tiles = categories.map(cat => {
    const count = countEventsOf(cat.id);
    const letter = Array.from(cat.name)[0] || '?';
    return `
      <div class="category-tile" data-id="${cat.id}">
        <button class="category-more" data-action="menu" data-id="${cat.id}" aria-label="更多">
          <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>
        </button>
        <div class="category-badge" style="background:${cat.color}">${escapeHtml(letter)}</div>
        <div>
          <div class="category-name">${escapeHtml(cat.name)}</div>
          <div class="category-count">${count} 条事件</div>
        </div>
      </div>`;
  }).join('');

  categoryGrid.innerHTML = tiles + `
    <div class="category-tile add-tile" id="addTile">
      <div class="plus-circle">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
      </div>
      <span class="label">新建分类</span>
    </div>`;

  categoryGrid.querySelectorAll('.category-tile[data-id]').forEach(tile => {
    tile.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="menu"]')) return;
      openCategory(tile.getAttribute('data-id'));
    });
  });
  categoryGrid.querySelectorAll('[data-action="menu"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openCategoryMenu(btn.getAttribute('data-id'));
    });
  });
  document.getElementById('addTile').addEventListener('click', () => openCategorySheet());
}

function openCategoryMenu(catId) {
  editingCategoryId = catId;
  actionOverlay.classList.add('open');
}
document.getElementById('actionRename').addEventListener('click', () => {
  actionOverlay.classList.remove('open');
  openCategorySheet(categories.find(c => c.id === editingCategoryId));
});
document.getElementById('actionDelete').addEventListener('click', () => {
  actionOverlay.classList.remove('open');
  const cat = categories.find(c => c.id === editingCategoryId);
  if (!cat) return;
  const n = countEventsOf(cat.id);
  showConfirm({
    title: `删除"${cat.name}"？`,
    message: n > 0 ? `其中的 ${n} 条事件也会被一并删除，此操作不可恢复。` : '此操作不可恢复。',
    okText: '删除',
    danger: true,
    onConfirm: () => {
      categories = categories.filter(c => c.id !== cat.id);
      events = events.filter(e => e.categoryId !== cat.id);
      saveCategories();
      saveEvents();
      renderHome();
      showToast('已删除分类');
    }
  });
});

// ---------- 新建 / 编辑分类 ----------
const categoryOverlay = document.getElementById('categoryOverlay');
const categorySheetTitle = document.getElementById('categorySheetTitle');
const inputCategoryName = document.getElementById('inputCategoryName');
const colorGrid = document.getElementById('colorGrid');

function renderColorGrid() {
  colorGrid.innerHTML = COLORS.map(c => `
    <div class="color-dot ${c === selectedColor ? 'selected' : ''}" data-color="${c}" style="background:${c}"></div>
  `).join('');
  colorGrid.querySelectorAll('.color-dot').forEach(dot => {
    dot.addEventListener('click', () => {
      selectedColor = dot.getAttribute('data-color');
      renderColorGrid();
    });
  });
}

function openCategorySheet(cat) {
  if (cat) {
    editingCategoryId = cat.id;
    categorySheetTitle.textContent = '重命名分类';
    inputCategoryName.value = cat.name;
    selectedColor = cat.color;
  } else {
    editingCategoryId = null;
    categorySheetTitle.textContent = '新建分类';
    inputCategoryName.value = '';
    selectedColor = COLORS[categories.length % COLORS.length];
  }
  renderColorGrid();
  categoryOverlay.classList.add('open');
  setTimeout(() => inputCategoryName.focus(), 100);
}
function closeCategorySheet() { categoryOverlay.classList.remove('open'); }
document.getElementById('categoryCancelBtn').addEventListener('click', closeCategorySheet);
categoryOverlay.addEventListener('click', (e) => { if (e.target === categoryOverlay) closeCategorySheet(); });

document.getElementById('categorySaveBtn').addEventListener('click', () => {
  const name = inputCategoryName.value.trim();
  if (!name) { showToast('请填写分类名称'); return; }

  if (editingCategoryId) {
    const cat = categories.find(c => c.id === editingCategoryId);
    if (cat) { cat.name = name; cat.color = selectedColor; }
  } else {
    categories.push({ id: genId(), name, color: selectedColor, createdAt: Date.now() });
  }
  saveCategories();
  closeCategorySheet();
  renderHome();
});

// ---------- 分类详情：事件列表 ----------
const categoryTitle = document.getElementById('categoryTitle');
const categorySubtitle = document.getElementById('categorySubtitle');
const listEl = document.getElementById('list');
const searchInput = document.getElementById('searchInput');
const sortSegmented = document.getElementById('sortSegmented');
let sortDir = 'desc';

sortSegmented.addEventListener('click', (e) => {
  const btn = e.target.closest('.seg-btn');
  if (!btn) return;
  sortSegmented.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  sortDir = btn.getAttribute('data-value');
  renderEventList();
});
searchInput.addEventListener('input', renderEventList);

document.getElementById('categoryMenuBtn').addEventListener('click', () => openCategoryMenu(currentCategoryId));

function renderCategoryHeader() {
  const cat = categories.find(c => c.id === currentCategoryId);
  categoryTitle.textContent = cat ? cat.name : '分类';
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTime(t) {
  if (!t) return '';
  const d = new Date(t);
  if (isNaN(d.getTime())) return t;
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function renderEventList() {
  const all = events.filter(e => e.categoryId === currentCategoryId);
  categorySubtitle.textContent = `共 ${all.length} 条`;

  const keyword = searchInput.value.trim().toLowerCase();
  let filtered = all.filter(e => {
    if (!keyword) return true;
    return (e.name && e.name.toLowerCase().includes(keyword)) ||
           (e.note && e.note.toLowerCase().includes(keyword));
  });

  filtered.sort((a, b) => {
    const ta = new Date(a.time).getTime();
    const tb = new Date(b.time).getTime();
    const va = isNaN(ta) ? null : ta;
    const vb = isNaN(tb) ? null : tb;
    if (va !== null && vb !== null) return sortDir === 'asc' ? va - vb : vb - va;
    if (va !== null) return -1;
    if (vb !== null) return 1;
    return sortDir === 'asc' ? a.time.localeCompare(b.time) : b.time.localeCompare(a.time);
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="empty">
        <span class="big">🗒️</span>
        ${all.length === 0 ? '这个分类还没有事件，点击右下角 ＋ 创建第一条' : '没有找到匹配的事件'}
      </div>`;
    return;
  }

  listEl.innerHTML = filtered.map(e => `
    <div class="event-card" data-id="${e.id}">
      <div class="event-top">
        <div class="event-name">${escapeHtml(e.name)}</div>
        <div class="event-row-actions">
          <button class="row-icon-btn" data-action="edit" aria-label="编辑">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
          </button>
          <button class="row-icon-btn danger-icon" data-action="del" aria-label="删除">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0l-1 14a2 2 0 01-2 2H7a2 2 0 01-2-2L4 6"/></svg>
          </button>
        </div>
      </div>
      <div class="event-time">${escapeHtml(formatTime(e.time))}</div>
      ${e.note ? `<div class="event-note">${escapeHtml(e.note)}</div>` : ''}
    </div>
  `).join('');

  listEl.querySelectorAll('.event-card').forEach(card => {
    const id = card.getAttribute('data-id');
    card.querySelector('[data-action="edit"]').addEventListener('click', () => {
      const ev = events.find(e => e.id === id);
      if (ev) openEventSheet(ev);
    });
    card.querySelector('[data-action="del"]').addEventListener('click', () => {
      const ev = events.find(e => e.id === id);
      if (!ev) return;
      showConfirm({
        title: '删除这条事件？',
        message: '此操作不可恢复。',
        okText: '删除',
        danger: true,
        onConfirm: () => {
          events = events.filter(e => e.id !== id);
          saveEvents();
          renderEventList();
          renderHome(); // 更新首页的分类计数（下次回到首页时生效）
        }
      });
    });
  });
}

// ---------- 新建 / 编辑事件 ----------
const eventOverlay = document.getElementById('eventOverlay');
const eventSheetTitle = document.getElementById('eventSheetTitle');
const inputName = document.getElementById('inputName');
const inputTime = document.getElementById('inputTime');
const inputNote = document.getElementById('inputNote');

document.getElementById('addEventBtn').addEventListener('click', () => openEventSheet());

function openEventSheet(ev) {
  if (ev) {
    editingEventId = ev.id;
    eventSheetTitle.textContent = '编辑事件';
    inputName.value = ev.name;
    inputTime.value = ev.time;
    inputNote.value = ev.note || '';
  } else {
    editingEventId = null;
    eventSheetTitle.textContent = '新建事件';
    inputName.value = '';
    inputTime.value = formatTime(new Date().toISOString());
    inputNote.value = '';
  }
  eventOverlay.classList.add('open');
  setTimeout(() => inputName.focus(), 100);
}
function closeEventSheet() { eventOverlay.classList.remove('open'); }
document.getElementById('eventCancelBtn').addEventListener('click', closeEventSheet);
eventOverlay.addEventListener('click', (e) => { if (e.target === eventOverlay) closeEventSheet(); });

document.getElementById('eventSaveBtn').addEventListener('click', () => {
  const name = inputName.value.trim();
  const time = inputTime.value.trim();
  const note = inputNote.value.trim();

  if (!name) { showToast('请填写事件名称'); return; }
  if (!time) { showToast('请填写时间'); return; }

  if (editingEventId) {
    const idx = events.findIndex(e => e.id === editingEventId);
    if (idx > -1) events[idx] = { ...events[idx], name, time, note };
  } else {
    events.push({ id: genId(), categoryId: currentCategoryId, name, time, note });
  }
  saveEvents();
  closeEventSheet();
  renderEventList();
});

// ---------- 启动 ----------
renderHome();

// PWA: 注册 service worker，支持离线使用和添加到主屏幕
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
