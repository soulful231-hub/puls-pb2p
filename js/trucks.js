let truckTypesCache = [];
let trucksLogCache = [];
let selectedTruckObj = null;
let editingTruckId = null;

function renderTrucksModule() {
  const root = document.getElementById('view-trucks');
  if (!root) return;
  const canManage = PULS.hasPerm('manage_trucks');

  root.innerHTML = `
    <div class="floor-tabs">
      <button class="btn-refresh" onclick="loadTrucksModuleData()">⟳ Обновить</button>
      ${canManage ? '<button class="btn-refresh" style="border-color:#2ecc71;color:#2ecc71;" onclick="openTruckTypeModal(null)">➕ Новый вид ТС</button>' : ''}
    </div>
    <div class="trucks-grid" id="trucks-cards-grid"></div>
    <div style="font-size:13px; color:#8b93a7; text-transform:uppercase; letter-spacing:1px; margin-bottom:10px;">Последние принятые ТС</div>
    <div id="trucks-recent-list"><div class="empty">Загрузка…</div></div>

    <div class="modal-overlay" id="truck-add-modal" onclick="if(event.target===this) closeTruckAddModal()">
      <div class="modal">
        <div class="modal-title" id="truck-add-title">🚛 Приёмка ТС</div>
        <div id="truck-plate-box" style="display:none;">
          <label style="font-size:13px;color:#c9cfdd;display:block;margin-bottom:4px;">Госномер ТС:</label>
          <input id="truck-plate-inp" placeholder="Например: А123ВС 26" style="text-transform:uppercase;text-align:center;font-weight:700;">
        </div>
        <div>
          <label style="font-size:13px;color:#c9cfdd;display:block;margin-bottom:4px;">Количество паллет:</label>
          <input id="truck-pal-inp" type="number" inputmode="numeric" min="0" placeholder="Например: 33" style="text-align:center;font-size:20px;font-weight:700;"
                 onkeydown="if(event.key==='Enter') submitTruckLog()">
        </div>
        <button class="btn-add" id="truck-add-btn" onclick="submitTruckLog()">✓ Записать ТС</button>
        <button class="btn-refresh" style="width:100%;" onclick="closeTruckAddModal()">Отмена</button>
        <span class="modal-close" onclick="closeTruckAddModal()">✕</span>
      </div>
    </div>

    <div class="modal-overlay" id="truck-type-modal" onclick="if(event.target===this) closeTruckTypeModal()">
      <div class="modal">
        <div class="modal-title" id="tt-modal-title">➕ Добавить вид ТС</div>
        <input id="tt-name-inp" placeholder="Например: Транзиты, Моно, Возвраты…">
        <label style="display:flex;align-items:center;gap:8px;font-size:14px;cursor:pointer;">
          <input type="checkbox" id="tt-plate-chk" style="width:18px;height:18px;accent-color:#7c5cff;">
          <span>Записывать номера ТС при приёмке</span>
        </label>
        <button class="btn-add" onclick="saveTruckType()">✓ Сохранить</button>
        <button class="btn-refresh" style="width:100%;" onclick="closeTruckTypeModal()">Отмена</button>
        <span class="modal-close" onclick="closeTruckTypeModal()">✕</span>
      </div>
    </div>
  `;

  loadTrucksModuleData();
}

async function loadTrucksModuleData() {
  const [tRes, lRes] = await Promise.all([
    sb.from('truck_types').select('*').order('sort_order').order('name'),
    sb.from('trucks_log').select('*').order('created_at', { ascending: false }).limit(60)
  ]);
  truckTypesCache = tRes.data || [];
  trucksLogCache = lRes.data || [];
  paintTrucksUI();
}

function paintTrucksUI() {
  const grid = document.getElementById('trucks-cards-grid');
  const listEl = document.getElementById('trucks-recent-list');
  if (!grid || !listEl) return;

  const canManage = PULS.hasPerm('manage_trucks');
  const todayStr = new Date().toISOString().slice(0, 10);
  const stats = {};

  trucksLogCache.forEach(r => {
    if (String(r.created_at || '').startsWith(todayStr)) {
      if (!stats[r.truck_type]) stats[r.truck_type] = { tc: 0, pal: 0 };
      stats[r.truck_type].tc += Number(r.trucks_count) || 1;
      stats[r.truck_type].pal += Number(r.pallets_count) || 0;
    }
  });

  grid.innerHTML = truckTypesCache.map(tt => {
    const st = stats[tt.name] || { tc: 0, pal: 0 };
    const badge = tt.require_plate
      ? '<span style="font-size:11px;color:#6fa8ff;background:rgba(111,168,255,0.15);border:1px solid rgba(111,168,255,0.35);padding:1px 6px;border-radius:5px;margin-left:6px;">с номером ТС</span>'
      : '';
    const admBtns = canManage
      ? `<button class="btn-refresh" style="padding:8px 10px;" onclick="openTruckTypeModal('${tt.id}')">✏️</button>
         <button class="btn-danger" style="padding:8px 10px;" onclick="deleteTruckType('${tt.id}', '${PULS.esc(tt.name)}')">🗑️</button>`
      : '';
    return `
      <div class="truck-card">
        <div>
          <div style="font-size:18px;font-weight:800;color:#fff;">${PULS.esc(tt.name)}${badge}</div>
          <div style="font-size:13px;color:#8b93a7;margin-top:4px;">За сегодня: <b style="color:#4ecdc4;">${st.tc}</b> ТС · <b style="color:#4ecdc4;">${st.pal}</b> пал.</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          ${admBtns}
          <button class="truck-plus-btn" onclick="openTruckAddModal('${tt.id}')">+</button>
        </div>
      </div>
    `;
  }).join('');

  if (!trucksLogCache.length) {
    listEl.innerHTML = '<div class="empty">Записей пока нет. Нажмите зелёный «+» на нужном виде ТС.</div>';
    return;
  }

  listEl.innerHTML = trucksLogCache.slice(0, 25).map(r => {
    const plateHtml = r.plate_number
      ? `<span style="background:#262e45;border:1px solid #3d4b6e;color:#fff;padding:1px 7px;border-radius:6px;font-family:Consolas,monospace;font-size:12px;">${PULS.esc(r.plate_number)}</span>`
      : '';
    return `
      <div class="log-row">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span style="font-size:12px;color:#6fa8ff;font-family:Consolas,monospace;">${PULS.esc(PULS.fmtDateTime(r.created_at))}</span>
          <b>${PULS.esc(r.truck_type)}</b>
          ${plateHtml}
          <span style="color:#4ecdc4;font-weight:700;">+${r.trucks_count} ТС (${r.pallets_count} пал.)</span>
        </div>
        <div style="font-size:12px;color:#8b93a7;">👤 ${PULS.esc(PULS.formatActor(r.actor))}</div>
      </div>
    `;
  }).join('');
}

function openTruckAddModal(typeId) {
  selectedTruckObj = truckTypesCache.find(t => t.id === typeId);
  if (!selectedTruckObj) return;
  document.getElementById('truck-add-title').textContent = '🚛 ' + selectedTruckObj.name;
  document.getElementById('truck-plate-box').style.display = selectedTruckObj.require_plate ? '' : 'none';
  document.getElementById('truck-plate-inp').value = '';
  document.getElementById('truck-pal-inp').value = '';
  document.getElementById('truck-add-modal').classList.add('show');
  setTimeout(() => document.getElementById(selectedTruckObj.require_plate ? 'truck-plate-inp' : 'truck-pal-inp').focus(), 50);
}
function closeTruckAddModal() { document.getElementById('truck-add-modal').classList.remove('show'); }

async function submitTruckLog() {
  if (!selectedTruckObj) return;
  const plate = document.getElementById('truck-plate-inp').value.trim().toUpperCase();
  if (selectedTruckObj.require_plate && !plate) { alert('Введите госномер ТС'); return; }
  const pal = Math.max(0, parseInt(document.getElementById('truck-pal-inp').value, 10) || 0);

  const btn = document.getElementById('truck-add-btn');
  btn.disabled = true;
  await sb.from('trucks_log').insert({
    truck_type: selectedTruckObj.name,
    trucks_count: 1,
    pallets_count: pal,
    actor: PULS.signature(),
    plate_number: selectedTruckObj.require_plate ? plate : ''
  });
  btn.disabled = false;
  closeTruckAddModal();
  loadTrucksModuleData();
}

function openTruckTypeModal(id) {
  editingTruckId = id || null;
  const found = id ? truckTypesCache.find(t => t.id === id) : null;
  document.getElementById('tt-modal-title').textContent = found ? '✏️ Редактировать вид ТС' : '➕ Добавить вид ТС';
  document.getElementById('tt-name-inp').value = found ? found.name : '';
  document.getElementById('tt-plate-chk').checked = found ? Boolean(found.require_plate) : false;
  document.getElementById('truck-type-modal').classList.add('show');
}
function closeTruckTypeModal() { document.getElementById('truck-type-modal').classList.remove('show'); }

async function saveTruckType() {
  const name = document.getElementById('tt-name-inp').value.trim();
  const require_plate = document.getElementById('tt-plate-chk').checked;
  if (!name) { alert('Введите наименование ТС'); return; }

  if (editingTruckId) {
    await sb.from('truck_types').update({ name, require_plate }).eq('id', editingTruckId);
  } else {
    await sb.from('truck_types').insert({ name, require_plate, added_by: PULS.signature(), sort_order: truckTypesCache.length + 1 });
  }
  closeTruckTypeModal();
  loadTrucksModuleData();
}

async function deleteTruckType(id, name) {
  if (!confirm('Удалить вид ТС «' + name + '»?')) return;
  await sb.from('truck_types').delete().eq('id', id);
  loadTrucksModuleData();
}

window.ensureSupabaseReady().then(() => {
  sb.channel('trucks-watch')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'trucks_log' }, () => { if (PULS.user) loadTrucksModuleData(); })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'truck_types' }, () => { if (PULS.user) loadTrucksModuleData(); })
    .subscribe();
});
