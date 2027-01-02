let adminUsersCache = [];
let editingOrigBadge = null;

const PERM_GROUPS = [
  {
    id: 'sched',
    title: '📋 Графики',
    items: [
      { key: 'view_sched',         label: 'Просмотр графиков кладовщиков' },
      { key: 'edit_sched_shifts',  label: 'Выставление и изменение смен в графиках кладовщиков' },
      { key: 'edit_sched_staff',   label: 'Добавление, согласование и очистка персонала в графиках кладовщиков' },
      { key: 'view_senior_sched',  label: 'Просмотр «Графика старших»' },
      { key: 'edit_senior_shifts', label: 'Выставление и изменение смен в «Графике старших»' },
      { key: 'edit_senior_staff',  label: 'Добавление, согласование и очистка персонала в «Графике старших»' }
    ]
  },
  {
    id: 'trucks',
    title: '🚛 Приёмка ТС',
    items: [
      { key: 'view_trucks',   label: 'Просмотр раздела и запись принятых ТС' },
      { key: 'manage_trucks', label: 'Добавление, удаление и редактирование видов ТС' }
    ]
  },
  {
    id: 'reports',
    title: '📊 Отчёты',
    items: [
      { key: 'view_reports',  label: 'Доступ к модулю «Отчёты»' },
      { key: 'rep_occupancy', label: 'Отчёт: Заполненность ПБ2П' },
      { key: 'rep_analytics', label: 'Отчёт: Графики и выработка' },
      { key: 'rep_shift',     label: 'Отчёт: Отчёт по смене' },
      { key: 'rep_trucks',    label: 'Отчёт: Отчёт по ТС' }
    ]
  },
  {
    id: 'barcode',
    title: '🏷 Инфо по баркоду',
    items: [
      { key: 'view_barcode', label: 'Просмотр раздела, поиск и оклейка баркодов' },
      { key: 'bc_history',   label: 'Просмотр истории действий из журнала' },
      { key: 'undo_barcode', label: 'Отмена / возврат последних действий из истории' }
    ]
  },
  {
    id: 'import',
    title: '📥 Загрузить выгрузку',
    items: [
      { key: 'view_import', label: 'Просмотр и загрузка файлов выгрузки (Excel / CSV)' }
    ]
  },
  {
    id: 'game',
    title: '🎮 Складской перерыв',
    items: [
      { key: 'view_game', label: 'Доступ к играм и таблице рекордов на перерыве' }
    ]
  }
];

const permGroupOpenState = { sched: true, trucks: false, reports: false, barcode: false, import: false, game: true };

function renderAdminModule() {
  const root = document.getElementById('view-roles');
  if (!root) return;

  root.innerHTML = `
    <div class="floor-tabs" id="app-admin-tabs">
      <button class="floor-tab active" data-atab="users" onclick="switchAdminTab('users')">👥 Сотрудники и роли</button>
      <button class="floor-tab" data-atab="perms" onclick="switchAdminTab('perms')">🔐 Доступы по ролям</button>
      <button class="floor-tab" data-atab="system" onclick="switchAdminTab('system')">🛠️ Система и сессии</button>
    </div>

    <div id="atab-users">
      <div class="bar">
        <input class="search-input" id="admin-users-search" placeholder="Поиск по ФИО, бейджу или роли…" oninput="renderAdminUsersList()">
        <button class="btn-add" onclick="openAdminUserModal(null)">➕ Выдать доступ</button>
      </div>
      <div id="admin-users-list"><div class="empty">Загрузка списка сотрудников…</div></div>
    </div>

    <div id="atab-perms" style="display:none">
      <div class="panel">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
          <div>
            <div style="font-size:16px; font-weight:700; color:#fff;">🔐 Настройка возможностей для каждой роли</div>
            <div style="font-size:12px; color:#8b93a7; margin-top:2px;">У роли <b>Создатель</b> всегда полный доступ. Можно создавать свои роли.</div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button class="btn-refresh" style="border-color:#4ecdc4; color:#4ecdc4; font-weight:700;" onclick="createCustomRole()">➕ Новая роль</button>
            <button class="btn-add" id="btn-save-perms" onclick="saveAdminPermissions()">💾 Сохранить права</button>
          </div>
        </div>
        <div id="perms-matrix-box"></div>
      </div>
    </div>

    <div id="atab-system" style="display:none">
      <div class="panel" style="max-width:560px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:10px;">
          <div style="font-size:16px; font-weight:700; color:#fff;">🚧 Режим настройки приложения</div>
          <button type="button" onclick="toggleSysHint('sys-hint-maint')" title="Показать пояснение"
                  style="width:26px; height:26px; border-radius:50%; border:1.5px solid #fff; background:transparent; color:#fff; font-weight:800; font-size:14px; cursor:pointer;">!</button>
        </div>
        <div id="sys-hint-maint" class="banner" style="display:none; background:#12151c; border:1px solid #2c3242; color:#8b93a7; margin-bottom:12px;">
          При включении этого режима все активные сотрудники (кроме Создателя) будут мгновенно разлогинены, а на экране входа появится сообщение о проведении настроек.
        </div>
        <div id="maint-status-banner" style="margin-bottom:12px;"></div>
        <input id="maint-msg-input" class="search-input" style="width:100%; margin-bottom:12px;" placeholder="Ведётся настройка приложения. Вход временно приостановлен.">
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button class="btn-danger" style="font-weight:700;" onclick="setMaintenanceMode(true)">🚧 Включить режим настройки</button>
          <button class="btn-add" style="background:#2ecc71; color:#0a0e1a; font-weight:700;" onclick="setMaintenanceMode(false)">✅ Разрешить всем входы</button>
        </div>
      </div>

      <div class="panel" style="max-width:560px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:10px;">
          <div style="font-size:16px; font-weight:700; color:#fff;">🚫 Принудительный выход всех аккаунтов</div>
          <button type="button" onclick="toggleSysHint('sys-hint-kick')" title="Показать пояснение"
                  style="width:26px; height:26px; border-radius:50%; border:1.5px solid #fff; background:transparent; color:#fff; font-weight:800; font-size:14px; cursor:pointer;">!</button>
        </div>
        <div id="sys-hint-kick" class="banner" style="display:none; background:#12151c; border:1px solid #2c3242; color:#8b93a7; margin-bottom:12px;">
          Мгновенно завершает сеансы у всех сотрудников на всех устройствах (кроме вас). Вход остаётся открытым.
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button class="btn-add" id="btn-release-upd" style="background:linear-gradient(90deg, #7c5cff, #4ecdc4); color:#0a0e1a; font-weight:800;" onclick="publishAppUpdate()">🚀 Выпустить обновление (сбросить кэш)</button>
          <button class="btn-danger" id="btn-kick-all" style="font-weight:700;" onclick="kickAllUsersRealtime()">🚫 Выкинуть всех из аккаунтов</button>
          <button class="btn-refresh" style="border-color:#ffd966; color:#ffd966; font-weight:700;" onclick="resetAllGameScores()">🏆 Сбросить рекорды игр</button>
        </div>
      </div>
    </div>

    <div class="modal-overlay" id="admin-user-modal" onclick="if(event.target===this) closeAdminUserModal()">
      <div class="modal">
        <div class="modal-title" id="au-modal-title">➕ Выдать доступ</div>
        <input id="au-badge" placeholder="Бейдж (ID сотрудника)">
        <input id="au-pin" placeholder="PIN для входа (по умолчанию = бейдж)">
        <input id="au-name" placeholder="ФИО сотрудника">
        <select id="au-role">
          <option value="Кладовщик">Кладовщик</option>
          <option value="Старший">Старший</option>
          <option value="Руководитель">Руководитель</option>
          <option value="Создатель">Создатель</option>
        </select>
        <button class="btn-add" id="au-save-btn" onclick="saveAdminUser()">✓ Сохранить</button>
        <button class="btn-refresh" style="width:100%;" onclick="closeAdminUserModal()">Отмена</button>
        <span class="modal-close" onclick="closeAdminUserModal()">✕</span>
      </div>
    </div>
  `;

  loadAdminUsers();
  renderPermsMatrix();
  renderSystemTab();
}

function switchAdminTab(tab) {
  document.querySelectorAll('#app-admin-tabs .floor-tab').forEach(b => b.classList.toggle('active', b.dataset.atab === tab));
  document.getElementById('atab-users').style.display  = tab === 'users'  ? '' : 'none';
  document.getElementById('atab-perms').style.display  = tab === 'perms'  ? '' : 'none';
  document.getElementById('atab-system').style.display = tab === 'system' ? '' : 'none';
  if (tab === 'perms') renderPermsMatrix();
  if (tab === 'system') renderSystemTab();
}

function toggleSysHint(id) {
  const el = document.getElementById(id);
  if (el) el.style.display = el.style.display === 'none' ? '' : 'none';
}

async function loadAdminUsers() {
  const { data } = await sb.from('employees').select('*').order('full_name');
  adminUsersCache = data || [];
  renderAdminUsersList();
}

function renderAdminUsersList() {
  const box = document.getElementById('admin-users-list');
  if (!box) return;
  const q = (document.getElementById('admin-users-search').value || '').trim().toLowerCase();
  const list = adminUsersCache.filter(u => !q || `${u.full_name} ${u.badge} ${u.role}`.toLowerCase().includes(q));

  if (!list.length) { box.innerHTML = '<div class="empty">Сотрудники не найдены</div>'; return; }

  box.innerHTML = list.map(u => {
    const roleColor = u.role === 'Создатель' ? '#f1c40f' : u.role === 'Руководитель' ? '#6fa8ff' : u.role === 'Старший' ? '#2ecc71' : '#8b93a7';
    const isProtected = u.role === 'Создатель' || (PULS.user && PULS.user.badge === u.badge);
    return `
      <div class="card">
        <div>
          <div class="art">ID / Бейдж: <b style="color:#fff;">${PULS.esc(u.badge)}</b> · PIN: <span style="color:#6fa8ff;">${PULS.esc(u.pin)}</span></div>
          <div class="name">${PULS.esc(u.full_name)}</div>
          <div style="font-size:13px; font-weight:700; color:${roleColor};">Роль: ${PULS.esc(u.role)}</div>
        </div>
        <div class="qty">
          <button class="btn-refresh" onclick="openAdminUserModal('${PULS.esc(u.badge)}')">✏️ Изменить</button>
          ${isProtected ? '' : `<button class="btn-danger" style="padding:8px 12px;" onclick="deleteAdminUser('${PULS.esc(u.badge)}', '${PULS.esc(u.full_name)}')">🗑️</button>`}
        </div>
      </div>
    `;
  }).join('');
}

function getAllDefinedRoles() {
  const base = ['Кладовщик', 'Старший', 'Руководитель'];
  const cfgRoles = (PULS.appConfig && PULS.appConfig.roles) ? Object.keys(PULS.appConfig.roles) : [];
  const merged = base.slice();
  cfgRoles.forEach(r => {
    if (r && r !== 'Создатель' && !merged.includes(r)) merged.push(r);
  });
  return merged;
}

function openAdminUserModal(badge) {
  editingOrigBadge = badge || null;
  const found = badge ? adminUsersCache.find(u => u.badge === badge) : null;
  const roleSel = document.getElementById('au-role');
  if (roleSel) {
    const roles = getAllDefinedRoles().concat(['Создатель']);
    roleSel.innerHTML = roles.map(r => `<option value="${PULS.esc(r)}">${PULS.esc(r)}</option>`).join('');
  }
  document.getElementById('au-modal-title').textContent = found ? '✏️ Редактировать доступ' : '➕ Выдать доступ';
  document.getElementById('au-badge').value = found ? found.badge : '';
  document.getElementById('au-pin').value   = found ? found.pin : '';
  document.getElementById('au-name').value  = found ? found.full_name : '';
  document.getElementById('au-role').value  = found ? found.role : 'Кладовщик';
  document.getElementById('admin-user-modal').classList.add('show');
}
function closeAdminUserModal() {
  document.getElementById('admin-user-modal').classList.remove('show');
}

async function saveAdminUser() {
  const badge = document.getElementById('au-badge').value.trim();
  const pin   = document.getElementById('au-pin').value.trim() || badge;
  const name  = document.getElementById('au-name').value.trim();
  const role  = document.getElementById('au-role').value;
  if (!badge || !name) { alert('Заполните бейдж и ФИО'); return; }

  if (editingOrigBadge && editingOrigBadge !== badge) {
    await sb.from('employees').delete().eq('badge', editingOrigBadge);
  }
  await sb.from('employees').upsert({ badge, pin, full_name: name, role });
  closeAdminUserModal();
  loadAdminUsers();
}

async function deleteAdminUser(badge, name) {
  if (!confirm('Удалить доступ для «' + name + '»?')) return;
  await sb.from('employees').delete().eq('badge', badge);
  loadAdminUsers();
}

function renderPermsMatrix() {
  const box = document.getElementById('perms-matrix-box');
  if (!box) return;
  if (!PULS.appConfig) PULS.appConfig = { maintenanceMode: false, maintenanceMsg: '', roles: JSON.parse(JSON.stringify(PULS.DEFAULT_PERMS)) };
  if (!PULS.appConfig.roles) PULS.appConfig.roles = JSON.parse(JSON.stringify(PULS.DEFAULT_PERMS));

  const baseRoles = ['Кладовщик', 'Старший', 'Руководитель'];
  const rolesList = getAllDefinedRoles();
  rolesList.forEach(r => {
    if (!PULS.appConfig.roles[r]) PULS.appConfig.roles[r] = JSON.parse(JSON.stringify(PULS.DEFAULT_PERMS['Кладовщик']));
  });

  let html = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Модуль / Действие</th>' +
    rolesList.map(r => {
      const isCustom = !baseRoles.includes(r);
      const delBtn = isCustom
        ? ` <button type="button" title="Удалить роль" onclick="deleteCustomRole('${PULS.esc(r)}')" style="background:none;border:none;color:#ff7875;font-weight:800;cursor:pointer;padding:0 3px;">✕</button>`
        : '';
      return `<th style="text-align:center;">${PULS.esc(r)}${delBtn}</th>`;
    }).join('') + '</tr></thead><tbody>';

  PERM_GROUPS.forEach(grp => {
    const isOpen = Boolean(permGroupOpenState[grp.id]);
    html += `<tr onclick="permGroupOpenState['${grp.id}']=!permGroupOpenState['${grp.id}']; renderPermsMatrix();" style="cursor:pointer;">
      <td colspan="${rolesList.length + 1}" style="background:#151a28; color:#e8eaf0; font-weight:800;">
        <span style="color:#7c5cff;">${isOpen ? '▼' : '▶'}</span> ${PULS.esc(grp.title)} <span style="font-size:11px; color:#8b93a7;">(${grp.items.length})</span>
      </td></tr>`;
    if (isOpen) {
      grp.items.forEach(it => {
        html += `<tr><td style="padding-left:26px;">${PULS.esc(it.label)}</td>`;
        rolesList.forEach(r => {
          const val = Boolean(PULS.appConfig.roles[r] && PULS.appConfig.roles[r][it.key]);
          html += `<td style="text-align:center;"><input type="checkbox" style="width:18px;height:18px;accent-color:#7c5cff;cursor:pointer;" ${val ? 'checked' : ''} onchange="PULS.appConfig.roles['${r}']['${it.key}']=this.checked"></td>`;
        });
        html += '</tr>';
      });
    }
  });
  box.innerHTML = html + '</tbody></table></div>';
}

function createCustomRole() {
  const name = prompt('Введите название новой роли (например: Бригадир или Оператор ТСД):');
  if (!name) return;
  const clean = name.trim();
  if (!clean || clean === 'Создатель') return;
  if (!PULS.appConfig) PULS.appConfig = { maintenanceMode: false, maintenanceMsg: '', roles: JSON.parse(JSON.stringify(PULS.DEFAULT_PERMS)) };
  if (!PULS.appConfig.roles) PULS.appConfig.roles = JSON.parse(JSON.stringify(PULS.DEFAULT_PERMS));
  if (PULS.appConfig.roles[clean]) { alert('Такая роль уже существует'); return; }

  PULS.appConfig.roles[clean] = JSON.parse(JSON.stringify(PULS.DEFAULT_PERMS['Кладовщик']));
  renderPermsMatrix();
}

function deleteCustomRole(roleName) {
  if (!confirm(`Удалить роль «${roleName}» из матрицы прав? Не забудьте нажать «💾 Сохранить права».`)) return;
  if (PULS.appConfig && PULS.appConfig.roles) {
    delete PULS.appConfig.roles[roleName];
    renderPermsMatrix();
  }
}

async function saveAdminPermissions() {
  const btn = document.getElementById('btn-save-perms');
  btn.disabled = true;
  const { error } = await sb.from('app_settings').upsert({ key: 'CONFIG_JSON', value: PULS.appConfig, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  btn.disabled = false;
  if (error) { alert('Ошибка сохранения: ' + error.message); return; }
  alert('✅ Матрица доступов сохранена и применена ко всем сотрудникам!');
}

function renderSystemTab() {
  const banner = document.getElementById('maint-status-banner');
  const inp = document.getElementById('maint-msg-input');
  const isMaint = Boolean(PULS.appConfig && PULS.appConfig.maintenanceMode);
  if (inp && !inp.value) inp.value = (PULS.appConfig && PULS.appConfig.maintenanceMsg) || 'Ведётся настройка приложения. Вход временно приостановлен.';
  if (banner) {
    banner.innerHTML = isMaint
      ? '<div class="banner warn" style="font-weight:700;">🚧 РЕЖИМ НАСТРОЙКИ ВКЛЮЧЁН — вход закрыт для всех, кроме Создателя.</div>'
      : '<div class="banner ok">✅ Штатный режим — вход разрешён всем сотрудникам.</div>';
  }
}

async function setMaintenanceMode(enable) {
  const msg = document.getElementById('maint-msg-input').value.trim() || 'Ведётся настройка приложения. Вход временно приостановлен.';
  if (!confirm(enable ? 'Включить режим настройки и выкинуть всех из аккаунтов?' : 'Разрешить всем сотрудникам вход в приложение?')) return;
  if (!PULS.appConfig) PULS.appConfig = { roles: JSON.parse(JSON.stringify(PULS.DEFAULT_PERMS)) };
  PULS.appConfig.maintenanceMode = Boolean(enable);
  PULS.appConfig.maintenanceMsg = msg;
  const { error } = await sb.from('app_settings').upsert({ key: 'CONFIG_JSON', value: PULS.appConfig, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) { alert('Ошибка сохранения: ' + error.message); return; }
  renderSystemTab();
  alert(enable ? '🚧 Режим настройки включён!' : '✅ Вход разрешён всем сотрудникам!');
}

async function kickAllUsersRealtime() {
  if (!confirm('Мгновенно завершить сеансы у ВСЕХ сотрудников (кроме Создателя)?')) return;
  const { data: list } = await sb.from('employees').select('badge, role, session_ver');
  for (const emp of (list || [])) {
    if (emp.role !== 'Создатель' && emp.badge !== PULS.user.badge) {
      await sb.from('employees').update({ session_ver: (Number(emp.session_ver) || 1) + 1 }).eq('badge', emp.badge);
    }
  }
  alert('✅ Все сотрудники мгновенно вышли из аккаунтов!');
}

async function resetAllGameScores() {
  if (!confirm('Очистить все рекорды в «🎮 Складской перерыв» по всем 9 играм?')) return;
  const emptyScores = { memory: [], catcher: [], g2048: [], sapper: [], blackjack: [], dice: [], simon: [], battleship: [], gomoku: [] };
  await sb.from('app_settings').upsert({ key: 'GAME_SCORES_JSON', value: emptyScores, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  alert('✅ Таблица рекордов игр очищена!');
}

async function publishAppUpdate() {
  if (!confirm('Выпустить обновление и автоматически перезагрузить страницу у всех сотрудников (без выхода из аккаунта)?')) return;
  const btn = document.getElementById('btn-release-upd');
  if (btn) { btn.disabled = true; btn.textContent = 'Выпуск обновления…'; }

  if (!PULS.appConfig) PULS.appConfig = { roles: JSON.parse(JSON.stringify(PULS.DEFAULT_PERMS)) };
  const newVer = String(Date.now());
  PULS.appConfig.appVersion = newVer;

  await sb.from('app_settings').upsert({ key: 'CONFIG_JSON', value: PULS.appConfig, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  localStorage.setItem('puls_app_ver', newVer);

  const url = new URL(window.location.href);
  url.searchParams.set('_v', newVer);
  window.location.replace(url.toString());
}
