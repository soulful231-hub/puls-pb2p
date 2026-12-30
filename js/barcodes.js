let bcHandsCount = 1;
let bcLastQuery = '';
let bcLossItems = [];
let bcRemoteItems = [];
let bcSoundEnabled = true;

function playBcTone(found) {
  if (!bcSoundEnabled) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;
    if (found) {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(990, now + 0.08);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    }
  } catch (e) {}
}

function toggleBcSound(btn) {
  bcSoundEnabled = !bcSoundEnabled;
  if (btn) btn.textContent = bcSoundEnabled ? '🔊 Звук' : '🔇 Без звука';
}

function renderBarcodeModule() {
  const root = document.getElementById('view-barcode');
  if (!root) return;
  const showHist = PULS.hasPerm('bc_history');

  root.innerHTML = `
    <div class="panel" style="padding:12px 14px;">
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
        <input class="search-input" id="bc-inp" style="flex:1;min-width:220px;font-size:16px;font-weight:700;"
               placeholder="Сканируйте или введите баркод / ШК…"
               onkeydown="if(event.key==='Enter') searchBarcode(true)">

        <div style="display:flex;align-items:center;gap:8px;background:#12151c;border:1px solid #2c3242;border-radius:10px;padding:6px 12px;">
          <span style="font-size:12px;color:#8b93a7;">На руках:</span>
          <button type="button" onclick="changeBcHands(-1)"
                  style="width:26px;height:26px;border-radius:50%;border:none;background:#ff8c42;color:#12151c;font-weight:900;font-size:16px;cursor:pointer;">−</button>
          <span id="bc-hands-val" style="min-width:20px;text-align:center;font-weight:800;font-size:15px;color:#fff;">${bcHandsCount}</span>
          <button type="button" onclick="changeBcHands(1)"
                  style="width:26px;height:26px;border-radius:50%;border:none;background:#ff8c42;color:#12151c;font-weight:900;font-size:16px;cursor:pointer;">+</button>
        </div>

        <button class="btn-add" onclick="searchBarcode(true)">● Проверить</button>
        <button class="btn-refresh" onclick="clearBarcodeSearch()">✕ Очистить</button>
        <button type="button" class="btn-refresh" onclick="toggleBcSound(this)">${bcSoundEnabled ? '🔊 Звук' : '🔇 Без звука'}</button>
      </div>
    </div>

    <div id="bc-result-box">
      <div class="empty">Отсканируйте баркод для одновременной проверки по «Потерям» и «Удалёнке»</div>
    </div>

    ${showHist ? `
      <div style="margin-top:20px;">
        <div style="margin-bottom:10px;">
          <b style="font-size:12px;color:#8b93a7;letter-spacing:0.6px;text-transform:uppercase;">История действий (из журнала)</b>
        </div>
        <div id="bc-hist-box"></div>
      </div>
    ` : ''}
  `;

  if (showHist) loadBcHistory();
  setTimeout(() => {
    const inp = document.getElementById('bc-inp');
    if (inp) inp.focus();
  }, 50);
}

function changeBcHands(delta) {
  bcHandsCount = Math.max(1, Math.min(50, bcHandsCount + delta));
  const el = document.getElementById('bc-hands-val');
  if (el) el.textContent = String(bcHandsCount);
  if (bcLastQuery) paintBarcodeCards();
}

function clearBarcodeSearch() {
  bcLastQuery = '';
  bcLossItems = [];
  bcRemoteItems = [];
  bcHandsCount = 1;
  const inp = document.getElementById('bc-inp');
  if (inp) { inp.value = ''; inp.focus(); }
  const hv = document.getElementById('bc-hands-val');
  if (hv) hv.textContent = '1';
  const box = document.getElementById('bc-result-box');
  if (box) box.innerHTML = '<div class="empty">Отсканируйте баркод для одновременной проверки по «Потерям» и «Удалёнке»</div>';
}

async function searchBarcode(logSearchEvent) {
  const inp = document.getElementById('bc-inp');
  const q = (inp && inp.value.trim()) ? inp.value.trim() : bcLastQuery;
  const box = document.getElementById('bc-result-box');
  if (!q || !box) return;
  bcLastQuery = q;

  if (inp && logSearchEvent) {
    inp.value = '';
    inp.focus();
  }

  box.innerHTML = '<div class="empty">Проверка по базам «Потери» и «Удалёнка»…</div>';

  const { data, error } = await sb.from('barcodes_items')
    .select('*')
    .or(`barcode.eq.${q},shk.eq.${q},sticker_id.eq.${q}`);

  if (error) {
    box.innerHTML = `<div class="banner warn">Ошибка поиска: ${PULS.esc(error.message)}</div>`;
    return;
  }

  const all = data || [];
  bcLossItems = all.filter(r => r.mode === 'poteri');
  bcRemoteItems = all.filter(r => r.mode === 'udalenka');

  if (logSearchEvent) {
    playBcTone(all.length > 0);
  }

  paintBarcodeCards();

  if (logSearchEvent) {
    const sample = bcLossItems[0] || bcRemoteItems[0];
    const badges = [];
    if (bcLossItems.length) badges.push(`Потери: ${bcLossItems.length}`);
    if (bcRemoteItems.length) badges.push(`Удалёнка: ${bcRemoteItems.length}`);
    await sb.from('barcodes_log').insert({
      action: 'Поиск',
      barcode: sample ? sample.barcode : q,
      item_name: sample ? (sample.item_name || '') : 'Не найдено',
      mode_label: badges.length ? badges.join(' · ') : 'Не найдено',
      items_count: all.length,
      sticker_ids: [],
      status: 'Активно',
      actor: PULS.signature()
    });
    if (PULS.hasPerm('bc_history')) loadBcHistory();
  }
}

function renderSingleBcCard(type, items) {
  const isLoss = type === 'poteri';
  const title = isLoss ? '📦 Потери' : '🚚 Удалёнка';
  const hasAny = items.length > 0;
  const cardCls = hasAny ? (isLoss ? 'bc-card active-loss' : 'bc-card active-remote') : 'bc-card dimmed';

  const freeList = items.filter(r => !r.is_done);
  const doneList = items.filter(r => r.is_done);
  const takeCount = Math.min(bcHandsCount, freeList.length);

  const badgeHtml = hasAny
    ? `<span style="background:rgba(46,204,113,0.16);border:1px solid #2ecc71;color:#2ecc71;padding:3px 10px;border-radius:8px;font-size:12px;font-weight:800;">Есть: Да</span>`
    : `<span style="background:rgba(139,147,167,0.12);border:1px solid #353f59;color:#8b93a7;padding:3px 10px;border-radius:8px;font-size:12px;font-weight:700;">Есть: Нет</span>`;

  const optionsHtml = freeList.length
    ? freeList.map((r, idx) => `<option value="${r.id}" ${idx === 0 ? 'selected' : ''}>${PULS.esc(r.shk)}${r.mx_cell ? ' · МХ: ' + PULS.esc(r.mx_cell) : ''}</option>`).join('')
    : `<option value="">Нет свободных ШК</option>`;

  const actionBtnHtml = freeList.length
    ? `<button class="btn-add" style="padding:9px 16px;font-weight:800;" onclick="markBcModeDone('${type}')">🏷 Оклеить (${takeCount} шт.)</button>`
    : (hasAny ? `<div style="font-size:12px;color:#2ecc71;font-weight:700;">✓ Все экземпляры оклеены</div>` : `<div style="font-size:12px;color:#8b93a7;">В этом разделе совпадений нет</div>`);

  return `
    <div class="${cardCls}">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <div style="font-size:17px;font-weight:800;color:#fff;">${title}</div>
        ${badgeHtml}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px;">
        <div style="background:#121622;border:1px solid #272f45;border-radius:10px;padding:10px 12px;text-align:center;">
          <div style="font-size:11px;color:#8b93a7;margin-bottom:4px;">НЕ оклеено</div>
          <div style="font-size:20px;font-weight:800;color:${freeList.length ? '#ff8c42' : '#8b93a7'};">${freeList.length}</div>
        </div>
        <div style="background:#121622;border:1px solid #272f45;border-radius:10px;padding:10px 12px;text-align:center;">
          <div style="font-size:11px;color:#8b93a7;margin-bottom:4px;">Оклеено</div>
          <div style="font-size:20px;font-weight:800;color:#fff;">${doneList.length}</div>
        </div>
      </div>

      <div style="font-size:12px;color:#8b93a7;margin-bottom:6px;">
        Кандидаты на оклейку (${takeCount} из ${freeList.length} своб.):
      </div>
      <select id="bc-cand-${type}" class="search-input" style="width:100%;margin-bottom:12px;font-family:Consolas,monospace;font-weight:700;" ${freeList.length ? '' : 'disabled'}>
        ${optionsHtml}
      </select>

      <div>${actionBtnHtml}</div>
    </div>
  `;
}

function paintBarcodeCards() {
  const box = document.getElementById('bc-result-box');
  if (!box) return;

  const sample = bcLossItems[0] || bcRemoteItems[0];
  const displayBc = sample ? sample.barcode : bcLastQuery;
  const displayName = sample && sample.item_name ? `(${PULS.esc(sample.item_name)})` : '(Товар не найден ни в одной базе)';

  box.innerHTML = `
    <div style="font-size:14px;margin:6px 0 4px;">
      <span style="color:#6fa8ff;font-weight:800;">Баркод: ${PULS.esc(displayBc)}</span>
      <span style="color:#8b93a7;margin-left:6px;">${displayName}</span>
    </div>
    <div class="bc-cards-grid">
      ${renderSingleBcCard('poteri', bcLossItems)}
      ${renderSingleBcCard('udalenka', bcRemoteItems)}
    </div>
  `;
}

async function markBcModeDone(type) {
  const list = type === 'poteri' ? bcLossItems : bcRemoteItems;
  const freeList = list.filter(r => !r.is_done);
  if (!freeList.length) return;

  const sel = document.getElementById('bc-cand-' + type);
  const chosenId = sel ? sel.value : '';
  const ordered = chosenId
    ? [freeList.find(r => String(r.id) === String(chosenId))].filter(Boolean).concat(freeList.filter(r => String(r.id) !== String(chosenId)))
    : freeList;

  const toMark = ordered.slice(0, Math.min(bcHandsCount, ordered.length));
  const ids = toMark.map(r => r.id);
  const shks = toMark.map(r => r.shk);
  const modeLabel = type === 'poteri' ? 'Потери' : 'Удалёнка';

  await sb.from('barcodes_items').update({ is_done: true, done_at: new Date().toISOString() }).in('id', ids);
  await sb.from('barcodes_log').insert({
    action: `Оклейка · ${modeLabel}`,
    barcode: toMark[0].barcode,
    item_name: toMark[0].item_name || '',
    mode_label: modeLabel,
    items_count: toMark.length,
    sticker_ids: shks,
    status: 'Активно',
    actor: PULS.signature()
  });

  await searchBarcode(false);
  if (PULS.hasPerm('bc_history')) loadBcHistory();
}

async function loadBcHistory() {
  const box = document.getElementById('bc-hist-box');
  if (!box) return;
  const { data } = await sb.from('barcodes_log').select('*').order('created_at', { ascending: false }).limit(30);
  const canUndo = PULS.hasPerm('undo_barcode');

  box.innerHTML = (data || []).map(h => {
    const isReverted = h.status === 'Отменено';
    const hasShks = Array.isArray(h.sticker_ids) && h.sticker_ids.length > 0;
    const undoBtn = (canUndo && !isReverted && hasShks)
      ? `<button class="btn-danger" style="padding:4px 10px;font-size:12px;" onclick="undoBcAction('${h.id}')">↩ Вернуть</button>`
      : (isReverted ? '<span style="font-size:12px;color:#ff9b9b;">Отменено</span>' : '');
    const shkPreview = hasShks
      ? `<div style="font-size:11px;color:#8b93a7;font-family:Consolas,monospace;margin-top:3px;">ID: ${PULS.esc(h.sticker_ids.join(', '))}</div>`
      : '';

    return `
      <div class="log-row" style="${isReverted ? 'opacity:0.5;' : ''}">
        <div style="flex:1;min-width:220px;">
          <span style="font-size:12px;color:#6fa8ff;font-family:Consolas,monospace;">${PULS.esc(PULS.fmtDateTime(h.created_at))}</span>
          <span style="font-size:12px;color:#8b93a7;margin-left:6px;">👤 ${PULS.esc(PULS.formatActor(h.actor))}</span>
          <span style="color:#4ecdc4;font-weight:700;margin-left:6px;">[${PULS.esc(h.action || 'Оклейка')}]</span>
          <b style="color:#fff;margin-left:4px;">${PULS.esc(h.barcode)}</b>
          <span style="color:#8b93a7;">· ${PULS.esc(h.item_name || '')}</span>
          <span style="background:rgba(46,204,113,0.16);border:1px solid #2ecc71;color:#2ecc71;padding:1px 7px;border-radius:6px;font-size:11px;font-weight:700;margin-left:6px;">${PULS.esc(h.mode_label || '')}</span>
          ${shkPreview}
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
  await sb.from('barcodes_log').insert({
    action: `Возврат · ${row.mode_label || ''}`,
    barcode: row.barcode,
    item_name: row.item_name || '',
    mode_label: row.mode_label || '',
    items_count: (row.sticker_ids || []).length,
    sticker_ids: [],
    status: 'Активно',
    actor: PULS.signature()
  });
  loadBcHistory();
  if (bcLastQuery) searchBarcode(false);
}

/* ── Модуль: Загрузить выгрузку (автоопределение Потери / Удалёнка) ── */
function renderImportModule() {
  const root = document.getElementById('view-import');
  if (!root) return;

  root.innerHTML = `
    <div class="panel" style="max-width:620px;">
      <div style="font-size:17px;font-weight:800;margin-bottom:6px;">📥 Загрузка выгрузки в базу баркодов</div>
      <div style="font-size:13px;color:#8b93a7;margin-bottom:14px;">
        Выберите один или несколько файлов Excel (.xlsx / .xls) или CSV — система сама определит, какие данные относятся к <b>«Потерям»</b>, а какие к <b>«Удалёнке»</b>.
      </div>
      <div class="bar">
        <input type="file" id="imp-file" accept=".xlsx,.xls,.csv" multiple class="search-input">
      </div>
      <button class="btn-add" id="imp-btn" onclick="processExcelImport()">🚀 Загрузить и распределить автоматически</button>
      <div id="imp-status" style="margin-top:12px;font-size:13px;color:#4ecdc4;line-height:1.5;"></div>
    </div>
  `;
}

function detectImportTargetMode(fileName, sheetName, headerRow) {
  const hay = `${fileName} ${sheetName} ${(headerRow || []).join(' ')}`.toLowerCase();
  if (hay.includes('удален') || hay.includes('удалён') || hay.includes('remote') || hay.includes('удал')) {
    return 'udalenka';
  }
  if (hay.includes('потер') || hay.includes('loss') || hay.includes('утер')) {
    return 'poteri';
  }
  // Если в названии не указано явно, смотрим по типичным колонкам: в удалёнке обычно есть МХ / ячейка хранения
  const hasMxCol = (headerRow || []).some(h => /мх|место|ячейк|склад|зона/i.test(String(h || '')));
  return hasMxCol ? 'udalenka' : 'poteri';
}

function detectColumnsMap(headerRow) {
  let idxShk = -1, idxBc = -1, idxName = -1, idxMx = -1;
  (headerRow || []).forEach((raw, idx) => {
    const h = String(raw || '').trim().toLowerCase();
    if (!h) return;
    if (idxShk === -1 && (h === 'шк' || h.includes('стикер') || h.includes('shk'))) idxShk = idx;
    else if (idxBc === -1 && (h.includes('баркод') || h.includes('штрих') || h.includes('barcode') || h === 'бк')) idxBc = idx;
    else if (idxName === -1 && (h.includes('наимен') || h.includes('товар') || h.includes('предмет') || h.includes('name'))) idxName = idx;
    else if (idxMx === -1 && (h === 'мх' || h.includes('место') || h.includes('ячейк') || h.includes('mx'))) idxMx = idx;
  });
  return {
    shk: idxShk !== -1 ? idxShk : 0,
    bc: idxBc !== -1 ? idxBc : 1,
    name: idxName !== -1 ? idxName : 2,
    mx: idxMx !== -1 ? idxMx : 3
  };
}

async function processExcelImport() {
  const fileInp = document.getElementById('imp-file');
  const st = document.getElementById('imp-status');
  const btn = document.getElementById('imp-btn');
  if (!fileInp.files || !fileInp.files.length) { alert('Выберите хотя бы один файл'); return; }
  if (!window.XLSX) { alert('Библиотека Excel ещё загружается, попробуйте через пару секунд'); return; }

  btn.disabled = true;
  st.textContent = 'Анализ файлов…';

  let totalLoss = 0;
  let totalRemote = 0;
  const summaryLines = [];

  for (let fIdx = 0; fIdx < fileInp.files.length; fIdx++) {
    const file = fileInp.files[fIdx];
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });

    for (const sheetName of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1 });
      if (!rows || rows.length < 2) continue;

      const headerRow = rows[0] || [];
      const mode = detectImportTargetMode(file.name, sheetName, headerRow);
      const cols = detectColumnsMap(headerRow);

      const batch = [];
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i] || [];
        const shk = String(r[cols.shk] || '').trim();
        const bc  = String(r[cols.bc] || shk).trim();
        if (!shk || !bc) continue;
        batch.push({
          mode,
          shk,
          barcode: bc,
          item_name: String(r[cols.name] || '').trim(),
          mx_cell: String(r[cols.mx] || '').trim()
        });
      }

      if (!batch.length) continue;
      st.textContent = `Загрузка «${file.name}» → ${mode === 'poteri' ? 'Потери' : 'Удалёнка'} (${batch.length} строк)…`;

      for (let i = 0; i < batch.length; i += 200) {
        await sb.from('barcodes_items').upsert(batch.slice(i, i + 200), { onConflict: 'shk', ignoreDuplicates: true });
      }

      if (mode === 'poteri') totalLoss += batch.length;
      else totalRemote += batch.length;

      summaryLines.push(`• ${file.name} (${sheetName}) → ${mode === 'poteri' ? '📦 Потери' : '🚚 Удалёнка'}: ${batch.length} шт.`);
    }
  }

  btn.disabled = false;
  st.innerHTML = `✅ Готово! Потери: <b>${totalLoss}</b> шт. · Удалёнка: <b>${totalRemote}</b> шт.<br>${summaryLines.join('<br>')}`;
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
