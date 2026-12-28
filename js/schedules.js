let schedSheetsCache = [];
let schedRowsCache = {};
let activeSchedId = null;
let schedHighlightToday = false;
let schedCtxTarget = null;
let schedAddSlotRowId = null;

const SHIFT_META = {
  'Д': { label: 'День (Д)', bg: '#ffd966' },
  'Н': { label: 'Ночь (Н)', bg: '#9fc5e8' },
  'В': { label: 'Выходной (В)', bg: '#b6d7a8' },
  'Б': { label: 'Больничный (Б)', bg: '#f4cccc' },
  'П': { label: 'Пропуск (П)', bg: '#ea9999' }
};

function renderSchedulesModule() {
  const root = document.getElementById('view-sched');
  if (!root) return;
  const canCreateMonth = PULS.hasPerm('edit_sched_staff') || PULS.hasPerm('edit_senior_staff');

  root.innerHTML = `
    <div class="floor-tabs" style="justify-content:space-between;">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;" id="sched-sheets-tabs"></div>
      ${canCreateMonth ? '<div style="display:flex;gap:8px;flex-wrap:wrap;"><button class="btn-refresh" style="border-color:#7c5cff;color:#c9b8ff;" onclick="openNewSchedSheetModal()">➕ Новый лист / месяц</button></div>' : ''}
    </div>

    <div class="bar" id="sched-bar" style="display:none; margin-top:6px;">
      <input class="search-input" id="sched-search-inp" placeholder="Поиск сотрудника (ФИО, операция)…" oninput="paintActiveSchedule()">
      <button class="btn-refresh" id="btn-sched-today" onclick="toggleSchedToday()">📅 Сегодня</button>
      <button class="btn-refresh" onclick="findMeInSched()">🎯 Найти меня</button>
    </div>

    <div id="sched-table-wrap"><div class="empty">Загрузка графиков…</div></div>

    <!-- Контекстное меню смен (ПКМ) -->
    <div id="sched-ctx-menu" class="profile-menu" style="position:fixed; min-width:210px; z-index:260;">
      <div style="padding:6px 10px; font-size:11px; color:#8b93a7; text-transform:uppercase;">Выставить смену</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('Д')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#ffd966;"></span> День (Д)</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('Н')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#9fc5e8;"></span> Ночь (Н)</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('В')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#b6d7a8;"></span> Выходной (В)</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('Б')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#f4cccc;"></span> Больничный (Б)</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('П')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#ea9999;"></span> Пропуск (П)</div>
      <div style="height:1px;background:#2c3242;margin:4px 0;"></div>
      <div class="nav-item" style="padding:8px 10px;color:#ff9b9b;" onclick="applyShiftChoice('')">✕ Очистить ячейку</div>
    </div>

    <!-- Окно добавления сотрудника в пустую строку (+) -->
    <div class="modal-overlay" id="sched-emp-modal" onclick="if(event.target===this) closeSchedEmpModal()">
      <div class="modal">
        <div class="modal-title">➕ Добавить сотрудника в график</div>
        <input id="se-badge" placeholder="Бейдж (ID сотрудника)">
        <input id="se-name" placeholder="ФИО сотрудника">
        <input id="se-op" placeholder="Операция (например: Размещение)">
        <input id="se-phone" placeholder="Телефон (необязательно)">
        <button class="btn-add" onclick="submitSchedEmp()">✓ Сохранить в график</button>
        <button class="btn-refresh" style="width:100%;" onclick="closeSchedEmpModal()">Отмена</button>
        <span class="modal-close" onclick="closeSchedEmpModal()">✕</span>
      </div>
    </div>

    <!-- Окно создания нового листа/месяца графика -->
    <div class="modal-overlay" id="sched-sheet-modal" onclick="if(event.target===this) closeNewSchedSheetModal()">
      <div class="modal">
        <div class="modal-title">📅 Создать новый лист графика</div>
        <input id="ns-title" placeholder="Название отдела (например: Переупаковка)">
        <input id="ns-month" placeholder="Месяц и год (например: Январь 2027)">
        <input id="ns-days" type="number" min="28" max="31" value="31" placeholder="Дней в месяце (28–31)">
        <input id="ns-slots" type="number" min="1" max="80" value="15" placeholder="Количество строк (мест)">
        ${PULS.hasPerm('edit_senior_staff') ? '<label style="display:flex;align-items:center;gap:8px;font-size:14px;"><input type="checkbox" id="ns-senior" style="width:18px;height:18px;accent-color:#7c5cff;"><span>Это «График старших»</span></label>' : ''}
        <button class="btn-add" onclick="submitNewSchedSheet()">✓ Создать график</button>
        <button class="btn-refresh" style="width:100%;" onclick="closeNewSchedSheetModal()">Отмена</button>
        <span class="modal-close" onclick="closeNewSchedSheetModal()">✕</span>
      </div>
    </div>
  `;

  loadSchedulesAll(false);
}

async function loadSchedulesAll(force) {
  const canViewSenior = PULS.hasPerm('view_senior_sched');
  const { data: sheets } = await sb.from('schedule_sheets').select('*').order('sort_order').order('title');
  schedSheetsCache = (sheets || []).filter(s => canViewSenior || !s.is_senior);

  const tabsEl = document.getElementById('sched-sheets-tabs');
  if (!tabsEl) return;

  if (!schedSheetsCache.length) {
    tabsEl.innerHTML = '';
    document.getElementById('sched-table-wrap').innerHTML = '<div class="empty">Листов графиков пока нет. Нажмите «➕ Новый лист / месяц».</div>';
    return;
  }

  tabsEl.innerHTML = schedSheetsCache.map(s => `
    <button class="floor-tab ${s.id === activeSchedId ? 'active' : ''}" onclick="selectSchedSheet('${PULS.esc(s.id)}')">
      ${PULS.esc(s.title)}${s.month_label ? ` (${PULS.esc(s.month_label)})` : ''}
    </button>
  `).join('');

  if (!activeSchedId || !schedSheetsCache.some(s => s.id === activeSchedId)) {
    activeSchedId = schedSheetsCache[0].id;
  }
  await selectSchedSheet(activeSchedId, force);
}

async function selectSchedSheet(sheetId, force) {
  activeSchedId = sheetId;
  document.querySelectorAll('#sched-sheets-tabs .floor-tab').forEach(b => {
    b.classList.toggle('active', b.getAttribute('onclick').includes(`'${sheetId}'`));
  });
  document.getElementById('sched-bar').style.display = 'flex';

  if (force || !schedRowsCache[sheetId]) {
    document.getElementById('sched-table-wrap').innerHTML = '<div class="empty">Загрузка таблицы…</div>';
    const { data: rows } = await sb.from('schedule_rows').select('*').eq('sheet_id', sheetId).order('row_order');
    schedRowsCache[sheetId] = rows || [];
  }
  paintActiveSchedule();
}

function paintActiveSchedule() {
  const sheet = schedSheetsCache.find(s => s.id === activeSchedId);
  const wrap = document.getElementById('sched-table-wrap');
  if (!sheet || !wrap) return;

  const rows = schedRowsCache[sheet.id] || [];
  const q = (document.getElementById('sched-search-inp').value || '').trim().toLowerCase();
  const isSeniorUser = PULS.isSeniorOrAbove();
  const canEditShifts = sheet.is_senior ? PULS.hasPerm('edit_senior_shifts') : PULS.hasPerm('edit_sched_shifts');
  const canEditStaff  = sheet.is_senior ? PULS.hasPerm('edit_senior_staff')  : PULS.hasPerm('edit_sched_staff');
  const todayDay = new Date().getDate();

  let dayHeaders = '';
  for (let d = 1; d <= (sheet.days_count || 31); d++) {
    const isToday = schedHighlightToday && d === todayDay;
    dayHeaders += `<th style="text-align:center; min-width:32px; ${isToday ? 'background:#2c2459;color:#fff;box-shadow:inset 0 0 0 2px #7c5cff;' : ''}">${d}</th>`;
  }

  const bodyHtml = rows.map((r, idx) => {
    const isMe = PULS.user && (r.emp_badge === PULS.user.badge || (r.emp_name && r.emp_name.toLowerCase() === PULS.user.name.toLowerCase()));
    const matchQ = !q || `${r.emp_name} ${r.operation} ${isSeniorUser ? r.emp_badge : ''}`.toLowerCase().includes(q);
    if (!matchQ && r.emp_name) return '';

    const showId = (isSeniorUser || isMe) ? (r.emp_badge || '—') : (r.emp_badge ? '••••••' : '—');
    const showPhone = (isSeniorUser || isMe) ? (r.phone || '') : (r.phone ? '••••••' : '');

    let fioCell = '';
    if (!r.emp_name && canEditStaff) {
      fioCell = `<td style="text-align:center;cursor:pointer;background:#182420;" onclick="openSchedEmpModal('${r.id}')"><span style="color:#2ecc71;font-weight:800;font-size:18px;">+</span></td>`;
    } else {
      const delBtn = (r.emp_name && canEditStaff)
        ? `<button class="btn-danger" style="padding:2px 6px;font-size:11px;margin-left:6px;" title="Освободить место" onclick="clearSchedRow('${r.id}', '${PULS.esc(r.emp_name)}')">🗑️</button>`
        : '';
      fioCell = `<td style="font-weight:600;color:#fff;">${PULS.esc(r.emp_name || '—')}${delBtn}</td>`;
    }

    let cellsHtml = '';
    const daysObj = r.days || {};
    for (let d = 1; d <= (sheet.days_count || 31); d++) {
      const code = String(daysObj[d] || '').toUpperCase();
      const meta = SHIFT_META[code];
      const bg = meta ? meta.bg : '#1b2132';
      const fg = meta ? '#12151c' : '#8b93a7';
      const isToday = schedHighlightToday && d === todayDay;
      const ctxAttr = (canEditShifts && r.emp_name)
        ? `oncontextmenu="openSchedCtx(event, '${r.id}', ${d}); return false;" style="background:${bg};color:${fg};text-align:center;font-weight:800;cursor:context-menu;${isToday ? 'box-shadow:inset 0 0 0 2px #7c5cff;' : ''}"`
        : `style="background:${bg};color:${fg};text-align:center;font-weight:800;${isToday ? 'box-shadow:inset 0 0 0 2px #7c5cff;' : ''}"`;
      cellsHtml += `<td ${ctxAttr}>${PULS.esc(code)}</td>`;
    }

    return `<tr data-isme="${isMe ? '1' : '0'}" style="${isMe ? 'outline:2px solid #2ecc71;' : ''}">
      <td class="num" style="color:#8b93a7;">${idx + 1}</td>
      <td style="font-family:Consolas,monospace;color:#8b93a7;">${PULS.esc(showId)}</td>
      ${fioCell}
      <td style="color:#4ecdc4;">${PULS.esc(r.operation || '')}</td>
      <td style="color:#8b93a7;">${PULS.esc(showPhone)}</td>
      ${cellsHtml}
    </tr>`;
  }).join('');

  const addSlotBtn = canEditStaff
    ? `<div style="margin-top:10px;"><button class="btn-add" onclick="addEmptySchedSlot()">➕ Согласовать место (добавить строку)</button></div>`
    : '';

  wrap.innerHTML = `
    <div class="tbl-wrap">
      <table class="tbl">
        <thead><tr><th>№</th><th>ID</th><th>ФИО</th><th>Операция</th><th>Телефон</th>${dayHeaders}</tr></thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    </div>
    ${addSlotBtn}
  `;
}

function toggleSchedToday() {
  schedHighlightToday = !schedHighlightToday;
  document.getElementById('btn-sched-today').classList.toggle('active-tool', schedHighlightToday);
  paintActiveSchedule();
}

function findMeInSched() {
  const tr = document.querySelector('#sched-table-wrap tr[data-isme="1"]');
  if (!tr) { alert('Ваша строка не найдена в этом графике'); return; }
  if (!schedHighlightToday) toggleSchedToday();
  tr.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
}

function openSchedCtx(e, rowId, dayNum) {
  e.preventDefault();
  schedCtxTarget = { rowId, dayNum };
  const m = document.getElementById('sched-ctx-menu');
  m.style.left = Math.min(window.innerWidth - 220, e.clientX) + 'px';
  m.style.top  = Math.min(window.innerHeight - 260, e.clientY) + 'px';
  m.classList.add('show');
}
document.addEventListener('click', () => {
  const m = document.getElementById('sched-ctx-menu');
  if (m) m.classList.remove('show');
});

async function applyShiftChoice(letter) {
  if (!schedCtxTarget || !activeSchedId) return;
  const rows = schedRowsCache[activeSchedId] || [];
  const row = rows.find(r => r.id === schedCtxTarget.rowId);
  if (!row) return;

  const nextDays = Object.assign({}, row.days || {});
  if (letter) nextDays[schedCtxTarget.dayNum] = letter;
  else delete nextDays[schedCtxTarget.dayNum];

  row.days = nextDays;
  paintActiveSchedule();
  await sb.from('schedule_rows').update({ days: nextDays }).eq('id', row.id);
}

function openSchedEmpModal(rowId) {
  schedAddSlotRowId = rowId;
  ['se-badge', 'se-name', 'se-op', 'se-phone'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('sched-emp-modal').classList.add('show');
}
function closeSchedEmpModal() { document.getElementById('sched-emp-modal').classList.remove('show'); }

async function submitSchedEmp() {
  const badge = document.getElementById('se-badge').value.trim();
  const name  = document.getElementById('se-name').value.trim();
  const op    = document.getElementById('se-op').value.trim();
  const phone = document.getElementById('se-phone').value.trim();
  if (!badge || !name) { alert('Введите бейдж (ID) и ФИО сотрудника'); return; }

  await sb.from('schedule_rows').update({ emp_badge: badge, emp_name: name, operation: op, phone }).eq('id', schedAddSlotRowId);
  // Автовыдача доступа Кладовщика, если сотрудника ещё нет в таблице employees
  const { data: ex } = await sb.from('employees').select('badge').eq('badge', badge).maybeSingle();
  if (!ex) {
    await sb.from('employees').insert({ badge, pin: badge, full_name: name, role: 'Кладовщик' });
  }
  closeSchedEmpModal();
  selectSchedSheet(activeSchedId, true);
}

async function clearSchedRow(rowId, empName) {
  if (!confirm('Освободить место и очистить строку сотрудника «' + empName + '»?')) return;
  await sb.from('schedule_rows').update({ emp_badge: '', emp_name: '', operation: '', phone: '', days: {} }).eq('id', rowId);
  selectSchedSheet(activeSchedId, true);
}

async function addEmptySchedSlot() {
  if (!activeSchedId) return;
  const rows = schedRowsCache[activeSchedId] || [];
  await sb.from('schedule_rows').insert({ sheet_id: activeSchedId, row_order: rows.length + 1 });
  selectSchedSheet(activeSchedId, true);
}

function openNewSchedSheetModal() { document.getElementById('sched-sheet-modal').classList.add('show'); }
function closeNewSchedSheetModal() { document.getElementById('sched-sheet-modal').classList.remove('show'); }

async function submitNewSchedSheet() {
  const title = document.getElementById('ns-title').value.trim();
  const monthLabel = document.getElementById('ns-month').value.trim();
  const daysCount = Math.min(31, Math.max(28, parseInt(document.getElementById('ns-days').value, 10) || 31));
  const slotsCount = Math.min(80, Math.max(1, parseInt(document.getElementById('ns-slots').value, 10) || 15));
  const isSenior = Boolean(document.getElementById('ns-senior') && document.getElementById('ns-senior').checked);
  if (!title) { alert('Введите название отдела'); return; }

  const id = 'sched_' + Date.now();
  await sb.from('schedule_sheets').insert({ id, title, month_label: monthLabel, is_senior: isSenior, days_count: daysCount, sort_order: schedSheetsCache.length + 1 });

  const batch = [];
  for (let i = 1; i <= slotsCount; i++) {
    batch.push({ sheet_id: id, row_order: i });
  }
  await sb.from('schedule_rows').insert(batch);

  closeNewSchedSheetModal();
  activeSchedId = id;
  loadSchedulesAll(true);
}

window.ensureSupabaseReady().then(() => {
  sb.channel('sched-watch')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'schedule_sheets' }, () => {
      if (PULS.user && document.getElementById('view-sched').style.display !== 'none') loadSchedulesAll(true);
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'schedule_rows' }, payload => {
      const shId = (payload.new && payload.new.sheet_id) || (payload.old && payload.old.sheet_id);
      if (shId && shId === activeSchedId && PULS.user) selectSchedSheet(activeSchedId, true);
    })
    .subscribe();
});
