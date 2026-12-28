let bcMode = 'poteri';
let bcLastResults = [];
let bcLastQuery = '';

function renderBarcodeModule() {
  const root = document.getElementById('view-barcode');
  if (!root) return;
  const showHist = PULS.hasPerm('bc_history');

  root.innerHTML = `
    <div class="floor-tabs">
      <button class="floor-tab ${bcMode === 'poteri' ? 'active' : ''}" id="bc-tab-poteri" onclick="switchBcMode('poteri')">📦 Потери</button>
      <button class="floor-tab ${bcMode === 'udalenka' ? 'active' : ''}" id="bc-tab-udalenka" onclick="switchBcMode('udalenka')">🌐 Удалёнка</button>
    </div>
    <div class="bar">
      <input class="search-input" id="bc-inp" placeholder="Сканируйте или введите баркод / ШК…" onkeydown="if(event.key==='Enter') searchBarcode()">
      <button class="btn-add" onclick="searchBarcode()">🔍 Найти</button>
    </div>
    <div id="bc-result-box"><div class="empty">Отсканируйте баркод для проверки</div></div>

    ${showHist ? `
      <div style="margin-top:20px;">
        <div style="margin-bottom:10px;">
          <b style="font-size:13px;color:#8b93a7;text-transform:uppercase;">История действий по баркодам</b>
        </div>
        <div id="bc-hist-box"></div>
      </div>
    ` : ''}
  `;

  if (showHist) loadBcHistory();
  setTimeout(() => document.getElementById('bc-inp').focus(), 50);
}

function switchBcMode(m) {
  bcMode = m;
  document.getElementById('bc-tab-poteri').classList.toggle('active', m === 'poteri');
  document.getElementById('bc-tab-udalenka').classList.toggle('active', m === 'udalenka');
  if (bcLastQuery) searchBarcode();
}

async function searchBarcode() {
  const q = document.getElementById('bc-inp').value.trim();
  const box = document.getElementById('bc-result-box');
  if (!q) return;
  bcLastQuery = q;
  box.innerHTML = '<div class="empty">Поиск в базе…</div>';

  const { data } = await sb.from('barcodes_items')
    .select('*')
    .eq('mode', bcMode)
    .or(`barcode.eq.${q},shk.eq.${q},sticker_id.eq.${q}`);

  bcLastResults = data || [];
  if (!bcLastResults.length) {
    box.innerHTML = `<div class="banner warn">Баркод <b>${PULS.esc(q)}</b> не найден в разделе «${bcMode === 'poteri' ? 'Потери' : 'Удалёнка'}».</div>`;
    return;
  }

  const active = bcLastResults.filter(r => !r.is_done);
  const first = bcLastResults[0];

  box.innerHTML = `
    <div class="panel">
      <div style="font-size:12px;color:#8b93a7;">Баркод: <b style="color:#fff;">${PULS.esc(first.barcode)}</b> · Найдено позиций: <b>${bcLastResults.length}</b> (неоклеено: <b style="color:#4ecdc4;">${active.length}</b>)</div>
      <div style="font-size:18px;font-weight:800;color:#fff;margin:6px 0;">${PULS.esc(first.item_name || 'Товар без названия')}</div>
      ${first.mx_cell ? `<div style="font-size:13px;color:#6fa8ff;margin-bottom:8px;">📍 МХ: <b>${PULS.esc(first.mx_cell)}</b></div>` : ''}
      <div style="font-size:12px;color:#8b93a7;margin-bottom:12px;">ШК: ${bcLastResults.map(r => `<span style="${r.is_done ? 'text-decoration:line-through;opacity:0.5;' : 'color:#fff;font-weight:700;'}">${PULS.esc(r.shk)}</span>`).join(', ')}</div>
      ${active.length
        ? `<button class="btn-add" style="background:#2ecc71;color:#0a0e1a;font-weight:800;" onclick="markBarcodesDone()">✓ Оклеить (${active.length} шт.)</button>`
        : `<div class="banner ok">✅ Все экземпляры этого баркода уже оклеены!</div>`
      }
    </div>
  `;
}

async function markBarcodesDone() {
  const active = bcLastResults.filter(r => !r.is_done);
  if (!active.length) return;
  const ids = active.map(r => r.id);
  const shks = active.map(r => r.shk);

  await sb.from('barcodes_items').update({ is_done: true, done_at: new Date().toISOString() }).in('id', ids);
  await sb.from('barcodes_log').insert({
    action: 'Оклейка',
    barcode: active[0].barcode,
    item_name: active[0].item_name,
    mode_label: bcMode === 'poteri' ? 'Потери' : 'Удалёнка',
    items_count: active.length,
    sticker_ids: shks,
    status: 'Активно',
    actor: PULS.signature()
  });

  searchBarcode();
  if (PULS.hasPerm('bc_history')) loadBcHistory();
}

async function loadBcHistory() {
  const box = document.getElementById('bc-hist-box');
  if (!box) return;
  const { data } = await sb.from('barcodes_log').select('*').order('created_at', { ascending: false }).limit(25);
  const canUndo = PULS.hasPerm('undo_barcode');

  box.innerHTML = (data || []).map(h => {
    const isReverted = h.status === 'Отменено';
    const undoBtn = (canUndo && !isReverted)
      ? `<button class="btn-danger" style="padding:5px 10px;font-size:12px;" onclick="undoBcAction('${h.id}')">↩ Вернуть</button>`
      : (isReverted ? '<span style="font-size:12px;color:#ff9b9b;">Отменено</span>' : '');
    return `
      <div class="log-row" style="${isReverted ? 'opacity:0.5;' : ''}">
        <div>
          <span style="font-size:12px;color:#6fa8ff;">${PULS.esc(PULS.fmtDateTime(h.created_at))}</span>
          <b>${PULS.esc(h.barcode)}</b> · ${PULS.esc(h.item_name)} (${h.items_count} шт., ${PULS.esc(h.mode_label)})
          <span style="font-size:12px;color:#8b93a7;">· 👤 ${PULS.esc(PULS.formatActor(h.actor))}</span>
        </div>
        <div>${undoBtn}</div>
      </div>
    `;
  }).join('') || '<div class="empty">История пуста</div>';
}

async function undoBcAction(logId) {
  if (!confirm('Отменить оклейку и вернуть ШК в работу?')) return;
  const { data: row } = await sb.from('barcodes_log').select('*').eq('id', logId).single();
  if (!row) return;
  if (row.sticker_ids && row.sticker_ids.length) {
    await sb.from('barcodes_items').update({ is_done: false, done_at: null }).in('shk', row.sticker_ids);
  }
  await sb.from('barcodes_log').update({ status: 'Отменено' }).eq('id', logId);
  loadBcHistory();
  if (bcLastQuery) searchBarcode();
}

/* ── Модуль: Загрузить выгрузку (Excel / CSV) ── */
function renderImportModule() {
  const root = document.getElementById('view-import');
  if (!root) return;

  root.innerHTML = `
    <div class="panel" style="max-width:560px;">
      <div style="font-size:17px;font-weight:800;margin-bottom:8px;">📥 Загрузка выгрузки в базу баркодов</div>
      <div style="font-size:13px;color:#8b93a7;margin-bottom:12px;">Выберите раздел и файл Excel (.xlsx / .xls) или CSV со столбцами ШК, Баркод, Наименование, МХ.</div>
      <div class="bar">
        <select id="imp-mode" class="search-input">
          <option value="poteri">📦 Потери</option>
          <option value="udalenka">🌐 Удалёнка</option>
        </select>
        <input type="file" id="imp-file" accept=".xlsx,.xls,.csv" class="search-input">
      </div>
      <button class="btn-add" id="imp-btn" onclick="processExcelImport()">🚀 Загрузить в базу</button>
      <div id="imp-status" style="margin-top:12px;font-size:13px;color:#4ecdc4;"></div>
    </div>
  `;
}

function ensureSheetJs() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.' + 'sheetjs.com';
    s.onload = res;
    s.onerror = rej;
    document.head.appendChild(s);
  });
}

async function processExcelImport() {
  const fileInp = document.getElementById('imp-file');
  const st = document.getElementById('imp-status');
  const btn = document.getElementById('imp-btn');
  const mode = document.getElementById('imp-mode').value;
  if (!fileInp.files || !fileInp.files[0]) { alert('Выберите файл'); return; }

  btn.disabled = true;
  st.textContent = 'Чтение файла…';
  await ensureSheetJs();

  const buf = await fileInp.files[0].arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });

  const batch = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const shk = String(r[0] || '').trim();
    const bc  = String(r[1] || r[0] || '').trim();
    if (!shk || !bc) continue;
    batch.push({
      mode,
      shk,
      barcode: bc,
      item_name: String(r[2] || '').trim(),
      mx_cell: String(r[3] || '').trim()
    });
  }

  st.textContent = `Загрузка ${batch.length} строк в Supabase…`;
  for (let i = 0; i < batch.length; i += 200) {
    await sb.from('barcodes_items').upsert(batch.slice(i, i + 200), { onConflict: 'shk', ignoreDuplicates: true });
  }

  btn.disabled = false;
  st.textContent = `✅ Готово! Обработано строк: ${batch.length}`;
}

window.ensureSupabaseReady().then(() => {
  sb.channel('barcodes-watch')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'barcodes_log' }, () => {
      if (PULS.user && PULS.hasPerm('bc_history') && document.getElementById('view-barcode').style.display !== 'none') {
        loadBcHistory();
      }
    })
    .subscribe();
});
