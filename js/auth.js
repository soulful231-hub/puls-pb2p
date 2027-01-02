const USER_LS_KEY = 'puls_v2_user';

function toggleDrawer() {
  document.getElementById('drawer').classList.toggle('open');
  document.getElementById('overlay').classList.toggle('show');
}
function closeDrawer() {
  document.getElementById('drawer').classList.remove('open');
  document.getElementById('overlay').classList.remove('show');
}

function toggleProfileMenu(e) {
  if (e) e.stopPropagation();
  document.getElementById('user-profile-menu').classList.toggle('show');
}
function closeProfileMenu() {
  document.getElementById('user-profile-menu').classList.remove('show');
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('#user-profile-wrap')) closeProfileMenu();
});

function showView(name) {
  const isSenior = PULS.isSeniorOrAbove();
  const permByView = {
    sched: 'view_sched', trucks: 'view_trucks',
    reports: 'view_reports', barcode: 'view_barcode', import: 'view_import', game: 'view_game'
  };
  if (name === 'roles' && !(PULS.user && PULS.user.role === 'Создатель')) {
    name = isSenior ? 'welcome' : 'my';
  }
  if (permByView[name] && !PULS.hasPerm(permByView[name])) {
    name = isSenior ? 'welcome' : 'my';
  }

  closeProfileMenu();
  closeDrawer();

  ['welcome','my','sched','trucks','reports','barcode','import','game','roles'].forEach(v => {
    const el = document.getElementById('view-' + v);
    if (el) el.style.display = v === name ? '' : 'none';
    const nav = document.getElementById('nav-' + v);
    if (nav) nav.classList.toggle('active', v === name);
  });

  const titles = {
    welcome: 'ПУЛЬС · ПБ2П', my: 'Мой профиль',
    sched: 'Графики сотрудников', trucks: 'Приёмка ТС', reports: 'Отчёты ПБ2П',
    barcode: 'Инфо по баркоду', import: 'Загрузить выгрузку', game: 'Складской перерыв', roles: 'Управление приложением'
  };
  document.getElementById('page-title').textContent = titles[name] || 'ПУЛЬС';

  if (name === 'my' && typeof renderMyProfile === 'function') renderMyProfile();
  if (name === 'roles' && typeof renderAdminModule === 'function') renderAdminModule();
  if (name === 'trucks' && typeof renderTrucksModule === 'function') renderTrucksModule();
  if (name === 'sched' && typeof renderSchedulesModule === 'function') renderSchedulesModule();
  if (name === 'reports' && typeof renderReportsModule === 'function') renderReportsModule();
  if (name === 'barcode' && typeof renderBarcodeModule === 'function') renderBarcodeModule();
  if (name === 'import' && typeof renderImportModule === 'function') renderImportModule();
  if (name === 'game' && typeof renderGameModule === 'function') renderGameModule();
}

function checkAndApplyAppVersion(cfg) {
  if (!cfg || !cfg.appVersion) return false;
  const remoteVer = String(cfg.appVersion);
  const localVer = localStorage.getItem('puls_app_ver');
  if (!localVer) {
    localStorage.setItem('puls_app_ver', remoteVer);
    return false;
  }
  if (localVer !== remoteVer) {
    localStorage.setItem('puls_app_ver', remoteVer);
    const url = new URL(window.location.href);
    url.searchParams.set('_v', remoteVer);
    window.location.replace(url.toString());
    return true;
  }
  return false;
}

async function fetchAppConfig() {
  const { data } = await sb.from('app_settings').select('value').eq('key', 'CONFIG_JSON').maybeSingle();
  if (data && data.value) {
    PULS.appConfig = data.value;
    checkAndApplyAppVersion(PULS.appConfig);
  }
  return PULS.appConfig || {};
}

function showLoginScreen(maintText) {
  const scr = document.getElementById('login-screen');
  const inp = document.getElementById('login-code-input');
  const err = document.getElementById('login-error-msg');
  const mBanner = document.getElementById('login-maint-banner');
  inp.value = '';
  err.textContent = '';

  if (maintText) {
    mBanner.style.display = '';
    mBanner.textContent = maintText;
  } else {
    mBanner.style.display = 'none';
    fetchAppConfig().then(cfg => {
      if (cfg && cfg.maintenanceMode && scr.classList.contains('show')) {
        mBanner.style.display = '';
        mBanner.textContent = '🛠️ ' + (cfg.maintenanceMsg || 'Ведётся настройка приложения. Вход временно приостановлен.');
      }
    });
  }
  scr.classList.add('show');
  setTimeout(() => inp.focus(), 60);
}

async function submitLoginCode() {
  const inp = document.getElementById('login-code-input');
  const err = document.getElementById('login-error-msg');
  const btn = document.getElementById('login-submit-btn');
  const code = inp.value.trim();
  if (!code) { err.textContent = 'Введите бейдж или PIN-код'; return; }

  err.textContent = '';
  btn.disabled = true;
  btn.textContent = 'Проверка…';

  try {
    await window.ensureSupabaseReady();
    const cfg = await fetchAppConfig().catch(() => ({}));
    const { data: emp, error } = await sb.from('employees').select('*').eq('pin', code).maybeSingle();
    btn.disabled = false;
    btn.textContent = 'Войти';

    if (error || !emp) {
      err.textContent = 'Неверный бейдж или PIN-код';
      inp.select();
      return;
    }

    if (cfg && cfg.maintenanceMode && emp.role !== 'Создатель') {
      const mBanner = document.getElementById('login-maint-banner');
      mBanner.style.display = '';
      mBanner.textContent = '🛠️ ' + (cfg.maintenanceMsg || 'Ведётся настройка приложения. Вход временно приостановлен.');
      return;
    }

    PULS.user = {
      badge: emp.badge,
      name: emp.full_name,
      role: emp.role,
      sessionVer: emp.session_ver
    };
    localStorage.setItem(USER_LS_KEY, JSON.stringify(PULS.user));
    document.getElementById('login-screen').classList.remove('show');
    applyPermissionsUI(false);
  } catch (e) {
    btn.disabled = false;
    btn.textContent = 'Войти';
    err.textContent = 'Ошибка подключения к базе';
  }
}

function applyPermissionsUI(silent) {
  const u = PULS.user;
  if (!u) return;
  const topbar = document.getElementById('app-topbar');
  if (topbar) topbar.style.display = 'flex';
  const isSenior = PULS.isSeniorOrAbove();
  const isCreator = u.role === 'Создатель';

  const icon = isCreator ? ' 👑' : u.role === 'Руководитель' ? ' ◆' : isSenior ? ' ★' : '';
  document.getElementById('user-badge-text').textContent = u.name + icon;
  document.getElementById('user-badge-btn').style.borderColor = isCreator ? '#f1c40f' : u.role === 'Руководитель' ? '#6fa8ff' : isSenior ? '#2ecc71' : '#7c5cff';

  const navSched = document.getElementById('nav-sched');
  if (navSched) navSched.style.display = PULS.hasPerm('view_sched') ? '' : 'none';
  document.getElementById('nav-trucks').style.display  = PULS.hasPerm('view_trucks') ? '' : 'none';
  document.getElementById('nav-reports').style.display = PULS.hasPerm('view_reports') ? '' : 'none';
  document.getElementById('nav-barcode').style.display = PULS.hasPerm('view_barcode') ? '' : 'none';
  document.getElementById('nav-import').style.display  = PULS.hasPerm('view_import') ? '' : 'none';
  const navGame = document.getElementById('nav-game');
  if (navGame) navGame.style.display = PULS.hasPerm('view_game') ? '' : 'none';
  const navRoles = document.getElementById('nav-roles');
  if (navRoles) navRoles.style.display = isCreator ? '' : 'none';

  if (!silent) {
    if (typeof loadShiftNotes === 'function') loadShiftNotes();
    showView(isSenior ? 'welcome' : 'my');
  }
}

function forceLocalLogout(msg, isMaint) {
  PULS.user = null;
  localStorage.removeItem(USER_LS_KEY);
  const topbar = document.getElementById('app-topbar');
  if (topbar) topbar.style.display = 'none';
  if (typeof stopCatcherLoop === 'function') stopCatcherLoop();
  closeProfileMenu();
  closeDrawer();
  showLoginScreen(isMaint ? msg : '');
  if (msg && !isMaint) document.getElementById('login-error-msg').textContent = msg;
}

function logoutCurrentUser() {
  if (!confirm('Выйти из профиля «' + (PULS.user && PULS.user.name) + '»?')) return;
  forceLocalLogout('');
}

async function logoutAllDevices() {
  const u = PULS.user;
  if (!u || !u.badge) return;
  if (!confirm('Завершить сеанс «' + u.name + '» на ВСЕХ устройствах одновременно?')) return;

  const nextVer = (Number(u.sessionVer) || 1) + 1;
  await sb.from('employees').update({ session_ver: nextVer }).eq('badge', u.badge);
  forceLocalLogout('Сеанс завершён на всех устройствах.');
}

function openChangePinModal() {
  document.getElementById('pin-old-input').value = '';
  document.getElementById('pin-new-input').value = '';
  document.getElementById('pin-confirm-input').value = '';
  document.getElementById('pin-change-err').textContent = '';
  document.getElementById('pin-change-overlay').classList.add('show');
}
function closeChangePinModal() {
  document.getElementById('pin-change-overlay').classList.remove('show');
}

async function submitChangePin() {
  const oldP = document.getElementById('pin-old-input').value.trim();
  const newP = document.getElementById('pin-new-input').value.trim();
  const cnfP = document.getElementById('pin-confirm-input').value.trim();
  const err = document.getElementById('pin-change-err');
  err.textContent = '';

  if (!oldP || !newP || !cnfP) { err.textContent = 'Заполните все поля'; return; }
  if (newP.length < 4) { err.textContent = 'Минимум 4 символа'; return; }
  if (newP !== cnfP) { err.textContent = 'Новые PIN-коды не совпадают'; return; }

  const { data: me } = await sb.from('employees').select('pin').eq('badge', PULS.user.badge).single();
  if (!me || me.pin !== oldP) { err.textContent = 'Неверный текущий PIN-код'; return; }

  const { data: dup } = await sb.from('employees').select('badge').eq('pin', newP).neq('badge', PULS.user.badge).maybeSingle();
  if (dup) { err.textContent = 'Этот PIN недоступен, выберите другой'; return; }

  await sb.from('employees').update({ pin: newP }).eq('badge', PULS.user.badge);
  closeChangePinModal();
  alert('✅ Личный PIN-код успешно изменён!');
}

/* Надёжная проверка безопасности, режима настройки и версии каждые 5 секунд */
let _secPollTimer = null;
function initRealtimeSecurity() {
  if (_secPollTimer) clearInterval(_secPollTimer);
  _secPollTimer = setInterval(async () => {
    try {
      const cfg = await fetchAppConfig();
      if (cfg && PULS.user && cfg.maintenanceMode && PULS.user.role !== 'Создатель') {
        forceLocalLogout('🛠️ ' + (cfg.maintenanceMsg || 'Ведётся настройка приложения.'), true);
        return;
      }
      if (PULS.user && PULS.user.badge) {
        const { data: me } = await sb.from('employees').select('role, session_ver').eq('badge', PULS.user.badge).maybeSingle();
        if (!me) {
          forceLocalLogout('Ваш доступ был отозван.');
          return;
        }
        if (Number(me.session_ver) !== Number(PULS.user.sessionVer)) {
          forceLocalLogout('Выполнен выход со всех устройств. Войдите заново.');
          return;
        }
        if (me.role && me.role !== PULS.user.role) {
          PULS.user.role = me.role;
          localStorage.setItem(USER_LS_KEY, JSON.stringify(PULS.user));
          applyPermissionsUI(true);
        } else if (cfg) {
          applyPermissionsUI(true);
        }
      }
    } catch (e) {}
  }, 5000);
}

(async function bootAuth() {
  await window.ensureSupabaseReady();
  initRealtimeSecurity();
  const fallbackTimer = setTimeout(() => {
    if (!PULS.user) showLoginScreen();
  }, 4500);

  try {
    await fetchAppConfig().catch(() => ({}));
    const raw = localStorage.getItem(USER_LS_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      const { data: fresh, error } = await sb.from('employees').select('*').eq('badge', saved.badge).maybeSingle();
      if (!error && fresh && fresh.session_ver === saved.sessionVer) {
        clearTimeout(fallbackTimer);
        if (PULS.appConfig && PULS.appConfig.maintenanceMode && fresh.role !== 'Создатель') {
          forceLocalLogout('🛠️ ' + PULS.appConfig.maintenanceMsg, true);
          return;
        }
        PULS.user = { badge: fresh.badge, name: fresh.full_name, role: fresh.role, sessionVer: fresh.session_ver };
        document.getElementById('login-screen').classList.remove('show');
        applyPermissionsUI(false);
        return;
      }
      if (error && saved && saved.badge && saved.name) {
        clearTimeout(fallbackTimer);
        PULS.user = saved;
        document.getElementById('login-screen').classList.remove('show');
        applyPermissionsUI(false);
        return;
      }
    }
  } catch (e) {}
  clearTimeout(fallbackTimer);
  showLoginScreen();
})();
