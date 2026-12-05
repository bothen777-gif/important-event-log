// 重要事件记录 - 本地存储，三列：事件名称 / 时间 / 备注
const STORAGE_KEY = 'important_events_v1';

let events = loadEvents();
let editingId = null;

const listEl = document.getElementById('list');
const countLabel = document.getElementById('countLabel');
const overlay = document.getElementById('overlay');
const sheetTitle = document.getElementById('sheetTitle');
const inputName = document.getElementById('inputName');
const inputTime = document.getElementById('inputTime');
const inputNote = document.getElementById('inputNote');
const searchInput = document.getElementById('searchInput');
const sortSelect = document.getElementById('sortSelect');

document.getElementById('addBtn').addEventListener('click', () => openSheet());
document.getElementById('cancelBtn').addEventListener('click', closeSheet);
document.getElementById('saveBtn').addEventListener('click', saveEvent);
overlay.addEventListener('click', (e) => { if (e.target === overlay) closeSheet(); });
searchInput.addEventListener('input', render);
sortSelect.addEventListener('change', render);

function loadEvents() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveEvents() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  } catch (e) {
    alert('保存失败，请检查浏览器存储空间');
  }
}

function openSheet(event) {
  if (event) {
    editingId = event.id;
    sheetTitle.textContent = '编辑事件';
    inputName.value = event.name;
    inputTime.value = event.time;
    inputNote.value = event.note || '';
  } else {
    editingId = null;
    sheetTitle.textContent = '新建事件';
    inputName.value = '';
    inputTime.value = formatTime(new Date().toISOString());
    inputNote.value = '';
  }
  overlay.classList.add('open');
  setTimeout(() => inputName.focus(), 100);
}

function closeSheet() {
  overlay.classList.remove('open');
}

function saveEvent() {
  const name = inputName.value.trim();
  const time = inputTime.value;
  const note = inputNote.value.trim();

  if (!name) {
    alert('请填写事件名称');
    return;
  }
  if (!time) {
    alert('请填写时间');
    return;
  }

  if (editingId) {
    const idx = events.findIndex(e => e.id === editingId);
    if (idx > -1) {
      events[idx] = { ...events[idx], name, time, note };
    }
  } else {
    events.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      name, time, note
    });
  }

  saveEvents();
  closeSheet();
  render();
}

function deleteEvent(id) {
  if (!confirm('确定删除这条事件记录吗？')) return;
  events = events.filter(e => e.id !== id);
  saveEvents();
  render();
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

function render() {
  const keyword = searchInput.value.trim().toLowerCase();
  const sortDir = sortSelect.value;

  let filtered = events.filter(e => {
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
    if (va !== null) return -1; // 能识别的时间排在无法识别的文本前面
    if (vb !== null) return 1;
    // 两边都不是标准时间格式时，按文字排序，保证顺序稳定
    return sortDir === 'asc' ? a.time.localeCompare(b.time) : b.time.localeCompare(a.time);
  });

  countLabel.textContent = `共 ${events.length} 条`;

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="empty">
        <span class="big">🗒️</span>
        ${events.length === 0 ? '还没有记录，点击右下角 ＋ 创建第一条事件' : '没有找到匹配的事件'}
      </div>`;
    return;
  }

  listEl.innerHTML = filtered.map(e => `
    <div class="event-card" data-id="${e.id}">
      <div class="event-name">${escapeHtml(e.name)}</div>
      <div class="event-time">${formatTime(e.time)}</div>
      ${e.note ? `<div class="event-note">${escapeHtml(e.note)}</div>` : ''}
      <div class="event-actions">
        <button class="edit" data-action="edit">编辑</button>
        <button class="del" data-action="del">删除</button>
      </div>
    </div>
  `).join('');

  listEl.querySelectorAll('.event-card').forEach(card => {
    const id = card.getAttribute('data-id');
    card.querySelector('[data-action="edit"]').addEventListener('click', () => {
      const ev = events.find(e => e.id === id);
      if (ev) openSheet(ev);
    });
    card.querySelector('[data-action="del"]').addEventListener('click', () => deleteEvent(id));
  });
}

render();

// PWA: register service worker so the app can be added to home screen and work offline
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
