let activeFloorPlan = '1 этаж';

function renderPlanModule() {
  const root = document.getElementById('view-plan');
  if (!root) return;
  const floors = ['1 этаж', '2 этаж', '3 этаж', '4 этаж', '5 этаж', '6 этаж', '7 этаж'];

  root.innerHTML = `
    <div class="floor-tabs" id="plan-floor-tabs">
      ${floors.map(f => `<button class="floor-tab ${f === activeFloorPlan ? 'active' : ''}" onclick="selectPlanFloor('${f}')">${f}</button>`).join('')}
    </div>
    <div id="plan-grid-box"><div class="empty">Загрузка карты этажа…</div></div>
  `;

  selectPlanFloor(activeFloorPlan);
}

async function selectPlanFloor(floorName) {
  activeFloorPlan = floorName;
  document.querySelectorAll('#plan-floor-tabs .floor-tab').forEach(b => b.classList.toggle('active', b.textContent === floorName));
  const box = document.getElementById('plan-grid-box');
  if (!box) return;

  const { data } = await sb.from('mezzanine_plans').select('grid_data').eq('floor_name', floorName).maybeSingle();
  if (!data || !data.grid_data) {
    box.innerHTML = `<div class="panel"><div class="empty">Схема для «${PULS.esc(floorName)}» пока не загружена в таблицу <code>mezzanine_plans</code>.</div></div>`;
    return;
  }

  const rows = data.grid_data;
  box.innerHTML = `<div class="tbl-wrap"><table class="tbl"><tbody>` +
    rows.map(r => `<tr>` + r.map(cell => {
      const val = String(cell || '').trim();
      const isMx = /^ПБ2П/i.test(val);
      return isMx
        ? `<td style="cursor:pointer;background:#1d2b3a;color:#4ecdc4;font-weight:700;" title="Нажмите, чтобы скопировать МХ" onclick="navigator.clipboard.writeText('${PULS.esc(val)}'); alert('Скопировано: ${PULS.esc(val)}')">${PULS.esc(val)}</td>`
        : `<td>${PULS.esc(val)}</td>`;
    }).join('') + `</tr>`).join('') +
  `</tbody></table></div>`;
}
