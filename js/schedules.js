let schedSheetsCache = [];
let schedRowsCache = {};
let activeSchedId = null;
let schedHighlightToday = false;
let schedCtxTarget = null;
let schedAddSlotRowId = null;

const SHIFT_META = {
  'Д': { label: 'День (Д)',       bg: '#4a3d14', fg: '#ffd966', bd: '#6e5a1d' },
  'Н': { label: 'Ночь (Н)',       bg: '#1c334d', fg: '#9fc5e8', bd: '#2a4d73' },
  'В': { label: 'Выходной (В)',   bg: '#1f3827', fg: '#9cd6ae', bd: '#2e543a' },
  'Б': { label: 'Больничный (Б)', bg: '#472525', fg: '#f4b8b8', bd: '#6b3636' },
  'П': { label: 'Пропуск (П)',    bg: '#4f1d1d', fg: '#ff9b9b', bd: '#782b2b' }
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
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('Д')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#4a3d14;border:1px solid #ffd966;"></span> День (Д)</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('Н')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#1c334d;border:1px solid #9fc5e8;"></span> Ночь (Н)</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('В')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#1f3827;border:1px solid #9cd6ae;"></span> Выходной (В)</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('Б')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#472525;border:1px solid #f4b8b8;"></span> Больничный (Б)</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('П')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#4f1d1d;border:1px solid #ff9b9b;"></span> Пропуск (П)</div>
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

  let empCounter = 0;
  let dividerCounter = 0;
  const daysTotal = sheet.days_count || 31;

  const bodyHtml = rows.map(r => {
    const rawName = String(r.emp_name || '').trim();
    const rawBadge = String(r.emp_badge || '').trim();
    const rawPhone = String(r.phone || '').trim().toUpperCase();
    const isDivider = rawBadge === 'DIVIDER' || (!rawBadge && /^смена\b/i.test(rawName));

    if (isDivider) {
      dividerCounter++;
      const divLabel = rawName || `Смена №${dividerCounter}`;
      const delDivBtn = canEditStaff
        ? `<button class="btn-danger" style="padding:1px 6px;font-size:10px;margin-left:10px;" title="Удалить разделитель" onclick="deleteSchedDivider('${r.id}')">✕</button>`
        : '';
      return `<tr style="background:#131722;">
        <td colspan="5" style="background:linear-gradient(90deg, #262e45 0%, #1b2234 100%); color:#c9d6ff; font-weight:800; font-size:12px; letter-spacing:0.6px; text-transform:uppercase; border-top:1px solid #3a4666; border-bottom:1px solid #3a4666; padding:6px 12px;">
          ${PULS.esc(divLabel)}${delDivBtn}
        </td>
        <td colspan="${daysTotal}" style="background:#131722; border-top:1px solid #262e42; border-bottom:1px solid #262e42; padding:0;"></td>
      </tr>`;
    }

    empCounter++;
    const isMe = PULS.user && (rawBadge === PULS.user.badge || (rawName && rawName.toLowerCase() === PULS.user.name.toLowerCase()));
    const matchQ = !q || `${rawName} ${r.operation} ${isSeniorUser ? rawBadge : ''}`.toLowerCase().includes(q);
    if (!matchQ && rawName) return '';

    // Исправление сдвига колонок в «Графике старших», если 1-й день (Д/Н/В/Б/П) попал в поле phone
    const isShiftedSenior = Boolean(sheet.is_senior && SHIFT_META[rawPhone]);
    const cleanPhone = isShiftedSenior ? '' : (r.phone || '');
    const daysObj = Object.assign({}, r.days || {});
    if (isShiftedSenior) {
      for (let d = daysTotal; d >= 2; d--) {
        daysObj[d] = daysObj[d - 1] || '';
      }
      daysObj[1] = rawPhone;
    }

    const showId = (isSeniorUser || isMe) ? (rawBadge || '—') : (rawBadge ? '••••••' : '—');
    const showPhone = (isSeniorUser || isMe) ? cleanPhone : (cleanPhone ? '••••••' : '');

    let fioCell = '';
    if (!rawName && canEditStaff) {
      fioCell = `<td style="text-align:center;cursor:pointer;background:#182420;" onclick="openSchedEmpModal('${r.id}')"><span style="color:#2ecc71;font-weight:800;font-size:18px;">+</span></td>`;
    } else {
      const delBtn = (rawName && canEditStaff)
        ? `<button class="btn-danger" style="padding:2px 6px;font-size:11px;margin-left:6px;" title="Освободить место" onclick="clearSchedRow('${r.id}', '${PULS.esc(rawName)}')">🗑️</button>`
        : '';
      fioCell = `<td style="font-weight:600;color:#fff;">${PULS.esc(rawName || '—')}${delBtn}</td>`;
    }

    let cellsHtml = '';
    for (let d = 1; d <= daysTotal; d++) {
      const code = String(daysObj[d] || '').toUpperCase();
      const meta = SHIFT_META[code];
      const bg = meta ? meta.bg : '#181e2c';
      const fg = meta ? meta.fg : '#8b93a7';
      const bd = meta ? `box-shadow:inset 0 0 0 1px ${meta.bd};` : '';
      const isToday = schedHighlightToday && d === todayDay;
      const todayRing = isToday ? 'box-shadow:inset 0 0 0 2px #7c5cff;' : bd;
      const ctxAttr = (canEditShifts && rawName)
        ? `oncontextmenu="openSchedCtx(event, '${r.id}', ${d}); return false;" style="background:${bg};color:${fg};text-align:center;font-weight:800;cursor:context-menu;${todayRing}"`
        : `style="background:${bg};color:${fg};text-align:center;font-weight:800;${todayRing}"`;
      cellsHtml += `<td ${ctxAttr}>${PULS.esc(code)}</td>`;
    }

    return `<tr data-isme="${isMe ? '1' : '0'}" style="${isMe ? 'outline:2px solid #2ecc71;' : ''}">
      <td class="num" style="color:#8b93a7;">${empCounter}</td>
      <td style="font-family:Consolas,monospace;color:#8b93a7;">${PULS.esc(showId)}</td>
      ${fioCell}
      <td style="color:#4ecdc4;">${PULS.esc(r.operation || '')}</td>
      <td style="color:#8b93a7;">${PULS.esc(showPhone)}</td>
      ${cellsHtml}
    </tr>`;
  }).join('');

  const addSlotBtn = canEditStaff
    ? `<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
         <button class="btn-add" onclick="addEmptySchedSlot()">➕ Согласовать место (добавить строку)</button>
         <button class="btn-refresh" style="border-color:#6fa8ff;color:#9fc5e8;" onclick="addSchedDivider()">➖ Добавить разделитель смены</button>
       </div>`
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
  const sheet = schedSheetsCache.find(s => s.id === activeSchedId);
  const rows = schedRowsCache[activeSchedId] || [];
  const row = rows.find(r => r.id === schedCtxTarget.rowId);
  if (!row) return;

  const daysTotal = (sheet && sheet.days_count) || 31;
  const rawPhone = String(row.phone || '').trim().toUpperCase();
  const isShiftedSenior = Boolean(sheet && sheet.is_senior && SHIFT_META[rawPhone]);

  const nextDays = Object.assign({}, row.days || {});
  if (isShiftedSenior) {
    for (let d = daysTotal; d >= 2; d--) {
      nextDays[d] = nextDays[d - 1] || '';
    }
    nextDays[1] = rawPhone;
    row.phone = '';
  }

  if (letter) nextDays[schedCtxTarget.dayNum] = letter;
  else delete nextDays[schedCtxTarget.dayNum];

  row.days = nextDays;
  paintActiveSchedule();
  const patch = isShiftedSenior ? { days: nextDays, phone: '' } : { days: nextDays };
  await sb.from('schedule_rows').update(patch).eq('id', row.id);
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

async function addSchedDivider() {
  if (!activeSchedId) return;
  const rows = schedRowsCache[activeSchedId] || [];
  const nextNum = rows.filter(r => r.emp_badge === 'DIVIDER').length + 1;
  const title = prompt('Название разделителя смены:', `Смена №${nextNum}`);
  if (!title || !title.trim()) return;
  await sb.from('schedule_rows').insert({
    sheet_id: activeSchedId,
    row_order: rows.length + 1,
    emp_badge: 'DIVIDER',
    emp_name: title.trim()
  });
  selectSchedSheet(activeSchedId, true);
}

async function deleteSchedDivider(rowId) {
  if (!confirm('Удалить этот разделитель смены?')) return;
  await sb.from('schedule_rows').delete().eq('id', rowId);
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
