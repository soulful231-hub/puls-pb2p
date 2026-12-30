let activeRepTab = 'occupancy';
let occCache = [];
let repTruckMode = 'last_1h';
let occViewMode = 'bi';

function renderReportsModule() {
  const root = document.getElementById('view-reports');
  if (!root) return;

  const tabs = [
    { id: 'occupancy', perm: 'rep_occupancy', label: '🏗️ Заполненность ПБ2П' },
    { id: 'analytics', perm: 'rep_analytics', label: '📈 Графики и выработка' },
    { id: 'shift',     perm: 'rep_shift',     label: '📋 Отчёт по смене' },
    { id: 'trucks',    perm: 'rep_trucks',    label: '🚛 Отчёт по ТС' }
  ].filter(t => PULS.hasPerm(t.perm));

  if (!tabs.length) {
    root.innerHTML = '<div class="empty">У вашей роли нет доступа ни к одному отчёту.</div>';
    return;
  }
  if (!tabs.some(t => t.id === activeRepTab)) activeRepTab = tabs[0].id;

  const now = new Date();
  root.innerHTML = `
    <div class="floor-tabs" id="rep-tabs-bar">
      ${tabs.map(t => `<button class="floor-tab ${t.id === activeRepTab ? 'active' : ''}" data-rtab="${t.id}" onclick="switchRepTab('${t.id}')">${t.label}</button>`).join('')}
    </div>

    <!-- 1. Заполненность ПБ2П -->
    <div id="rtab-occupancy" style="display:none">
      <div id="occ-summary-box"></div>

      <div class="panel" id="occ-input-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <div>
            <b>📋 Вставка данных из WB Reports или ручной ввод (1–6 этажи)</b>
            <div style="font-size:12px;color:#8b93a7;margin-top:2px;">Скопируйте таблицу этажей из WB Reports и вставьте ниже — цифры заполнятся автоматически</div>
          </div>
          <button class="btn-add" id="occ-save-btn" onclick="saveOccupancyReport()">✓ Сохранить и рассчитать</button>
        </div>

        <textarea id="occ-paste-area" oninput="parseWbReportsPaste(this.value)"
                  placeholder="Вставьте сюда скопированный текст из WB Reports (1 этаж ... 6 этаж)…"
                  style="width:100%;height:78px;background:#12151c;color:#fff;border:1px solid #2c3242;border-radius:10px;padding:10px 12px;font-family:Consolas,monospace;font-size:12px;margin-bottom:12px;"></textarea>

        <div id="occ-inputs-grid" class="trucks-grid" style="margin-bottom:0;"></div>
      </div>
    </div>

    <!-- 2. Графики и выработка -->
    <div id="rtab-analytics" style="display:none">
      <div class="panel">
        <div style="font-weight:700;margin-bottom:12px;">📈 Выработка сотрудников по графикам и ТС</div>
        <div id="analytics-body"><div class="empty">Загрузка аналитики…</div></div>
      </div>
    </div>

    <!-- 3. Отчёт по смене -->
    <div id="rtab-shift" style="display:none">
      <div class="panel" style="max-width:540px;">
        <div style="font-weight:700;margin-bottom:10px;">📋 Сводка выхода смены</div>
        <div class="bar">
          <input type="number" id="rep-shift-day" class="search-input" style="max-width:90px;" min="1" max="31" value="${now.getDate()}" onchange="buildShiftSummaryReport()">
          <select id="rep-shift-code" class="search-input" style="max-width:150px;" onchange="buildShiftSummaryReport()">
            <option value="Д">День (Д)</option>
            <option value="Н">Ночь (Н)</option>
          </select>
        </div>
        <textarea id="rep-shift-out" style="width:100%;height:280px;background:#12151c;color:#fff;border:1px solid #2c3242;border-radius:10px;padding:12px;font-family:Consolas,monospace;"></textarea>
        <button class="btn-add" style="width:100%;margin-top:10px;" onclick="copyTextEl('rep-shift-out', this)">📋 Скопировать отчёт</button>
      </div>
    </div>

    <!-- 4. Отчёт по ТС -->
    <div id="rtab-trucks" style="display:none">
      <div class="panel" style="max-width:540px;">
        <div style="font-weight:700;margin-bottom:10px;">🚛 Отчёт по приёмке ТС</div>
        <div class="floor-tabs" id="rep-tc-chips">
          <button class="btn-refresh active-tool" onclick="setRepTruckMode('last_1h', this)">За 1 час</button>
          <button class="btn-refresh" onclick="setRepTruckMode('last_4h', this)">За 4 часа</button>
          <button class="btn-refresh" onclick="setRepTruckMode('from_08', this)">С 08:00</button>
          <button class="btn-refresh" onclick="setRepTruckMode('from_00', this)">С 00:00</button>
        </div>
        <textarea id="rep-tc-out" style="width:100%;height:220px;background:#12151c;color:#fff;border:1px solid #2c3242;border-radius:10px;padding:12px;font-family:Consolas,monospace;"></textarea>
        <button class="btn-add" style="width:100%;margin-top:10px;" onclick="copyTextEl('rep-tc-out', this)">📋 Скопировать отчёт</button>
      </div>
    </div>
  `;

  switchRepTab(activeRepTab);
}

function switchRepTab(tab) {
  activeRepTab = tab;
  document.querySelectorAll('#rep-tabs-bar .floor-tab').forEach(b => b.classList.toggle('active', b.dataset.rtab === tab));
  ['occupancy', 'analytics', 'shift', 'trucks'].forEach(id => {
    const el = document.getElementById('rtab-' + id);
    if (el) el.style.display = id === tab ? '' : 'none';
  });

  if (tab === 'occupancy') loadOccupancyReport();
  if (tab === 'analytics') buildAnalyticsReport();
  if (tab === 'shift') buildShiftSummaryReport();
  if (tab === 'trucks') buildTrucksSummaryReport();
}

function copyTextEl(elId, btn) {
  const txt = document.getElementById(elId).value;
  navigator.clipboard.writeText(txt).then(() => {
    const old = btn.textContent;
    btn.textContent = '✓ Скопировано!';
    setTimeout(() => btn.textContent = old, 1400);
  });
}

function toggleOccScreenshotMode() {
  document.body.classList.toggle('screenshot-mode');
  paintOccupancySummary();
}

function setOccViewMode(mode) {
  occViewMode = mode;
  paintOccupancySummary();
}

function getOccColorByPct(pctNum) {
  if (pctNum >= 96) return '#ff4d4f';
  if (pctNum >= 90) return '#ff8c42';
  return '#2ecc71';
}

function parseWbReportsPaste(rawText) {
  const txt = String(rawText || '');
  if (!txt.trim()) return;
  let updatedAny = false;

  occCache.forEach(f => {
    const flNum = Number(f.floor_num);
    const rx = new RegExp('(?:^|\\n|\\r)\\s*' + flNum + '\\s*(?:этаж|эт\\.?)[^\\d\\n\\r]*([\\d\\s\\u00A0]+)', 'i');
    const m = rx.exec(txt);
    if (m && m[1]) {
      const parsedVal = parseInt(m[1].replace(/[\s\u00A0]+/g, ''), 10);
      if (!isNaN(parsedVal) && parsedVal >= 0) {
        f.filled = parsedVal;
        const inp = document.getElementById('occ-inp-' + flNum);
        if (inp) inp.value = parsedVal;
        updatedAny = true;
      }
    }
  });

  if (updatedAny) paintOccupancySummary();
}

async function loadOccupancyReport() {
  const grid = document.getElementById('occ-inputs-grid');
  if (!grid) return;

  const { data, error } = await sb.from('occupancy_pb2p').select('*').order('floor_num');
  if (error) {
    grid.innerHTML = `<div class="banner warn">Ошибка загрузки: ${PULS.esc(error.message)}</div>`;
    return;
  }
  occCache = data || [];

  grid.innerHTML = occCache.map(f => `
    <div class="kpi-card" style="padding:12px 14px;">
      <div class="kpi-label">${PULS.esc(f.label)} · макс. ${PULS.fmtInt(f.capacity)}</div>
      <input type="number" inputmode="numeric" id="occ-inp-${f.floor_num}" value="${f.filled}"
             oninput="onOccInputLive(${f.floor_num}, this.value)"
             class="search-input" style="width:100%;font-weight:800;font-size:18px;text-align:center;">
    </div>
  `).join('');
  paintOccupancySummary();
}

function onOccInputLive(floorNum, rawVal) {
  const f = occCache.find(x => Number(x.floor_num) === Number(floorNum));
  if (!f) return;
  f.filled = Math.max(0, parseInt(rawVal, 10) || 0);
  paintOccupancySummary();
}

async function saveOccupancyReport() {
  const btn = document.getElementById('occ-save-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Сохранение…'; }

  const nowIso = new Date().toISOString();
  const who = PULS.signature();
  const payload = occCache.map(f => {
    const inp = document.getElementById('occ-inp-' + f.floor_num);
    const val = inp ? Math.max(0, parseInt(inp.value, 10) || 0) : (Number(f.filled) || 0);
    f.filled = val;
    return {
      floor_num: f.floor_num,
      label: f.label,
      capacity: f.capacity,
      filled: val,
      updated_at: nowIso,
      updated_by: who
    };
  });

  const { error } = await sb.from('occupancy_pb2p').upsert(payload, { onConflict: 'floor_num' });
  if (btn) {
    btn.disabled = false;
    btn.textContent = error ? '⚠️ Ошибка' : '✓ Сохранено!';
    setTimeout(() => { btn.textContent = '✓ Сохранить и рассчитать'; }, 1600);
  }
  if (error) {
    alert('Ошибка сохранения заполненности: ' + error.message);
    return;
  }
  paintOccupancySummary();
}

function paintOccupancySummary() {
  const box = document.getElementById('occ-summary-box');
  if (!box || !occCache.length) return;

  let totCap = 0, totFil = 0;
  occCache.forEach(f => { totCap += Number(f.capacity) || 0; totFil += Number(f.filled) || 0; });
  const totFree = Math.max(0, totCap - totFil);
  const totPctNum = totCap ? (totFil / totCap) * 100 : 0;
  const totPct = totPctNum.toFixed(1);
  const mainColor = getOccColorByPct(totPctNum);

  const lastUpd = occCache[0] && occCache[0].updated_at ? PULS.fmtDateTime(occCache[0].updated_at) : PULS.fmtDateTime();
  const isShot = document.body.classList.contains('screenshot-mode');

  const barsHtml = occCache.map(f => {
    const cap = Number(f.capacity) || 0;
    const fil = Number(f.filled) || 0;
    const free = Math.max(0, cap - fil);
    const pNum = cap ? Math.min(100, (fil / cap) * 100) : 0;
    const col = getOccColorByPct(pNum);
    return `
      <div class="occ-bar-row">
        <div class="occ-bar-head">
          <span><b style="color:#fff;">${PULS.esc(f.label)}</b> <span style="color:#8b93a7;">(${PULS.fmtInt(fil)} / ${PULS.fmtInt(cap)})</span></span>
          <span><b style="color:${col};">${pNum.toFixed(1)}%</b> <span style="color:#8b93a7;">· своб. ${PULS.fmtInt(free)}</span></span>
        </div>
        <div class="occ-bar-track">
          <div class="occ-bar-fill" style="width:${pNum.toFixed(1)}%; background:${col};"></div>
        </div>
      </div>
    `;
  }).join('');

  const tableRowsHtml = occCache.map(f => {
    const cap = Number(f.capacity) || 0;
    const fil = Number(f.filled) || 0;
    const free = Math.max(0, cap - fil);
    const pNum = cap ? (fil / cap) * 100 : 0;
    const col = getOccColorByPct(pNum);
    return `
      <tr>
        <td><b>${PULS.esc(f.label)}</b></td>
        <td class="num">${PULS.fmtInt(cap)}</td>
        <td class="num" style="font-weight:700;color:#fff;">${PULS.fmtInt(fil)}</td>
        <td class="num" style="color:#2ecc71;font-weight:700;">${PULS.fmtInt(free)}</td>
        <td class="num" style="color:${col};font-weight:800;">${pNum.toFixed(1)}%</td>
      </tr>
    `;
  }).join('');

  const deg = Math.min(360, Math.round((totPctNum / 100) * 360));
  const freePct = totCap ? ((totFree / totCap) * 100).toFixed(1) : '0.0';

  // Классическая сводка «Заполненность Полиметалл / ПБ2П» (светлый Excel-стиль в режиме скриншота, тёмный в обычном)
  const isLightShot = isShot && occViewMode === 'classic';
  const xlBd = isLightShot ? '1px solid #4b5563' : '1px solid #35415c';
  const xlHeadBg = isLightShot ? '#a6c1d1' : '#263547';
  const xlHeadFg = isLightShot ? '#000000' : '#ffffff';
  const xlRowBg = isLightShot ? '#cfe0e8' : '#1c2536';
  const xlRowFg = isLightShot ? '#000000' : '#d6e2ff';

  const classicTopCols = occCache.map(f => {
    const cap = Number(f.capacity) || 0;
    const fil = Number(f.filled) || 0;
    const free = Math.max(0, cap - fil);
    return `
      <td style="padding:0;vertical-align:top;border:${xlBd};min-width:140px;">
        <div style="background:${xlHeadBg};color:${xlHeadFg};font-weight:700;padding:4px 8px;border-bottom:${xlBd};font-size:13px;">${PULS.esc(f.label)}</div>
        <div style="background:${xlRowBg};color:${xlRowFg};padding:3px 8px;border-bottom:${xlBd};font-size:13px;">Вместимость - ${cap}</div>
        <div style="background:${xlRowBg};color:${xlRowFg};padding:3px 8px;border-bottom:${xlBd};font-size:13px;">Заполнено - ${fil}</div>
        <div style="background:${xlRowBg};color:${isLightShot ? '#000000' : '#9cd6ae'};padding:3px 8px;font-size:13px;">Остаток - ${free}</div>
      </td>`;
  }).join('');

  const classicRowsHtml = occCache.map((f, i) => {
    const cap = Number(f.capacity) || 0;
    const fil = Number(f.filled) || 0;
    const free = Math.max(0, cap - fil);
    const pNum = cap ? (fil / cap) * 100 : 0;
    const barCol = isLightShot ? (pNum >= 90 ? '#e5b84b' : '#d45d5d') : (pNum >= 96 ? '#d9534f' : '#e6b84c');
    const trBg = isLightShot ? (i % 2 === 1 ? '#e8eef8' : '#ffffff') : 'transparent';
    const tdSt = isLightShot ? `border:${xlBd};padding:3px 8px;color:#000;` : '';
    return `
      <tr style="background:${trBg};">
        <td class="num" style="font-weight:700;${tdSt || 'color:#fff;'}">${Number(f.floor_num)}</td>
        <td class="num" style="font-weight:700;${tdSt}">${PULS.fmtInt(cap)}</td>
        <td class="num" style="${tdSt || 'color:#fff;font-weight:700;'}">${PULS.fmtInt(fil)}</td>
        <td class="num" style="font-weight:700;${tdSt || 'color:#9cd6ae;'}">${PULS.fmtInt(free)}</td>
        <td class="num" style="font-weight:700;${tdSt || 'color:' + barCol + ';'}">${pNum.toFixed(1).replace('.', ',')}%</td>
        <td style="min-width:110px;${isLightShot ? 'border:' + xlBd + ';padding:3px 6px;' : ''}">
          <div style="background:${isLightShot ? '#f3f4f6' : '#121620'};border:1px solid ${isLightShot ? '#9ca3af' : '#35415c'};height:14px;overflow:hidden;">
            <div style="width:${Math.min(100, pNum).toFixed(1)}%;height:100%;background:${barCol};"></div>
          </div>
        </td>
      </tr>`;
  }).join('');

  const totBarCol = isLightShot ? '#e5b84b' : (totPctNum >= 96 ? '#d9534f' : '#e6b84c');
  const xlTd = isLightShot ? `border:${xlBd};padding:3px 8px;color:#000;` : '';

  const classicHtml = `
    <div style="margin-bottom:8px;overflow-x:auto;">
      <div style="font-size:14px;font-weight:700;color:${isLightShot ? '#000' : '#fff'};margin-bottom:4px;">Заполненность Полиметалл</div>
      <table style="width:100%;border-collapse:collapse;">
        <tr>${classicTopCols}</tr>
      </table>
    </div>

    <div style="display:grid;grid-template-columns:minmax(0, 1.55fr) minmax(240px, 0.85fr);gap:24px;align-items:start;">
      <div style="overflow-x:auto;">
        <div style="font-size:13px;font-weight:700;color:${isLightShot ? '#000' : '#c9d6ff'};margin-bottom:4px;">Сводная по этажам</div>
        <table class="tbl" style="font-size:13px;border-collapse:collapse;${isLightShot ? 'background:#fff;color:#000;' : ''}">
          <thead>
            <tr>
              <th style="${isLightShot ? 'background:#c5d9f1;color:#000;border:' + xlBd + ';padding:4px 8px;text-transform:none;' : 'background:#263547;'}">Этаж</th>
              <th class="num" style="${isLightShot ? 'background:#c5d9f1;color:#000;border:' + xlBd + ';padding:4px 8px;text-transform:none;' : 'background:#263547;'}">Вместимость</th>
              <th class="num" style="${isLightShot ? 'background:#c5d9f1;color:#000;border:' + xlBd + ';padding:4px 8px;text-transform:none;' : 'background:#263547;'}">Заполнено</th>
              <th class="num" style="${isLightShot ? 'background:#c5d9f1;color:#000;border:' + xlBd + ';padding:4px 8px;text-transform:none;' : 'background:#263547;'}">Остаток мест</th>
              <th class="num" style="${isLightShot ? 'background:#c5d9f1;color:#000;border:' + xlBd + ';padding:4px 8px;text-transform:none;' : 'background:#263547;'}">Готовность</th>
              <th style="${isLightShot ? 'background:#c5d9f1;color:#000;border:' + xlBd + ';padding:4px 8px;text-transform:none;' : 'background:#263547;'}">Прогресс</th>
            </tr>
          </thead>
          <tbody>
            ${classicRowsHtml}
            <tr style="background:${isLightShot ? '#d9e1f2' : '#222c40'};font-weight:800;">
              <td style="${xlTd}">Итого</td>
              <td class="num" style="${xlTd}">${Number(totCap)}</td>
              <td class="num" style="${xlTd || 'color:#fff;'}">${Number(totFil)}</td>
              <td class="num" style="${xlTd || 'color:#9cd6ae;'}">${Number(totFree)}</td>
              <td class="num" style="${xlTd || 'color:' + totBarCol + ';'}">${totPct.replace('.', ',')}%</td>
              <td style="${isLightShot ? 'border:' + xlBd + ';padding:3px 6px;' : ''}">
                <div style="background:${isLightShot ? '#f3f4f6' : '#121620'};border:1px solid ${isLightShot ? '#9ca3af' : '#35415c'};height:14px;overflow:hidden;">
                  <div style="width:${Math.min(100, totPctNum).toFixed(1)}%;height:100%;background:${totBarCol};"></div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div style="overflow-x:auto;">
        <div style="font-size:13px;font-weight:700;color:transparent;margin-bottom:4px;user-select:none;">.</div>
        <table class="tbl" style="font-size:13px;border-collapse:collapse;${isLightShot ? 'background:#fff;color:#000;' : ''}">
          <thead>
            <tr>
              <th colspan="2" style="${isLightShot ? 'background:#0c2d3c;color:#fff;border:' + xlBd + ';padding:4px 8px;text-transform:none;' : 'background:#1c3b4d;color:#fff;'}">Итого по ПБ2П</th>
            </tr>
          </thead>
          <tbody>
            <tr style="${isLightShot ? 'background:#eef5f8;' : ''}"><td style="${xlTd}">Вместимость</td><td class="num" style="font-weight:700;${xlTd || 'color:#fff;'}">${PULS.fmtInt(totCap)}</td></tr>
            <tr style="${isLightShot ? 'background:#ffffff;' : ''}"><td style="${xlTd}">Заполнено</td><td class="num" style="font-weight:700;${xlTd || 'color:#fff;'}">${PULS.fmtInt(totFil)}</td></tr>
            <tr style="${isLightShot ? 'background:#eef5f8;' : ''}"><td style="${xlTd}">Остаток мест</td><td class="num" style="font-weight:700;${xlTd || 'color:#9cd6ae;'}">${PULS.fmtInt(totFree)}</td></tr>
            <tr style="${isLightShot ? 'background:#ffffff;' : ''}"><td style="${xlTd}">Заполненность</td><td class="num" style="font-weight:700;${xlTd || 'color:' + totBarCol + ';'}">${totPct.replace('.', ',')}%</td></tr>
            <tr style="${isLightShot ? 'background:#eef5f8;' : ''}"><td style="${xlTd}">Свободно</td><td class="num" style="font-weight:700;${xlTd || 'color:#9cd6ae;'}">${freePct.replace('.', ',')}%</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  const biHtml = `
    <div class="kpi-row" style="${isShot ? 'gap:8px;margin-bottom:10px;' : ''}">
      <div class="kpi-card" style="--c:#7c5cff;${isShot ? 'padding:8px 10px;' : ''}"><div class="kpi-label">Общая вместимость</div><div class="kpi-val" style="${isShot ? 'font-size:18px;' : ''}">${PULS.fmtInt(totCap)}</div><div class="kpi-sub">Паллетомест (1–6 эт.)</div></div>
      <div class="kpi-card" style="--c:#4ecdc4;${isShot ? 'padding:8px 10px;' : ''}"><div class="kpi-label">Заполнено мест</div><div class="kpi-val" style="${isShot ? 'font-size:18px;' : ''}">${PULS.fmtInt(totFil)}</div><div class="kpi-sub">Занято товаром</div></div>
      <div class="kpi-card" style="--c:#2ecc71;${isShot ? 'padding:8px 10px;' : ''}"><div class="kpi-label">Свободно мест</div><div class="kpi-val" style="color:#2ecc71;${isShot ? 'font-size:18px;' : ''}">${PULS.fmtInt(totFree)}</div><div class="kpi-sub">Доступно под размещение</div></div>
      <div class="kpi-card" style="--c:${mainColor};${isShot ? 'padding:8px 10px;' : ''}"><div class="kpi-label">Загрузка склада</div><div class="kpi-val" style="color:${mainColor};${isShot ? 'font-size:18px;' : ''}">${totPct}%</div><div class="kpi-sub">${totPctNum >= 96 ? 'Критическая загрузка' : totPctNum >= 90 ? 'Высокая загрузка' : 'Нормальная загрузка'}</div></div>
    </div>

    <div class="occ-bi-grid" style="${isShot ? 'gap:10px;margin-bottom:10px;' : ''}">
      <div class="panel" style="background:#151a28;margin-bottom:0;${isShot ? 'padding:10px 12px;' : ''}">
        <div style="font-size:13px;font-weight:700;color:#fff;margin-bottom:${isShot ? '8px' : '12px'};">Загрузка по этажам (1–6 этажи)</div>
        ${barsHtml}
      </div>

      <div class="panel" style="background:#151a28;margin-bottom:0;display:flex;flex-direction:column;justify-content:center;${isShot ? 'padding:10px 12px;' : ''}">
        <div style="font-size:13px;font-weight:700;color:#fff;margin-bottom:8px;text-align:center;">Соотношение мест ПБ2П</div>
        <div class="occ-donut-wrap">
          <div class="occ-donut" style="${isShot ? 'width:105px;height:105px;' : ''}background:conic-gradient(${mainColor} 0deg ${deg}deg, #262f45 ${deg}deg 360deg);">
            <div class="occ-donut-hole" style="${isShot ? 'width:72px;height:72px;' : ''}">
              <div style="font-size:${isShot ? '18px' : '22px'};font-weight:800;color:${mainColor};">${totPct}%</div>
              <div style="font-size:10px;color:#8b93a7;">заполнено</div>
            </div>
          </div>
          <div style="font-size:12px;line-height:1.7;">
            <div><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${mainColor};margin-right:6px;"></span>Занято: <b>${PULS.fmtInt(totFil)}</b></div>
            <div><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#262f45;border:1px solid #49577a;margin-right:6px;"></span>Свободно: <b style="color:#2ecc71;">${PULS.fmtInt(totFree)}</b></div>
            <div><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#7c5cff;margin-right:6px;"></span>Всего: <b>${PULS.fmtInt(totCap)}</b></div>
          </div>
        </div>
      </div>
    </div>

    <div class="tbl-wrap">
      <table class="tbl" style="${isShot ? 'font-size:12px;' : ''}">
        <thead>
          <tr><th>Этаж</th><th class="num">Вместимость</th><th class="num">Заполнено</th><th class="num">Свободно</th><th class="num">Загрузка %</th></tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
          <tr style="background:#151a28;font-weight:800;">
            <td>ИТОГО ПБ2П</td>
            <td class="num">${PULS.fmtInt(totCap)}</td>
            <td class="num" style="color:#fff;">${PULS.fmtInt(totFil)}</td>
            <td class="num" style="color:#2ecc71;">${PULS.fmtInt(totFree)}</td>
            <td class="num" style="color:${mainColor};">${totPct}%</td>
          </tr>
        </tbody>
      </table>
    </div>
  `;

  box.innerHTML = `
    <div id="occ-exit-shot-bar" style="display:${isShot ? 'flex' : 'none'}; max-width:960px; margin:0 auto 10px; justify-content:space-between; align-items:center; padding:6px 12px; background:#1b2132; border:1px solid #2c354d; border-radius:10px;">
      <span style="font-size:12px;color:#8b93a7;">📸 Компактный режим скриншота</span>
      <div style="display:flex;gap:8px;align-items:center;">
        <button class="btn-refresh ${occViewMode === 'bi' ? 'active-tool' : ''}" style="padding:4px 10px;font-size:12px;" onclick="setOccViewMode('bi')">📊 BI-вид</button>
        <button class="btn-refresh ${occViewMode === 'classic' ? 'active-tool' : ''}" style="padding:4px 10px;font-size:12px;" onclick="setOccViewMode('classic')">📋 Классическая сводка</button>
        <button class="btn-refresh" style="padding:4px 10px;font-size:12px;" onclick="toggleOccScreenshotMode()">✕ Выйти</button>
      </div>
    </div>

    <div class="panel" id="occ-shot-panel" style="margin-bottom:14px;${isShot ? 'padding:12px 14px;' : ''}${isLightShot ? 'background:#ffffff;color:#000000;border-radius:4px;border:1px solid #9ca3af;' : ''}">
      <div style="display:${isLightShot ? 'none' : 'flex'};justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:${isShot ? '10px' : '14px'};">
        <div>
          <div style="font-size:${isShot ? '16px' : '19px'};font-weight:800;color:#fff;">📊 Заполненность Невинномысск ПБ2П</div>
          <div style="font-size:11px;color:#8b93a7;margin-top:2px;">Актуально на: ${PULS.esc(lastUpd)}</div>
        </div>
        <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-refresh ${occViewMode === 'bi' ? 'active-tool' : ''}" onclick="setOccViewMode('bi')">📊 BI-дашборд</button>
          <button class="btn-refresh ${occViewMode === 'classic' ? 'active-tool' : ''}" onclick="setOccViewMode('classic')">📋 Классическая сводка</button>
          <button class="btn-refresh" onclick="toggleOccScreenshotMode()">📸 Режим скриншота</button>
        </div>
      </div>

      ${occViewMode === 'classic' ? classicHtml : biHtml}
    </div>
  `;
}

/* ── 2. Графики и выработка ── */
async function buildAnalyticsReport() {
  const box = document.getElementById('analytics-body');
  if (!box) return;
  const [{ data: rows }, { data: tLogs }] = await Promise.all([
    sb.from('schedule_rows').select('*'),
    sb.from('trucks_log').select('*')
  ]);

  const map = {};
  (rows || []).forEach(r => {
    if (!r.emp_name) return;
    const key = r.emp_badge || r.emp_name;
    if (!map[key]) map[key] = { name: r.emp_name, badge: r.emp_badge, d: 0, n: 0, b: 0, p: 0, tc: 0, pal: 0 };
    Object.values(r.days || {}).forEach(code => {
      const c = String(code).toUpperCase();
      if (c === 'Д') map[key].d++;
      else if (c === 'Н') map[key].n++;
      else if (c === 'Б') map[key].b++;
      else if (c === 'П') map[key].p++;
    });
  });

  (tLogs || []).forEach(l => {
    const act = String(l.actor || '');
    Object.values(map).forEach(w => {
      if ((w.badge && act.includes(w.badge)) || (w.name && act.toLowerCase().includes(w.name.toLowerCase()))) {
        w.tc += Number(l.trucks_count) || 1;
        w.pal += Number(l.pallets_count) || 0;
      }
    });
  });

  const list = Object.values(map).sort((a, b) => (b.d + b.n) - (a.d + a.n));
  box.innerHTML = `
    <div class="tbl-wrap"><table class="tbl">
      <thead><tr><th>Сотрудник</th><th class="num">Смен</th><th class="num">Д / Н</th><th class="num">Б / П</th><th class="num">Принято ТС</th><th class="num">Паллет</th></tr></thead>
      <tbody>
        ${list.map(w => `<tr>
          <td><b>${PULS.esc(w.name)}</b></td>
          <td class="num"><b>${w.d + w.n}</b></td>
          <td class="num">${w.d} / ${w.n}</td>
          <td class="num">${w.b} / ${w.p}</td>
          <td class="num" style="color:${w.tc > 0 ? '#4ecdc4' : '#8b93a7'};font-weight:${w.tc > 0 ? '700' : '400'};">${w.tc > 0 ? w.tc + ' ТС' : '—'}</td>
          <td class="num" style="color:${w.pal > 0 ? '#fff' : '#8b93a7'};">${w.pal > 0 ? PULS.fmtInt(w.pal) : '—'}</td>
        </tr>`).join('')}
      </tbody>
    </table></div>
  `;
}

/* ── 3. Отчёт по смене: Старшие → Выгрузка → Парковка → Часовые ── */
function getShiftSheetOrderRank(sh) {
  const t = String(sh.title || '').toLowerCase();
  if (sh.is_senior || t.includes('старш')) return 1;
  if (t.includes('выгруз')) return 2;
  if (t.includes('парков')) return 3;
  if (t.includes('часов')) return 4;
  return 5;
}

async function buildShiftSummaryReport() {
  const day = parseInt(document.getElementById('rep-shift-day').value, 10) || new Date().getDate();
  const code = document.getElementById('rep-shift-code').value;
  const out = document.getElementById('rep-shift-out');

  const [{ data: sheets }, { data: rows }] = await Promise.all([
    sb.from('schedule_sheets').select('*'),
    sb.from('schedule_rows').select('*').order('row_order')
  ]);

  const sortedSheets = (sheets || []).slice().sort((a, b) => {
    const rA = getShiftSheetOrderRank(a);
    const rB = getShiftSheetOrderRank(b);
    if (rA !== rB) return rA - rB;
    return (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0);
  });

  const lines = [`ОТЧЁТ ПО СМЕНЕ (${day} число · ${code === 'Д' ? 'День' : 'Ночь'})`];
  let total = 0;

  sortedSheets.forEach(sh => {
    const emps = (rows || []).filter(r => r.sheet_id === sh.id && r.emp_name && String((r.days || {})[day] || '').toUpperCase() === code);
    if (emps.length) {
      total += emps.length;
      lines.push(`\n${sh.title}: ${emps.length} чел.`);
      emps.forEach((e, i) => lines.push(`  ${i + 1}. ${e.emp_name}${e.operation ? ' (' + e.operation + ')' : ''}`));
    }
  });
  lines.push(`\nИтого на смене: ${total} чел.`);
  out.value = lines.join('\n');
}

/* ── 4. Отчёт по ТС ── */
function setRepTruckMode(mode, btn) {
  repTruckMode = mode;
  document.querySelectorAll('#rep-tc-chips .btn-refresh').forEach(b => b.classList.toggle('active-tool', b === btn));
  buildTrucksSummaryReport();
}

async function buildTrucksSummaryReport() {
  const out = document.getElementById('rep-tc-out');
  const { data: logs } = await sb.from('trucks_log').select('*').order('created_at', { ascending: false }).limit(500);
  const now = new Date();
  let fromMs = now.getTime() - 3600 * 1000;
  let prefix = 'За последний час принято';

  if (repTruckMode === 'last_4h') { fromMs = now.getTime() - 4 * 3600 * 1000; prefix = 'За последние 4 часа принято'; }
  else if (repTruckMode === 'from_08') { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 8, 0); if (d > now) d.setDate(d.getDate() - 1); fromMs = d.getTime(); prefix = 'С 08:00 принято'; }
  else if (repTruckMode === 'from_00') { fromMs = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0).getTime(); prefix = 'С 00:00 принято'; }

  const filtered = (logs || []).filter(l => new Date(l.created_at).getTime() >= fromMs);
  if (!filtered.length) { out.value = `${prefix} 0 ТС\nКол-во паллет общее: 0`; return; }

  const byType = {};
  let totPal = 0;
  filtered.forEach(l => {
    byType[l.truck_type] = (byType[l.truck_type] || 0) + (Number(l.trucks_count) || 1);
    totPal += Number(l.pallets_count) || 0;
  });

  const lines = Object.keys(byType).map(t => `${prefix} ${byType[t]} ТС ${t}`);
  lines.push(`Кол-во паллет общее: ${totPal}`);
  out.value = lines.join('\n');
}

window.ensureSupabaseReady().then(() => {
  sb.channel('reports-watch')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'occupancy_pb2p' }, () => {
      if (PULS.user && activeRepTab === 'occupancy' && document.getElementById('view-reports').style.display !== 'none') {
        loadOccupancyReport();
      }
    })
    .subscribe();
});
