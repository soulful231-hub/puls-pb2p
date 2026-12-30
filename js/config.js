window.PULS_CFG = {
  SUPABASE_URL: 'https://' + 'skepgstfombhjgraqitr' + '.supabase.co',
  SUPABASE_KEY: 'sb_publishable_Rrb6N9zpM96k4-ThFz0bCQ_tj6IvITk'
};

window.PULS = {
  user: null,
  appConfig: null,
  DEFAULT_PERMS: {
    'Кладовщик': {
      view_sched: true, edit_sched_shifts: false, edit_sched_staff: false,
      view_senior_sched: false, edit_senior_shifts: false, edit_senior_staff: false,
      view_trucks: true, manage_trucks: false,
      view_reports: false, rep_occupancy: false, rep_analytics: false, rep_shift: false, rep_trucks: false,
      view_barcode: false, bc_history: false, undo_barcode: false,
      view_import: false, view_game: true
    },
    'Старший': {
      view_sched: true, edit_sched_shifts: true, edit_sched_staff: true,
      view_senior_sched: true, edit_senior_shifts: false, edit_senior_staff: false,
      view_trucks: false, manage_trucks: false,
      view_reports: true, rep_occupancy: true, rep_analytics: true, rep_shift: true, rep_trucks: true,
      view_barcode: true, bc_history: true, undo_barcode: true,
      view_import: true, view_game: true
    },
    'Руководитель': {
      view_sched: true, edit_sched_shifts: true, edit_sched_staff: true,
      view_senior_sched: true, edit_senior_shifts: true, edit_senior_staff: true,
      view_trucks: false, manage_trucks: false,
      view_reports: true, rep_occupancy: true, rep_analytics: true, rep_shift: true, rep_trucks: true,
      view_barcode: true, bc_history: true, undo_barcode: true,
      view_import: true, view_game: true
    }
  },

  hasPerm(key) {
    const u = this.user;
    if (!u || !u.name) return false;
    if (u.role === 'Создатель') return true;
    const cfgRoles = (this.appConfig && this.appConfig.roles) || {};
    const perms = cfgRoles[u.role] || this.DEFAULT_PERMS[u.role] || this.DEFAULT_PERMS['Кладовщик'];
    return Boolean(perms && perms[key]);
  },

  isSeniorOrAbove() {
    const r = this.user && this.user.role;
    if (!r || r === 'Кладовщик') return false;
    return r === 'Старший' || r === 'Руководитель' || r === 'Создатель' || this.hasPerm('view_reports') || this.hasPerm('edit_sched_shifts');
  },

  signature() {
    const u = this.user;
    if (!u || !u.name) return 'Не авторизован';
    const idPart = u.badge ? ` (${u.badge})` : '';
    const rolePart = u.role && u.role !== 'Кладовщик' ? ` [${u.role}]` : '';
    return `${u.name}${idPart}${rolePart}`;
  },

  formatActor(raw) {
    const s = String(raw || '').trim();
    if (!s) return '—';
    if (this.isSeniorOrAbove()) return s;
    return s.replace(/\s*\([^)]*\)/g, '').replace(/\s*\[[^\]]*\]/g, '').trim() || '—';
  },

  esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  },

  pad(n) {
    return String(n).padStart(2, '0');
  },

  fmtInt(n) {
    return Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  },

  fmtDateTime(isoOrDate) {
    const d = isoOrDate ? new Date(isoOrDate) : new Date();
    if (isNaN(d.getTime())) return String(isoOrDate || '');
    return `${this.pad(d.getDate())}.${this.pad(d.getMonth() + 1)}.${d.getFullYear()} ${this.pad(d.getHours())}:${this.pad(d.getMinutes())}`;
  }
};

window.ensureSupabaseReady = function () {
  if (window.sb) return Promise.resolve(window.sb);
  if (window._sbPromise) return window._sbPromise;
  const urls = [
    'https://cdn.' + 'jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js',
    'https://' + 'unpkg.com'
  ];
  window._sbPromise = new Promise((resolve, reject) => {
    let idx = 0;
    const tryLoad = () => {
      if (idx >= urls.length) {
        reject(new Error('Не удалось загрузить Supabase SDK'));
        return;
      }
      const s = document.createElement('script');
      s.src = urls[idx++];
      s.onload = () => {
        window.sb = window.supabase.createClient(window.PULS_CFG.SUPABASE_URL, window.PULS_CFG.SUPABASE_KEY);
        resolve(window.sb);
      };
      s.onerror = tryLoad;
      document.head.appendChild(s);
    };
    tryLoad();
  });
  return window._sbPromise;
};
