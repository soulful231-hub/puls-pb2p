let shiftNotesCache = [];

function renderMyProfile() {
  const u = PULS.user;
  if (!u) return;
  const box = document.getElementById('my-dashboard-body');
  box.innerHTML = `
    <div class="panel">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <div>
          <div style="font-size:20px; font-weight:800; color:#fff;">👤 ${PULS.esc(u.name)}</div>
          <div style="font-size:13px; color:#8b93a7; margin-top:4px;">
            Бейдж (ID): <b style="color:#fff;">${PULS.esc(u.badge)}</b> · Роль: <b style="color:#6fa8ff;">${PULS.esc(u.role)}</b>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          ${PULS.hasPerm('view_trucks') ? '<button class="btn-add" onclick="showView(\'trucks\')">🚛 Приёмка ТС</button>' : ''}
          ${PULS.hasPerm('view_sched') ? '<button class="btn-refresh" onclick="showView(\'sched\')">📋 Графики</button>' : ''}
        </div>
      </div>
    </div>
  `;
}

function updateNotesBadges() {
  const activeCnt = shiftNotesCache.filter(n => n.status !== 'Закрыто').length;
  ['header-notes-badge', 'menu-notes-badge'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.display = activeCnt > 0 ? 'inline-block' : 'none';
    el.textContent = String(activeCnt);
  });
}

async function loadShiftNotes() {
  const { data } = await sb.from('shift_notes').select('*').order('created_at', { ascending: false }).limit(40);
  shiftNotesCache = data || [];
  renderShiftNotes();
}

function renderShiftNotes() {
  updateNotesBadges();
  const listEl = document.getElementById('shift-notes-list');
  if (!listEl) return;

  if (!shiftNotesCache.length) {
    listEl.innerHTML = '<div class="empty" style="padding:16px;">Активных заметок пока нет. Оставьте первую запись сверху.</div>';
    return;
  }

  const active = shiftNotesCache.filter(n => n.status !== 'Закрыто');
  const closed = shiftNotesCache.filter(n => n.status === 'Закрыто').slice(0, 8);
  const ordered = active.concat(closed);

  listEl.innerHTML = ordered.map(item => {
    const isClosed = item.status === 'Закрыто';
    const zoneBadge = item.zone
      ? `<span style="background:rgba(124,92,255,0.2); border:1px solid #7c5cff; color:#c9b8ff; padding:2px 8px; border-radius:6px; font-size:12px; font-weight:700;">📍 ${PULS.esc(item.zone)}</span>`
      : '';
    const actionHtml = isClosed
      ? `<span style="font-size:12px; color:#2ecc71; font-weight:600;">✓ Принято: ${PULS.esc(PULS.formatActor(item.closed_by))}</span>`
      : `<button class="btn-refresh" style="border-color:#2ecc71; color:#2ecc71; font-weight:700; padding:6px 12px;" onclick="closeShiftNote('${item.id}', this)">✓ Принято / Закрыть</button>`;

    return `
      <div class="log-row" style="align-items:flex-start; ${isClosed ? 'opacity:0.55;' : 'border-color:#3a4563;'}">
        <div style="flex:1; min-width:220px;">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
            <span style="font-size:12px; color:#6fa8ff; font-family:Consolas,monospace;">${PULS.esc(PULS.fmtDateTime(item.created_at))}</span>
            <span style="font-size:12px; color:#8b93a7;">👤 ${PULS.esc(PULS.formatActor(item.author))}</span>
            ${zoneBadge}
          </div>
          <div style="font-size:15px; color:#fff; line-height:1.45; white-space:pre-wrap;">${PULS.esc(item.note_text)}</div>
        </div>
        <div style="flex-shrink:0; align-self:center;">${actionHtml}</div>
      </div>
    `;
  }).join('');
}

async function submitNewShiftNote() {
  const zoneInp = document.getElementById('sn-zone-input');
  const textInp = document.getElementById('sn-text-input');
  const btn = document.getElementById('sn-add-btn');
  const text = textInp.value.trim();
  if (!text) { textInp.focus(); return; }

  btn.disabled = true;
  await sb.from('shift_notes').insert({
    author: PULS.signature(),
    zone: zoneInp.value.trim(),
    note_text: text,
    status: 'Активно'
  });
  btn.disabled = false;
  zoneInp.value = '';
  textInp.value = '';
  loadShiftNotes();
}

async function closeShiftNote(id, btnEl) {
  if (btnEl) btnEl.disabled = true;
  const closedInfo = `${PULS.signature()} (${PULS.fmtDateTime()})`;
  await sb.from('shift_notes').update({ status: 'Закрыто', closed_by: closedInfo }).eq('id', id);
  loadShiftNotes();
}

/* Мгновенное обновление заметок смены у всех пользователей через Realtime */
window.ensureSupabaseReady().then(() => {
  sb.channel('notes-watch')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'shift_notes' }, () => {
      if (PULS.user) loadShiftNotes();
    })
    .subscribe();
});
