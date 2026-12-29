let activeRepTab = 'occupancy';
let occCache = [];
let repTruckMode = 'last_1h';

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

    <div id="rtab-occupancy" style="display:none">
      <div class="panel" id="occ-input-card">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <div>
            <b>🏗️ Ввод данных заполненности ПБ2П (1–6 этажи)</b>
            <div style="font-size:12px;color:#8b93a7;margin-top:2px;">Цифры на дашборде и диаграммах обновляются сразу при вводе</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn-refresh" onclick="toggleOccScreenshotMode()">📸 Режим скриншота</button>
            <button class="btn-add" id="occ-save-btn" onclick="saveOccupancyReport()">✓ Сохранить и рассчитать</button>
          </div>
        </div>
        <div id="occ-inputs-grid" class="trucks-grid" style="margin-bottom:0;"></div>
      </div>
      <div id="occ-summary-box"></div>
    </div>

    <div id="rtab-analytics" style="display:none">
      <div class="panel">
        <div style="font-weight:700;margin-bottom:12px;">📈 Выработка сотрудников по графикам и ТС</div>
        <div id="analytics-body"><div class="empty">Загрузка аналитики…</div></div>
      </div>
    </div>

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
        <textarea id="rep-shift-out" style="width:100%;height:260px;background:#12151c;color:#fff;border:1px solid #2c3242;border-radius:10px;padding:12px;font-family:Consolas,monospace;"></textarea>
        <button class="btn-add" style="width:100%;margin-top:10px;" onclick="copyTextEl('rep-shift-out', this)">📋 Скопировать отчёт</button>
      </div>
    </div>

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
    <div class="kpi-card">
      <div class="kpi-label">${PULS.esc(f.label)} (Вместимость: ${PULS.fmtInt(f.capacity)})</div>
      <input type="number" inputmode="numeric" id="occ-inp-${f.floor_num}" value="${f.filled}"
             oninput="onOccInputLive(${f.floor_num}, this.value)"
             class="search-input" style="width:100%;font-weight:700;font-size:17px;">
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
  const btn = document.querySelector('#rtab-occupancy .btn-add');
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
  const pct = totCap ? ((totFil / totCap) * 100).toFixed(1) : '0.0';

  const lines = ['Заполненность Невинномысск ПБ2П:'];
  occCache.forEach(f => {
    const cap = Number(f.capacity) || 0;
    const fil = Number(f.filled) || 0;
    const free = Math.max(0, cap - fil);
    const fPct = cap ? ((fil / cap) * 100).toFixed(1) : '0.0';
    lines.push(`${f.label}: ${PULS.fmtInt(fil)} / ${PULS.fmtInt(cap)} (${fPct}%, своб. ${PULS.fmtInt(free)})`);
  });
  lines.push(`\nИтого: ${PULS.fmtInt(totFil)} / ${PULS.fmtInt(totCap)} (${pct}%)`);
  lines.push(`Свободно мест: ${PULS.fmtInt(totFree)}`);

  box.innerHTML = `
    <div class="kpi-row">
      <div class="kpi-card" style="--c:#7c5cff;"><div class="kpi-label">Общая вместимость</div><div class="kpi-val">${PULS.fmtInt(totCap)}</div></div>
      <div class="kpi-card" style="--c:#4ecdc4;"><div class="kpi-label">Заполнено мест</div><div class="kpi-val">${PULS.fmtInt(totFil)}</div></div>
      <div class="kpi-card" style="--c:#2ecc71;"><div class="kpi-label">Свободно мест</div><div class="kpi-val">${PULS.fmtInt(totFree)}</div></div>
      <div class="kpi-card" style="--c:#ff8c42;"><div class="kpi-label">Загрузка ПБ2П</div><div class="kpi-val">${pct}%</div></div>
    </div>
    <div class="panel" style="max-width:540px;">
      <div style="font-weight:700;margin-bottom:8px;">📋 Готовый текст отчёта по заполненности</div>
      <textarea id="occ-rep-text" style="width:100%;height:210px;background:#12151c;color:#fff;border:1px solid #2c3242;border-radius:10px;padding:12px;font-family:Consolas,monospace;">${PULS.esc(lines.join('\n'))}</textarea>
      <button class="btn-add" style="width:100%;margin-top:10px;" onclick="copyTextEl('occ-rep-text', this)">📋 Скопировать отчёт</button>
    </div>
  `;
}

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
          <td class="num" style="color:#4ecdc4;font-weight:700;">${w.tc} ТС</td>
          <td class="num">${PULS.fmtInt(w.pal)}</td>
        </tr>`).join('')}
      </tbody>
    </table></div>
  `;
}

async function buildShiftSummaryReport() {
  const day = parseInt(document.getElementById('rep-shift-day').value, 10) || new Date().getDate();
  const code = document.getElementById('rep-shift-code').value;
  const out = document.getElementById('rep-shift-out');

  const [{ data: sheets }, { data: rows }] = await Promise.all([
    sb.from('schedule_sheets').select('*').order('sort_order'),
    sb.from('schedule_rows').select('*')
  ]);

  const lines = [`ОТЧЁТ ПО СМЕНЕ (${day} число · ${code === 'Д' ? 'День' : 'Ночь'})`];
  let total = 0;

  (sheets || []).forEach(sh => {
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
