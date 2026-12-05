// 重要事件记录：分类 + 事件（名称 / 时间 / 备注），数据保存在本机
const CAT_KEY = 'important_categories_v1';
const EVT_KEY = 'important_events_v1';
const ALL = '__all__';

let categories = load(CAT_KEY);
let events = load(EVT_KEY);
let activeCat = ALL;
let sortDir = 'desc';
let editingEventId = null;
let editingCatId = null;
let pickedCatId = null;
let pendingConfirm = null;

init();

// ---------- 存储 ----------
function load(key) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : []; }
  catch (e) { return []; }
}
function persist() {
  try {
    localStorage.setItem(CAT_KEY, JSON.stringify(categories));
    localStorage.setItem(EVT_KEY, JSON.stringify(events));
  } catch (e) { toast('保存失败，请检查存储空间'); }
}
function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

function init() {
  // 第一次打开时准备一个默认分类；旧版本没有分类的事件也归到这里
  const orphans = events.filter(e => !e.categoryId || !categories.some(c => c.id === e.categoryId));
  if (categories.length === 0 || orphans.length > 0) {
    let def = categories.find(c => c.name === '未分类');
    if (!def) { def = { id: genId(), name: '未分类', createdAt: Date.now() }; categories.push(def); }
    orphans.forEach(e => { e.categoryId = def.id; });
  }
  events.forEach(e => { if (!e.createdAt) e.createdAt = Date.now(); });
  persist();
}

// ---------- 工具 ----------
const $ = id => document.getElementById(id);
function esc(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function nowText() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function catName(id) { const c = categories.find(c => c.id === id); return c ? c.name : ''; }
function countOf(id) { return id === ALL ? events.length : events.filter(e => e.categoryId === id).length; }

let toastTimer;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

function openOverlay(id) { $(id).classList.add('open'); }
function closeOverlay(id) { $(id).classList.remove('open'); }
['eventOverlay', 'catOverlay', 'actionOverlay', 'confirmOverlay'].forEach(id => {
  $(id).addEventListener('click', e => { if (e.target.id === id) closeOverlay(id); });
});

function confirmBox(title, msg, onOk) {
  $('confirmTitle').textContent = title;
  $('confirmMsg').textContent = msg;
  pendingConfirm = onOk;
  openOverlay('confirmOverlay');
}
$('confirmCancel').addEventListener('click', () => closeOverlay('confirmOverlay'));
$('confirmOk').addEventListener('click', () => {
  closeOverlay('confirmOverlay');
  const fn = pendingConfirm; pendingConfirm = null; if (fn) fn();
});

// ---------- 渲染 ----------
const ICON_CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
const ICON_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
const ICON_NOTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>';

function render() {
  if (activeCat !== ALL && !categories.some(c => c.id === activeCat)) activeCat = ALL;
  $('heroSub').textContent = `共 ${events.length} 条事件 · ${categories.length} 个分类`;
  renderChips();
  renderList();
}

function renderChips() {
  const items = [{ id: ALL, name: '全部' }, ...categories];
  $('chips').innerHTML = items.map(c => `
    <button class="chip ${c.id === activeCat ? 'active' : ''}" data-id="${c.id}">
      ${esc(c.name)}<span class="chip-count">${countOf(c.id)}</span>
    </button>`).join('') +
    `<button class="chip add" id="addCatChip" aria-label="新建分类">${ICON_PLUS}</button>`;

  $('chips').querySelectorAll('.chip[data-id]').forEach(btn => {
    const id = btn.dataset.id;
    let timer = null, longPressed = false;
    btn.addEventListener('pointerdown', () => {
      longPressed = false;
      if (id === ALL) return;
      timer = setTimeout(() => { longPressed = true; openCatMenu(id); }, 550);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, () => clearTimeout(timer)));
    btn.addEventListener('click', () => {
      if (longPressed) return;
      activeCat = id;
      render();
    });
  });
  $('addCatChip').addEventListener('click', () => openCatSheet());

  const activeEl = $('chips').querySelector('.chip.active');
  if (activeEl) activeEl.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}

function sortEvents(list) {
  return list.sort((a, b) => {
    const ta = new Date(a.time).getTime(), tb = new Date(b.time).getTime();
    const va = isNaN(ta) ? null : ta, vb = isNaN(tb) ? null : tb;
    let diff;
    if (va !== null && vb !== null) diff = va - vb;
    else if (va !== null) return -1;          // 标准日期排在自由文字前面
    else if (vb !== null) return 1;
    else diff = (a.createdAt || 0) - (b.createdAt || 0); // 自由文字按创建先后
    return sortDir === 'asc' ? diff : -diff;
  });
}

function renderList() {
  $('listTitle').innerHTML = `<span>${esc(activeCat === ALL ? '全部事件' : catName(activeCat))}</span>`;
  $('catMenuBtn').style.display = activeCat === ALL ? 'none' : 'flex';
  $('sortLabel').textContent = sortDir === 'desc' ? '新 → 旧' : '旧 → 新';

  const scope = activeCat === ALL ? events : events.filter(e => e.categoryId === activeCat);
  const kw = $('searchInput').value.trim().toLowerCase();
  const shown = sortEvents(scope.filter(e => !kw ||
    (e.name || '').toLowerCase().includes(kw) || (e.note || '').toLowerCase().includes(kw)));

  if (shown.length === 0) {
    const title = kw ? '没有找到匹配的事件' : (scope.length ? '' : '这里还没有事件');
    const hint = kw ? '换个关键词试试' : '点右下角 ＋ 记下第一件事';
    $('list').innerHTML = `<div class="empty"><div class="empty-icon">${ICON_NOTE}</div><b>${title}</b>${hint}</div>`;
    return;
  }

  $('list').innerHTML = shown.map(e => `
    <div class="event-card" data-id="${e.id}">
      <div class="event-top">
        <div class="event-name">${esc(e.name)}</div>
        ${activeCat === ALL ? `<div class="event-cat">${esc(catName(e.categoryId))}</div>` : ''}
      </div>
      <div class="event-time">${ICON_CLOCK}${esc(e.time)}</div>
      ${e.note ? `<div class="event-note">${esc(e.note)}</div>` : ''}
    </div>`).join('');

  $('list').querySelectorAll('.event-card').forEach(card => {
    card.addEventListener('click', () => {
      const ev = events.find(x => x.id === card.dataset.id);
      if (ev) openEventSheet(ev);
    });
  });
}

// ---------- 搜索 / 排序 ----------
$('searchInput').addEventListener('input', renderList);
$('sortLabel').addEventListener('click', () => {
  sortDir = sortDir === 'desc' ? 'asc' : 'desc';
  renderList();
});

// ---------- 事件：新建 / 编辑 / 删除 ----------
function renderCatPicker() {
  $('eventCatPicker').innerHTML = categories.map(c =>
    `<button class="pick ${c.id === pickedCatId ? 'active' : ''}" data-id="${c.id}">${esc(c.name)}</button>`).join('');
  $('eventCatPicker').querySelectorAll('.pick').forEach(b => b.addEventListener('click', () => {
    pickedCatId = b.dataset.id; renderCatPicker();
  }));
}

function openEventSheet(ev) {
  editingEventId = ev ? ev.id : null;
  $('eventSheetTitle').textContent = ev ? '编辑事件' : '新建事件';
  $('inputName').value = ev ? ev.name : '';
  $('inputTime').value = ev ? ev.time : nowText();
  $('inputNote').value = ev ? (ev.note || '') : '';
  pickedCatId = ev ? ev.categoryId : (activeCat !== ALL ? activeCat : categories[0].id);
  $('eventDeleteBtn').style.display = ev ? 'block' : 'none';
  renderCatPicker();
  openOverlay('eventOverlay');
  if (!ev) setTimeout(() => $('inputName').focus(), 250);
}
$('addEventBtn').addEventListener('click', () => openEventSheet());
$('eventCancelBtn').addEventListener('click', () => closeOverlay('eventOverlay'));

$('eventSaveBtn').addEventListener('click', () => {
  const name = $('inputName').value.trim();
  const time = $('inputTime').value.trim();
  const note = $('inputNote').value.trim();
  if (!name) { toast('请填写事件名称'); return; }
  if (!time) { toast('请填写时间'); return; }

  if (editingEventId) {
    const ev = events.find(e => e.id === editingEventId);
    if (ev) Object.assign(ev, { name, time, note, categoryId: pickedCatId });
  } else {
    events.push({ id: genId(), categoryId: pickedCatId, name, time, note, createdAt: Date.now() });
  }
  persist();
  closeOverlay('eventOverlay');
  render();
  toast(editingEventId ? '已保存' : '已添加');
});

$('eventDeleteBtn').addEventListener('click', () => {
  const id = editingEventId;
  confirmBox('删除这条事件？', '删除后无法恢复。', () => {
    events = events.filter(e => e.id !== id);
    persist();
    closeOverlay('eventOverlay');
    render();
    toast('已删除');
  });
});

// ---------- 分类：新建 / 重命名 / 删除 ----------
function openCatSheet(cat) {
  editingCatId = cat ? cat.id : null;
  $('catSheetTitle').textContent = cat ? '重命名分类' : '新建分类';
  $('inputCatName').value = cat ? cat.name : '';
  openOverlay('catOverlay');
  setTimeout(() => $('inputCatName').focus(), 250);
}
$('catCancelBtn').addEventListener('click', () => closeOverlay('catOverlay'));

$('catSaveBtn').addEventListener('click', () => {
  const name = $('inputCatName').value.trim();
  if (!name) { toast('请填写分类名称'); return; }
  if (categories.some(c => c.name === name && c.id !== editingCatId)) { toast('已经有同名分类了'); return; }

  if (editingCatId) {
    const c = categories.find(c => c.id === editingCatId);
    if (c) c.name = name;
  } else {
    const c = { id: genId(), name, createdAt: Date.now() };
    categories.push(c);
    activeCat = c.id; // 新建后直接切到这个分类
  }
  persist();
  closeOverlay('catOverlay');
  render();
});

function openCatMenu(id) {
  editingCatId = id;
  openOverlay('actionOverlay');
}
$('catMenuBtn').addEventListener('click', () => openCatMenu(activeCat));
$('actionCancel').addEventListener('click', () => closeOverlay('actionOverlay'));
$('actionRename').addEventListener('click', () => {
  closeOverlay('actionOverlay');
  openCatSheet(categories.find(c => c.id === editingCatId));
});
$('actionDelete').addEventListener('click', () => {
  closeOverlay('actionOverlay');
  const cat = categories.find(c => c.id === editingCatId);
  if (!cat) return;
  if (categories.length === 1) { toast('至少要保留一个分类'); return; }
  const n = countOf(cat.id);
  confirmBox(`删除"${cat.name}"？`, n ? `其中的 ${n} 条事件会一起删除，无法恢复。` : '删除后无法恢复。', () => {
    categories = categories.filter(c => c.id !== cat.id);
    events = events.filter(e => e.categoryId !== cat.id);
    if (activeCat === cat.id) activeCat = ALL;
    persist();
    render();
    toast('已删除分类');
  });
});

// 安卓返回键：先关闭最上层的弹窗，返回 true 表示已处理
window.handleBack = function () {
  for (const id of ['confirmOverlay', 'actionOverlay', 'catOverlay', 'eventOverlay']) {
    if ($(id).classList.contains('open')) { closeOverlay(id); return true; }
  }
  return false;
};

// ---------- 启动 ----------
render();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
