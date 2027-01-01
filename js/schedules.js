let schedSheetsCache = [];
let schedRowsCache = {};
let activeSchedId = null;
let activeSchedMonth = '';
let schedHighlightToday = false;
let schedCtxTarget = null;
let schedAddSlotRowId = null;
let schedDirtyCells = {}; // { "rowId:dayNum": { val: 'Д', ts: 1735680000000 } }

const SHIFT_META = {
  'Д': { label: 'День (Д)',       bg: 'rgba(255, 224, 130, 0.62)', fg: '#2b1e00', bd: 'rgba(217, 173, 43, 0.55)' },
  'Н': { label: 'Ночь (Н)',       bg: 'rgba(179, 212, 245, 0.62)', fg: '#091d33', bd: 'rgba(105, 159, 214, 0.55)' },
  'В': { label: 'Выходной (В)',   bg: 'rgba(186, 227, 198, 0.62)', fg: '#0b2915', bd: 'rgba(110, 179, 131, 0.55)' },
  'Б': { label: 'Больничный (Б)', bg: 'rgba(244, 194, 194, 0.62)', fg: '#3b0c0c', bd: 'rgba(209, 125, 125, 0.55)' },
  'П': { label: 'Пропуск (П)',    bg: 'rgba(237, 166, 166, 0.66)', fg: '#3d0808', bd: 'rgba(196, 98, 98, 0.6)' }
};

function renderSchedulesModule() {
  const root = document.getElementById('view-sched');
  if (!root) return;
  const canCreateMonth = PULS.hasPerm('edit_sched_staff') || PULS.hasPerm('edit_senior_staff');

  root.innerHTML = `
    <div class="floor-tabs" style="justify-content:space-between;">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <select id="sched-month-select" class="search-input" style="max-width:190px;min-width:150px;padding:7px 12px;font-weight:700;border-color:#7c5cff;" onchange="onSchedMonthChange(this.value)"></select>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;" id="sched-sheets-tabs"></div>
      </div>
      ${canCreateMonth ? '<div style="display:flex;gap:8px;flex-wrap:wrap;"><button class="btn-refresh" style="border-color:#7c5cff;color:#c9b8ff;" onclick="openNewSchedSheetModal()">➕ Новый лист / месяц</button><button class="btn-danger" style="padding:7px 12px;font-size:13px;" onclick="deleteCurrentSchedSheet()" title="Удалить текущий лист">🗑️ Удалить лист</button></div>' : ''}
    </div>

    <div class="bar" id="sched-bar" style="display:none; margin-top:6px;">
      <input class="search-input" id="sched-search-inp" placeholder="Поиск сотрудника (ФИО, операция)…" oninput="paintActiveSchedule()">
      <button class="btn-refresh" id="btn-sched-today" onclick="toggleSchedToday()">📅 Сегодня</button>
      <button class="btn-refresh" onclick="findMeInSched()">🎯 Найти меня</button>
    </div>

    <div id="sched-table-wrap"><div class="empty">Загрузка графиков…</div></div>

    <!-- Контекстное меню смен (ПКМ) -->
    <div id="sched-ctx-menu" class="profile-menu" style="position:fixed; right:auto; width:220px; min-width:210px; max-width:240px; z-index:260;">
      <div style="padding:6px 10px; font-size:11px; color:#8b93a7; text-transform:uppercase;">Выставить смену</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('Д')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#ffe082;border:1px solid #d9ad2b;"></span> День (Д)</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('Н')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#b3d4f5;border:1px solid #699fd6;"></span> Ночь (Н)</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('В')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#bae3c6;border:1px solid #6eb383;"></span> Выходной (В)</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('Б')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#f4c2c2;border:1px solid #d17d7d;"></span> Больничный (Б)</div>
      <div class="nav-item" style="padding:8px 10px;" onclick="applyShiftChoice('П')"><span style="display:inline-block;width:14px;height:14px;border-radius:4px;background:#eda6a6;border:1px solid #c46262;"></span> Пропуск (П)</div>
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
      <div class="modal" style="width:390px;">
        <div class="modal-title">📅 Создать график на новый месяц</div>
        <div style="font-size:12px;color:#8b93a7;">Взять сотрудников и ритм смен из листа:</div>
        <select id="ns-source-sheet" onchange="onNsSourceChange(this.value)"></select>
        <input id="ns-title" placeholder="Название отдела (например: График парковка)">
        <input id="ns-month" placeholder="Новый месяц (например: Январь)">
        <input id="ns-days" type="number" min="28" max="31" value="31" placeholder="Дней в месяце (28–31)">
        <div id="ns-slots-wrap" style="display:none;">
          <input id="ns-slots" type="number" min="1" max="80" value="15" placeholder="Количество строк (мест)">
        </div>
        <label id="ns-trend-wrap" style="display:flex;align-items:center;gap:8px;font-size:13px;color:#c9d6ff;">
          <input type="checkbox" id="ns-auto-trend" checked style="width:18px;height:18px;accent-color:#7c5cff;">
          <span>Автозаполнить смены по тенденции прошлого месяца</span>
        </label>
        ${PULS.hasPerm('edit_senior_staff') ? '<label style="display:flex;align-items:center;gap:8px;font-size:14px;"><input type="checkbox" id="ns-senior" style="width:18px;height:18px;accent-color:#7c5cff;"><span>Это «График старших»</span></label>' : ''}
        <button class="btn-add" id="ns-create-btn" onclick="submitNewSchedSheet()">✓ Создать график</button>
        <button class="btn-refresh" style="width:100%;" onclick="closeNewSchedSheetModal()">Отмена</button>
        <span class="modal-close" onclick="closeNewSchedSheetModal()">✕</span>
      </div>
    </div>

    <!-- Контекстное меню (ПКМ) для пустой строки (+) -->
    <div id="sched-slot-ctx-menu" class="profile-menu" style="position:fixed; right:auto; width:225px; min-width:210px; max-width:240px; z-index:265;">
      <div style="padding:6px 10px; font-size:11px; color:#8b93a7; text-transform:uppercase;">Свободное место</div>
      <div class="nav-item" style="padding:8px 10px; color:#ff9b9b;" onclick="deleteEmptySchedSlot()">🗑️ Удалить место (строку)</div>
    </div>

    <!-- Окно согласования места с руководителем -->
    <div class="modal-overlay" id="sched-approve-modal" onclick="if(event.target===this) closeApproveSlotModal()">
      <div class="modal" style="width:390px;">
        <div class="modal-title" style="color:#ffb07c;">⚠️ Согласование места</div>
        <div style="font-size:13px; color:#c9cfdd; line-height:1.45;">
          Добавление нового места в график сотрудников проводится <b>строго по согласованию с руководителем</b>.
        </div>
        <div style="font-size:12px; color:#8b93a7; margin-top:4px;">В какую смену добавить место?</div>
        <select id="approve-shift-select"></select>
        <div style="font-size:12px; color:#8b93a7; margin-top:2px;">Подтвердите, что разрешение от руководителя получено:</div>
        <button class="btn-add" id="approve-confirm-btn" onclick="confirmApproveSchedSlot()">✓ Подтверждаю, согласование имеется</button>
        <button class="btn-refresh" style="width:100%;" onclick="closeApproveSlotModal()">Отмена</button>
        <span class="modal-close" onclick="closeApproveSlotModal()">✕</span>
      </div>
    </div>
  `;

  loadSchedulesAll(false);
}

function getSheetMonthNorm(s) {
  return String((s && s.month_label) || '').trim() || 'Декабрь';
}

function renderSchedMonthAndTabs() {
  const monthSel = document.getElementById('sched-month-select');
  const tabsEl = document.getElementById('sched-sheets-tabs');
  if (!tabsEl) return;

  if (!schedSheetsCache.length) {
    if (monthSel) monthSel.style.display = 'none';
    tabsEl.innerHTML = '';
    document.getElementById('sched-table-wrap').innerHTML = '<div class="empty">Листов графиков пока нет. Нажмите «➕ Новый лист / месяц».</div>';
    return;
  }

  const months = [];
  schedSheetsCache.forEach(s => {
    const m = getSheetMonthNorm(s);
    if (!months.includes(m)) months.push(m);
  });

  if (activeSchedId) {
    const curSheet = schedSheetsCache.find(s => s.id === activeSchedId);
    if (curSheet) activeSchedMonth = getSheetMonthNorm(curSheet);
  }
  if (!activeSchedMonth || !months.includes(activeSchedMonth)) {
    activeSchedMonth = months[0];
  }

  if (monthSel) {
    monthSel.style.display = '';
    monthSel.innerHTML = months.map(m => `<option value="${PULS.esc(m)}" ${m === activeSchedMonth ? 'selected' : ''}>📅 ${PULS.esc(m)}</option>`).join('');
  }

  const filteredSheets = schedSheetsCache.filter(s => getSheetMonthNorm(s) === activeSchedMonth);
  tabsEl.innerHTML = filteredSheets.map(s => `
    <button class="floor-tab ${s.id === activeSchedId ? 'active' : ''}" onclick="selectSchedSheet('${PULS.esc(s.id)}')">
      ${PULS.esc(s.title)}
    </button>
  `).join('');

  if (!activeSchedId || !filteredSheets.some(s => s.id === activeSchedId)) {
    activeSchedId = filteredSheets[0] ? filteredSheets[0].id : null;
  }
}

function onSchedMonthChange(monthVal) {
  activeSchedMonth = monthVal;
  const filtered = schedSheetsCache.filter(s => getSheetMonthNorm(s) === activeSchedMonth);
  activeSchedId = filtered[0] ? filtered[0].id : null;
  renderSchedMonthAndTabs();
  if (activeSchedId) selectSchedSheet(activeSchedId, false);
}

async function loadSchedulesAll(force) {
  const canViewSenior = PULS.hasPerm('view_senior_sched');
  const { data: sheets } = await sb.from('schedule_sheets').select('*').order('sort_order').order('title');
  schedSheetsCache = (sheets || []).filter(s => canViewSenior || !s.is_senior);

  renderSchedMonthAndTabs();
  if (activeSchedId) {
    await selectSchedSheet(activeSchedId, force);
  }
}

async function selectSchedSheet(sheetId, force, silent) {
  activeSchedId = sheetId;
  const sheet = schedSheetsCache.find(s => s.id === sheetId);
  if (sheet && getSheetMonthNorm(sheet) !== activeSchedMonth) {
    activeSchedMonth = getSheetMonthNorm(sheet);
    renderSchedMonthAndTabs();
  }
  document.querySelectorAll('#sched-sheets-tabs .floor-tab').forEach(b => {
    b.classList.toggle('active', b.getAttribute('onclick').includes(`'${sheetId}'`));
  });
  const bar = document.getElementById('sched-bar');
  if (bar) bar.style.display = 'flex';

  if (force || !schedRowsCache[sheetId]) {
    if (!silent && !schedRowsCache[sheetId]) {
      document.getElementById('sched-table-wrap').innerHTML = '<div class="empty">Загрузка таблицы…</div>';
    }
    const { data: rows, error } = await sb.from('schedule_rows').select('*').eq('sheet_id', sheetId).order('row_order');
    if (error || !rows) return; // при сбое сети не стираем уже открытую таблицу

    // Сохраняем локальные изменения ячеек, сделанные менее 10 секунд назад, чтобы фоновый опрос не перетёр их
    const now = Date.now();
    rows.forEach(r => {
      const days = Object.assign({}, r.days || {});
      Object.keys(schedDirtyCells).forEach(k => {
        const [rId, dStr] = k.split(':');
        const entry = schedDirtyCells[k];
        if (String(r.id) === rId) {
          if (now - entry.ts < 10000) {
            if (entry.val) days[dStr] = entry.val;
            else delete days[dStr];
          } else {
            delete schedDirtyCells[k];
          }
        }
      });
      r.days = days;
    });

    const prevJson = JSON.stringify(schedRowsCache[sheetId] || []);
    const nextJson = JSON.stringify(rows);
    schedRowsCache[sheetId] = rows;

    // Если это тихое фоновое обновление и данные в таблице не изменились — вообще не трогаем DOM
    if (silent && prevJson === nextJson) return;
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

  const thStyle = 'background:rgba(226, 233, 246, 0.56); color:#0f172a; border-bottom:1px solid rgba(148, 163, 184, 0.48); border-right:1px solid rgba(148, 163, 184, 0.32);';
  const endColThStyle = 'background:rgba(203, 215, 238, 0.62); min-width:22px; width:22px; padding:0; border-left:1px solid rgba(100, 116, 139, 0.45); border-bottom:1px solid rgba(148, 163, 184, 0.48);';
  let dayHeaders = '';
  for (let d = 1; d <= (sheet.days_count || 31); d++) {
    const isToday = schedHighlightToday && d === todayDay;
    dayHeaders += `<th style="text-align:center; min-width:32px; ${isToday ? 'background:rgba(124,92,255,0.28);color:#1e1b4b;box-shadow:inset 0 0 0 2px #7c5cff;' : thStyle}">${d}</th>`;
  }
  dayHeaders += `<th style="${endColThStyle}"></th>`;

  let empCounter = 0;
  let dividerCounter = 0;
  const daysTotal = sheet.days_count || 31;

  const bodyHtml = rows.map(r => {
    const rawName = String(r.emp_name || '').trim();
    const rawBadge = String(r.emp_badge || '').trim();
    const rawPhone = String(r.phone || '').trim().toUpperCase();

    const leftColsSpan = sheet.is_senior ? 3 : 5;
    const endColTdStyle = 'background:rgba(203, 215, 238, 0.56); width:22px; min-width:22px; padding:0; border-left:1px solid rgba(100, 116, 139, 0.45); border-bottom:1px solid rgba(148, 163, 184, 0.38);';

    // 1. Закрывающая полоса без номера смены (строка 17 и конечные полосы)
    if (rawBadge === 'CLOSING') {
      return `<tr>
        <td colspan="${leftColsSpan}" style="background:rgba(203, 215, 238, 0.52); height:24px; border-top:1px solid rgba(100, 116, 139, 0.42); border-bottom:1px solid rgba(100, 116, 139, 0.42); padding:0;"></td>
        <td colspan="${daysTotal}" style="background:rgba(218, 226, 242, 0.34); height:24px; border-top:1px solid rgba(100, 116, 139, 0.32); border-bottom:1px solid rgba(100, 116, 139, 0.32); padding:0;"></td>
        <td style="background:rgba(203, 215, 238, 0.56); height:24px; border-left:1px solid rgba(100, 116, 139, 0.45); border-top:1px solid rgba(100, 116, 139, 0.42); border-bottom:1px solid rgba(100, 116, 139, 0.42); padding:0;"></td>
      </tr>`;
    }

    // 2. Разделители смен («Смена №1», «Смена №2» и т.д.)
    const isShiftDivider = rawBadge === 'DIVIDER' || (!rawBadge && /^смена\b/i.test(rawName));
    if (isShiftDivider) {
      dividerCounter++;
      const divLabel = rawName || `Смена №${dividerCounter}`;
      return `<tr>
        <td colspan="${leftColsSpan}" style="background:rgba(203, 215, 238, 0.58); color:#0f172a; font-weight:800; font-size:12px; letter-spacing:0.6px; text-transform:uppercase; border-top:1px solid rgba(100, 116, 139, 0.42); border-bottom:1px solid rgba(100, 116, 139, 0.42); padding:6px 12px;">
          ${PULS.esc(divLabel)}
        </td>
        <td colspan="${daysTotal}" style="background:rgba(218, 226, 242, 0.36); border-top:1px solid rgba(100, 116, 139, 0.32); border-bottom:1px solid rgba(100, 116, 139, 0.32); padding:0;"></td>
        <td style="background:rgba(203, 215, 238, 0.56); border-left:1px solid rgba(100, 116, 139, 0.45); border-top:1px solid rgba(100, 116, 139, 0.42); border-bottom:1px solid rgba(100, 116, 139, 0.42); padding:0;"></td>
      </tr>`;
    }

    empCounter++;
    const isMe = PULS.user && (rawBadge === PULS.user.badge || (rawName && rawName.toLowerCase() === PULS.user.name.toLowerCase()));
    const matchQ = !q || `${rawName} ${r.operation} ${isSeniorUser ? rawBadge : ''}`.toLowerCase().includes(q);
    if (!matchQ && rawName) return '';

    const hasGarbagePhone = Boolean(sheet.is_senior && SHIFT_META[rawPhone]);
    const cleanPhone = hasGarbagePhone ? '' : (r.phone || '');
    const daysObj = r.days || {};

    const showId = (isSeniorUser || isMe) ? (rawBadge || '—') : (rawBadge ? '••••••' : '—');
    const showPhone = (isSeniorUser || isMe) ? cleanPhone : (cleanPhone ? '••••••' : '');
    const cellBorder = 'border-bottom:1px solid rgba(148, 163, 184, 0.38); border-right:1px solid rgba(148, 163, 184, 0.28);';

    let fioCell = '';
    if (!rawName && canEditStaff) {
      fioCell = `<td style="text-align:center;cursor:pointer;background:rgba(209, 250, 229, 0.65);${cellBorder}" title="ЛКМ — добавить сотрудника, ПКМ — удалить место" onclick="openSchedEmpModal('${r.id}')" oncontextmenu="openSchedSlotCtx(event, '${r.id}'); return false;"><span style="color:#059669;font-weight:900;font-size:18px;">+</span></td>`;
    } else {
      const delBtn = (rawName && canEditStaff)
        ? `<button class="btn-danger" style="padding:1px 6px;font-size:11px;margin-left:6px;background:rgba(220,38,38,0.14);color:#b91c1c;border-color:rgba(220,38,38,0.45);" title="Освободить место" onclick="clearSchedRow('${r.id}', '${PULS.esc(rawName)}')">🗑️</button>`
        : '';
      fioCell = `<td style="font-weight:700;color:#0f172a;${cellBorder}">${PULS.esc(rawName || '—')}${delBtn}</td>`;
    }

    let cellsHtml = '';
    for (let d = 1; d <= daysTotal; d++) {
      const code = String(daysObj[d] || '').toUpperCase();
      const meta = SHIFT_META[code];
      const bg = meta ? meta.bg : 'rgba(255, 255, 255, 0.22)';
      const fg = meta ? meta.fg : '#475569';
      const bd = meta ? `box-shadow:inset 0 0 0 1px ${meta.bd};` : '';
      const isToday = schedHighlightToday && d === todayDay;
      const todayRing = isToday ? 'box-shadow:inset 0 0 0 2px #7c5cff;' : bd;
      const ctxAttr = (canEditShifts && rawName)
        ? `oncontextmenu="openSchedCtx(event, '${r.id}', ${d}); return false;" style="background:${bg};color:${fg};text-align:center;font-weight:800;cursor:context-menu;${cellBorder}${todayRing}"`
        : `style="background:${bg};color:${fg};text-align:center;font-weight:800;${cellBorder}${todayRing}"`;
      cellsHtml += `<td ${ctxAttr}>${PULS.esc(code)}</td>`;
    }

    const extraColsHtml = sheet.is_senior
      ? ''
      : `<td style="color:#0f5c56;font-weight:700;${cellBorder}">${PULS.esc(r.operation || '')}</td>
         <td style="color:#1e293b;font-weight:600;${cellBorder}">${PULS.esc(showPhone)}</td>`;

    return `<tr data-isme="${isMe ? '1' : '0'}" style="background:rgba(255, 255, 255, 0.34);${isMe ? 'outline:2px solid #16a34a;' : ''}">
      <td class="num" style="color:#334155;font-weight:700;${cellBorder}">${empCounter}</td>
      <td style="font-family:Consolas,monospace;color:#1e293b;font-weight:600;${cellBorder}">${PULS.esc(showId)}</td>
      ${fioCell}
      ${extraColsHtml}
      ${cellsHtml}
      <td style="${endColTdStyle}"></td>
    </tr>`;
  }).join('');

  const addSlotBtn = canEditStaff
    ? `<div style="margin-top:10px;">
         <button class="btn-add" onclick="addEmptySchedSlot()">➕ Согласовать место (добавить строку)</button>
       </div>`
    : '';

  const prevScrollBox = wrap.querySelector('.tbl-wrap');
  const prevScrollLeft = prevScrollBox ? prevScrollBox.scrollLeft : 0;
  const extraHeadersHtml = sheet.is_senior
    ? ''
    : `<th style="${thStyle}">Операция</th><th style="${thStyle}">Телефон</th>`;

  wrap.innerHTML = `
    <div class="tbl-wrap" style="background:rgba(241, 245, 252, 0.42); backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); border:1px solid rgba(255, 255, 255, 0.28); box-shadow:0 10px 28px rgba(0, 0, 0, 0.35);">
      <table class="tbl" style="color:#0f172a;">
        <thead>
          <tr>
            <th style="${thStyle}">№</th>
            <th style="${thStyle}">ID</th>
            <th style="${thStyle}">ФИО</th>
            ${extraHeadersHtml}
            ${dayHeaders}
          </tr>
        </thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    </div>
    ${addSlotBtn}
  `;
  const newScrollBox = wrap.querySelector('.tbl-wrap');
  if (newScrollBox && prevScrollLeft) newScrollBox.scrollLeft = prevScrollLeft;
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
let schedSlotCtxRowId = null;

function openSchedSlotCtx(e, rowId) {
  e.preventDefault();
  e.stopPropagation();
  schedSlotCtxRowId = rowId;
  const sm = document.getElementById('sched-ctx-menu');
  if (sm) sm.classList.remove('show');
  const m = document.getElementById('sched-slot-ctx-menu');
  if (!m) return;
  m.style.left = Math.min(window.innerWidth - 220, e.clientX) + 'px';
  m.style.top  = Math.min(window.innerHeight - 120, e.clientY) + 'px';
  m.classList.add('show');
}

async function deleteEmptySchedSlot() {
  if (!schedSlotCtxRowId || !activeSchedId) return;
  const rowId = schedSlotCtxRowId;
  schedSlotCtxRowId = null;
  await sb.from('schedule_rows').delete().eq('id', rowId);
  selectSchedSheet(activeSchedId, true);
}

document.addEventListener('click', () => {
  const m = document.getElementById('sched-ctx-menu');
  if (m) m.classList.remove('show');
  const m2 = document.getElementById('sched-slot-ctx-menu');
  if (m2) m2.classList.remove('show');
});

async function applyShiftChoice(letter) {
  if (!schedCtxTarget || !activeSchedId) return;
  const sheet = schedSheetsCache.find(s => s.id === activeSchedId);
  const rows = schedRowsCache[activeSchedId] || [];
  const row = rows.find(r => r.id === schedCtxTarget.rowId);
  if (!row) return;

  const rawPhone = String(row.phone || '').trim().toUpperCase();
  const hasGarbagePhone = Boolean(sheet && sheet.is_senior && SHIFT_META[rawPhone]);
  if (hasGarbagePhone) row.phone = '';

  const nextDays = Object.assign({}, row.days || {});
  if (letter) nextDays[schedCtxTarget.dayNum] = letter;
  else delete nextDays[schedCtxTarget.dayNum];

  schedDirtyCells[`${row.id}:${schedCtxTarget.dayNum}`] = { val: letter || '', ts: Date.now() };
  row.days = nextDays;
  paintActiveSchedule();
  const patch = hasGarbagePhone ? { days: nextDays, phone: '' } : { days: nextDays };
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

function addEmptySchedSlot() {
  if (!activeSchedId) return;
  const rows = schedRowsCache[activeSchedId] || [];
  const sel = document.getElementById('approve-shift-select');
  if (!sel) return;

  const dividers = [];
  rows.forEach((r, idx) => {
    const nm = String(r.emp_name || '').trim();
    const bg = String(r.emp_badge || '').trim();
    if (bg === 'DIVIDER' || (!bg && /^смена\b/i.test(nm))) {
      dividers.push({ idx, label: nm || `Смена №${dividers.length + 1}` });
    }
  });

  if (dividers.length) {
    sel.innerHTML = dividers.map(d => `<option value="${d.idx}">${PULS.esc(d.label)}</option>`).join('');
  } else {
    sel.innerHTML = '<option value="-1">В конец графика</option>';
  }
  document.getElementById('sched-approve-modal').classList.add('show');
}

function closeApproveSlotModal() {
  const m = document.getElementById('sched-approve-modal');
  if (m) m.classList.remove('show');
}

async function confirmApproveSchedSlot() {
  if (!activeSchedId) return;
  const btn = document.getElementById('approve-confirm-btn');
  if (btn) btn.disabled = true;

  const rows = (schedRowsCache[activeSchedId] || []).slice();
  const sel = document.getElementById('approve-shift-select');
  const startDivIdx = sel ? parseInt(sel.value, 10) : -1;

  // Определяем точку вставки: сразу перед следующим разделителем смены или перед CLOSING
  let insertAt = rows.length;
  if (startDivIdx >= 0) {
    for (let i = startDivIdx + 1; i < rows.length; i++) {
      const nm = String(rows[i].emp_name || '').trim();
      const bg = String(rows[i].emp_badge || '').trim();
      if (bg === 'DIVIDER' || bg === 'CLOSING' || (!bg && /^смена\b/i.test(nm))) {
        insertAt = i;
        break;
      }
    }
  } else {
    const closingIdx = rows.findIndex(r => String(r.emp_badge || '').trim() === 'CLOSING');
    if (closingIdx !== -1) insertAt = closingIdx;
  }

  const targetSheetId = activeSchedId;
  const shiftPayload = [];
  for (let i = insertAt; i < rows.length; i++) {
    rows[i].row_order = i + 2;
    shiftPayload.push({
      id: rows[i].id,
      sheet_id: targetSheetId,
      row_order: i + 2
    });
  }

  const tempRow = {
    id: 'tmp_' + Date.now(),
    sheet_id: targetSheetId,
    row_order: insertAt + 1,
    emp_badge: '',
    emp_name: '',
    operation: '',
    phone: '',
    days: {}
  };
  rows.splice(insertAt, 0, tempRow);
  schedRowsCache[targetSheetId] = rows;

  if (btn) btn.disabled = false;
  closeApproveSlotModal();
  paintActiveSchedule();

  const tasks = [
    sb.from('schedule_rows').insert({
      sheet_id: targetSheetId,
      row_order: insertAt + 1,
      emp_badge: '',
      emp_name: ''
    }).select().single()
  ];
  if (shiftPayload.length) {
    tasks.push(sb.from('schedule_rows').upsert(shiftPayload, { onConflict: 'id' }));
  }

  const [insRes] = await Promise.all(tasks);
  if (insRes && insRes.data) {
    const idxTmp = (schedRowsCache[targetSheetId] || []).findIndex(r => r.id === tempRow.id);
    if (idxTmp !== -1) schedRowsCache[targetSheetId][idxTmp] = insRes.data;
    paintActiveSchedule();
  }
}

function getNextMonthLabel() {
  const names = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  const nextIdx = (new Date().getMonth() + 1) % 12;
  return names[nextIdx];
}

function predictNextMonthDays(prevDaysObj, prevDaysCount, newDaysCount) {
  const totalPrev = prevDaysCount || 31;
  const seq = [];
  for (let d = 1; d <= totalPrev; d++) {
    seq.push(String((prevDaysObj && prevDaysObj[d]) || '').trim().toUpperCase());
  }

  const workCodes = ['Д', 'Н', 'В'];
  if (!seq.some(c => workCodes.includes(c))) return {};

  // Подбираем наиболее точную длину повторяющегося цикла сотрудника (4 дня для 2/2, либо 2, 3, 6, 7)
  let bestLen = 4;
  let bestScore = -1;
  [4, 3, 2, 6, 7].forEach(L => {
    let matches = 0;
    let checks = 0;
    for (let i = Math.max(L, totalPrev - L * 3); i < totalPrev; i++) {
      if (workCodes.includes(seq[i]) && workCodes.includes(seq[i - L])) {
        checks++;
        if (seq[i] === seq[i - L]) matches++;
      }
    }
    const score = checks > 0 ? (matches / checks) + (L === 4 ? 0.05 : 0) : (L === 4 ? 0.01 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestLen = L;
    }
  });

  // Собираем шаблон цикла из последних дней месяца (если в конце был Б/П — берём из предыдущего цикла)
  const template = [];
  for (let k = 0; k < bestLen; k++) {
    const pos = totalPrev - bestLen + k;
    let val = pos >= 0 ? seq[pos] : '';
    if (!workCodes.includes(val)) {
      for (let back = pos - bestLen; back >= 0; back -= bestLen) {
        if (workCodes.includes(seq[back])) { val = seq[back]; break; }
      }
    }
    template.push(workCodes.includes(val) ? val : 'В');
  }

  const nextDays = {};
  for (let d = 1; d <= newDaysCount; d++) {
    nextDays[d] = template[(d - 1) % bestLen];
  }
  return nextDays;
}

function onNsSourceChange(srcId) {
  const slotsWrap = document.getElementById('ns-slots-wrap');
  const trendWrap = document.getElementById('ns-trend-wrap');
  const titleInp = document.getElementById('ns-title');
  const seniorChk = document.getElementById('ns-senior');

  if (!srcId) {
    if (slotsWrap) slotsWrap.style.display = '';
    if (trendWrap) trendWrap.style.display = 'none';
    return;
  }

  if (slotsWrap) slotsWrap.style.display = 'none';
  if (trendWrap) trendWrap.style.display = 'flex';

  const srcSheet = schedSheetsCache.find(s => s.id === srcId);
  if (srcSheet) {
    if (titleInp) titleInp.value = srcSheet.title;
    if (seniorChk) seniorChk.checked = Boolean(srcSheet.is_senior);
  }
}

function openNewSchedSheetModal() {
  const srcSel = document.getElementById('ns-source-sheet');
  const monthInp = document.getElementById('ns-month');
  if (monthInp) monthInp.value = getNextMonthLabel();

  if (srcSel) {
    const opts = schedSheetsCache.map(s =>
      `<option value="${PULS.esc(s.id)}" ${s.id === activeSchedId ? 'selected' : ''}>На основе: ${PULS.esc(s.title)} (${PULS.esc(getSheetMonthNorm(s))})</option>`
    );
    opts.push('<option value="">➕ Пустой лист (с нуля)</option>');
    srcSel.innerHTML = opts.join('');
    onNsSourceChange(srcSel.value);
  }
  document.getElementById('sched-sheet-modal').classList.add('show');
}

function closeNewSchedSheetModal() {
  document.getElementById('sched-sheet-modal').classList.remove('show');
}

async function submitNewSchedSheet() {
  const srcId = document.getElementById('ns-source-sheet') ? document.getElementById('ns-source-sheet').value : '';
  const title = document.getElementById('ns-title').value.trim();
  const monthLabel = document.getElementById('ns-month').value.trim() || getNextMonthLabel();
  const daysCount = Math.min(31, Math.max(28, parseInt(document.getElementById('ns-days').value, 10) || 31));
  const slotsCount = Math.min(80, Math.max(1, parseInt(document.getElementById('ns-slots').value, 10) || 15));
  const autoTrend = Boolean(document.getElementById('ns-auto-trend') && document.getElementById('ns-auto-trend').checked);
  const isSenior = Boolean(document.getElementById('ns-senior') && document.getElementById('ns-senior').checked);
  if (!title) { alert('Введите название отдела'); return; }

  const btn = document.getElementById('ns-create-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Создание…'; }

  const id = 'sched_' + Date.now();
  await sb.from('schedule_sheets').insert({
    id,
    title,
    month_label: monthLabel,
    is_senior: isSenior,
    days_count: daysCount,
    sort_order: schedSheetsCache.length + 1
  });

  const batch = [];
  if (srcId) {
    const srcSheet = schedSheetsCache.find(s => s.id === srcId);
    const { data: srcRows } = await sb.from('schedule_rows').select('*').eq('sheet_id', srcId).order('row_order');
    (srcRows || []).forEach((r, idx) => {
      const badge = String(r.emp_badge || '').trim();
      const isSpecial = badge === 'DIVIDER' || badge === 'CLOSING';
      const nextDays = (!isSpecial && autoTrend && r.emp_name)
        ? predictNextMonthDays(r.days || {}, (srcSheet && srcSheet.days_count) || 31, daysCount)
        : {};
      batch.push({
        sheet_id: id,
        row_order: idx + 1,
        emp_badge: r.emp_badge || '',
        emp_name: r.emp_name || '',
        operation: r.operation || '',
        phone: r.phone || '',
        days: nextDays
      });
    });
  } else {
    for (let i = 1; i <= slotsCount; i++) {
      batch.push({ sheet_id: id, row_order: i });
    }
  }

  if (batch.length) {
    await sb.from('schedule_rows').insert(batch);
  }

  if (btn) { btn.disabled = false; btn.textContent = '✓ Создать график'; }
  closeNewSchedSheetModal();
  activeSchedMonth = monthLabel;
  activeSchedId = id;
  loadSchedulesAll(true);
}

async function deleteCurrentSchedSheet() {
  if (!activeSchedId) return;
  const sheet = schedSheetsCache.find(s => s.id === activeSchedId);
  if (!sheet) return;
  if (!confirm(`Удалить лист «${sheet.title} (${getSheetMonthNorm(sheet)})» целиком?`)) return;

  await sb.from('schedule_rows').delete().eq('sheet_id', activeSchedId);
  await sb.from('schedule_sheets').delete().eq('id', activeSchedId);
  delete schedRowsCache[activeSchedId];
  activeSchedId = null;
  loadSchedulesAll(true);
}

window.ensureSupabaseReady().then(() => {
  sb.channel('sched-watch')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'schedule_rows' }, () => {
      const viewEl = document.getElementById('view-sched');
      if (activeSchedId && PULS.user && viewEl && viewEl.style.display !== 'none') {
        selectSchedSheet(activeSchedId, true, true);
      }
    })
    .subscribe();
});
