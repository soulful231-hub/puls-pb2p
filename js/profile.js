let shiftNotesCache = [];

async function renderMyProfile() {
  const u = PULS.user;
  if (!u) return;
  const box = document.getElementById('my-dashboard-body');
  if (!box) return;

  const now = new Date();
  const todayDay = now.getDate();
  const monthNames = ['ЯНВАРЬ','ФЕВРАЛЬ','МАРТ','АПРЕЛЬ','МАЙ','ИЮНЬ','ИЮЛЬ','АВГУСТ','СЕНТЯБРЬ','ОКТЯБРЬ','НОЯБРЬ','ДЕКАБРЬ'];
  const monthBadge = monthNames[now.getMonth()];
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  let sheetTitle = 'не привязан';
  let mySheetId = '';
  let days = {};
  let foundRow = false;

  try {
    const { data: rows } = await sb.from('schedule_rows').select('*, schedule_sheets(id, title, is_senior, days_count)');
    const myRow = (rows || []).find(r =>
      r.emp_badge !== 'DIVIDER' && (
        (r.emp_badge && r.emp_badge === u.badge) ||
        (r.emp_name && r.emp_name.toLowerCase() === u.name.toLowerCase())
      )
    );
    if (myRow) {
      foundRow = true;
      mySheetId = myRow.sheet_id || (myRow.schedule_sheets && myRow.schedule_sheets.id) || '';
      sheetTitle = myRow.schedule_sheets ? myRow.schedule_sheets.title : 'График';
      const rawPhone = String(myRow.phone || '').trim().toUpperCase();
      const shiftCodes = ['Д', 'Н', 'В', 'Б', 'П'];
      const isShiftedSenior = Boolean(myRow.schedule_sheets && myRow.schedule_sheets.is_senior && shiftCodes.includes(rawPhone));
      days = Object.assign({}, myRow.days || {});
      if (isShiftedSenior) {
        const totalD = (myRow.schedule_sheets && myRow.schedule_sheets.days_count) || 31;
        for (let d = totalD; d >= 2; d--) days[d] = days[d - 1] || '';
        days[1] = rawPhone;
      }
    }
  } catch (e) {}

  let myTrucksToday = 0;
  let myPalletsToday = 0;
  try {
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const { data: tLogs } = await sb.from('trucks_log')
      .select('trucks_count, pallets_count, actor, created_at')
      .gte('created_at', startOfDay);
    (tLogs || []).forEach(t => {
      const act = String(t.actor || '');
      const byBadge = u.badge && act.includes(u.badge);
      const byName = u.name && act.toLowerCase().includes(u.name.toLowerCase());
      if (byBadge || byName) {
        myTrucksToday += Number(t.trucks_count) || 1;
        myPalletsToday += Number(t.pallets_count) || 0;
      }
    });
  } catch (e) {}

  const shiftMap = {
    'Д': { label: 'День (Д)',       bg: '#4a3d14', fg: '#ffd966', bd: '#6e5a1d' },
    'Н': { label: 'Ночь (Н)',       bg: '#1c334d', fg: '#9fc5e8', bd: '#2a4d73' },
    'В': { label: 'Выходной (В)',   bg: '#1f3827', fg: '#9cd6ae', bd: '#2e543a' },
    'Б': { label: 'Больничный (Б)', bg: '#472525', fg: '#f4b8b8', bd: '#6b3636' },
    'П': { label: 'Пропуск (П)',    bg: '#4f1d1d', fg: '#ff9b9b', bd: '#782b2b' }
  };

  const badgeHtml = (code) => {
    const m = shiftMap[code];
    return m
      ? `<span style="display:inline-block;background:${m.bg};color:${m.fg};border:1px solid ${m.bd};padding:3px 10px;border-radius:7px;font-weight:800;font-size:13px;">${m.label}</span>`
      : '<span style="color:#8b93a7;font-weight:700;">Не задано</span>';
  };

  const codeToday = String(days[todayDay] || '').toUpperCase();
  const tomorrowDay = todayDay < daysInMonth ? todayDay + 1 : 1;
  const codeTomorrow = todayDay < daysInMonth ? String(days[todayDay + 1] || '').toUpperCase() : '';

  let cntD = 0, cntN = 0, cntV = 0;
  Object.values(days).forEach(v => {
    const c = String(v || '').toUpperCase();
    if (c === 'Д') cntD++;
    else if (c === 'Н') cntN++;
    else if (c === 'В') cntV++;
  });
  const totalWorkShifts = cntD + cntN;

  const startDay = Math.max(1, Math.min(todayDay, daysInMonth - 5));
  const endDay = Math.min(daysInMonth, startDay + 5);
  let upcomingHtml = '';
  for (let d = startDay; d <= endDay; d++) {
    const c = String(days[d] || '').toUpperCase();
    const m = shiftMap[c];
    const isToday = d === todayDay;
    const cellBg = m ? m.bg : '#181e2c';
    const cellFg = m ? m.fg : '#8b93a7';
    const borderStyle = isToday
      ? 'border:2px solid #7c5cff; box-shadow:0 0 12px rgba(124,92,255,0.28);'
      : `border:1px solid ${m ? m.bd : '#2c3242'};`;
    upcomingHtml += `
      <div style="flex:1; min-width:56px; background:${cellBg}; ${borderStyle} border-radius:10px; padding:8px 6px; text-align:center;">
        <div style="font-size:11px; color:${isToday ? '#c9d6ff' : '#8b93a7'}; font-weight:${isToday ? '800' : '600'};">${d}</div>
        <div style="font-size:16px; font-weight:800; color:${cellFg}; margin-top:3px;">${c || '—'}</div>
      </div>`;
  }

  const canTrucks = PULS.hasPerm('view_trucks');
  const canSched = PULS.hasPerm('view_sched') && foundRow;

  box.innerHTML = `
    <div class="panel">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:10px; margin-bottom:16px;">
        <div>
          <div style="font-size:21px; font-weight:800; color:#fff;">${PULS.esc(u.name)}</div>
          <div style="font-size:13px; color:#8b93a7; margin-top:3px;">
            ID: <b style="color:#c9d6ff;">${PULS.esc(u.badge)}</b> · Роль: <b style="color:#6fa8ff;">${PULS.esc(u.role)}</b> · График: <b style="color:#4ecdc4;">${PULS.esc(sheetTitle)}</b>
          </div>
        </div>
        <div style="background:#1b2132; border:1px solid #353f59; color:#c9d6ff; font-size:12px; font-weight:800; padding:5px 12px; border-radius:8px; letter-spacing:0.6px;">
          ${monthBadge}
        </div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:10px; margin-bottom:16px;">
        <div style="background:#181e2c; border:1px solid #2c3242; border-radius:11px; padding:12px 14px;">
          <div style="font-size:11px; color:#8b93a7; font-weight:700;">СЕГОДНЯ (${todayDay} ЧИСЛО)</div>
          <div style="margin-top:8px;">${badgeHtml(codeToday)}</div>
        </div>
        <div style="background:#181e2c; border:1px solid #2c3242; border-radius:11px; padding:12px 14px;">
          <div style="font-size:11px; color:#8b93a7; font-weight:700;">ЗАВТРА (${tomorrowDay} ЧИСЛО)</div>
          <div style="margin-top:8px;">${badgeHtml(codeTomorrow)}</div>
        </div>
        <div style="background:#181e2c; border:1px solid #2c3242; border-radius:11px; padding:12px 14px;">
          <div style="font-size:11px; color:#8b93a7; font-weight:700;">СМЕН ЗА МЕСЯЦ</div>
          <div style="font-size:20px; font-weight:800; color:#fff; margin-top:4px;">${totalWorkShifts}</div>
          <div style="font-size:11px; color:#8b93a7; margin-top:2px;">Д: <b style="color:#ffd966;">${cntD}</b> · Н: <b style="color:#9fc5e8;">${cntN}</b> · В: <b style="color:#9cd6ae;">${cntV}</b></div>
        </div>
        <div style="background:#181e2c; border:1px solid #2c3242; border-radius:11px; padding:12px 14px;">
          <div style="font-size:11px; color:#8b93a7; font-weight:700;">ПРИЁМКА ТС СЕГОДНЯ</div>
          <div style="font-size:20px; font-weight:800; color:#4ecdc4; margin-top:4px;">${myTrucksToday}</div>
          <div style="font-size:11px; color:#8b93a7; margin-top:2px;">Паллет принято: <b style="color:#fff;">${myPalletsToday}</b></div>
        </div>
      </div>

      ${foundRow ? `
        <div style="margin-bottom:14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
            <div style="font-size:13px; font-weight:700; color:#fff;">Ближайшие дни по графику</div>
            <div style="font-size:11px; color:#8b93a7;">Фиолетовая рамка — сегодня</div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">${upcomingHtml}</div>
        </div>
      ` : ''}

      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        ${canTrucks ? `<button class="btn-add" onclick="showView('trucks')">🚛 Приёмка ТС</button>` : ''}
        ${canSched ? `<button class="btn-refresh" style="border-color:#7c5cff; color:#c9d6ff;" onclick="openMyScheduleRow('${mySheetId}')">🎯 Найти меня в графике</button>` : ''}
      </div>
    </div>
  `;
  loadShiftNotes();
}

function openMyScheduleRow(sheetId) {
  if (sheetId) activeSchedId = sheetId;
  schedHighlightToday = true;
  showView('sched');
  setTimeout(() => {
    const row = document.querySelector('#sched-table-wrap tr[data-isme="1"]');
    if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 450);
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
