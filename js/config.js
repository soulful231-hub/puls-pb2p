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

(function initDirectSupabaseClient() {
  const BASE = window.PULS_CFG.SUPABASE_URL + '/rest/v1/';
  const KEY = window.PULS_CFG.SUPABASE_KEY;

  function makeHeaders(prefer) {
    const h = {
      apikey: KEY,
      Authorization: 'Bearer ' + KEY,
      'Content-Type': 'application/json'
    };
    if (prefer) h.Prefer = prefer;
    return h;
  }

  class DirectQuery {
    constructor(table) {
      this.table = table;
      this.method = 'GET';
      this.filters = [];
      this.selectCols = '*';
      this.orderCols = [];
      this.limitNum = null;
      this.bodyData = null;
      this.onConflictCol = null;
      this.ignoreDup = false;
      this.singleMode = null;
      this.wantReturn = false;
    }

    select(cols) {
      if (this.method === 'GET') this.selectCols = cols || '*';
      else this.wantReturn = true;
      return this;
    }
    eq(col, val) { this.filters.push(`${encodeURIComponent(col)}=eq.${encodeURIComponent(val)}`); return this; }
    neq(col, val) { this.filters.push(`${encodeURIComponent(col)}=neq.${encodeURIComponent(val)}`); return this; }
    gte(col, val) { this.filters.push(`${encodeURIComponent(col)}=gte.${encodeURIComponent(val)}`); return this; }
    or(expr) { this.filters.push(`or=(${expr})`); return this; }
    in(col, arr) {
      const list = (arr || []).map(v => `"${String(v).replace(/"/g, '\\"')}"`).join(',');
      this.filters.push(`${encodeURIComponent(col)}=in.(${list})`);
      return this;
    }
    order(col, opts) {
      const dir = (opts && opts.ascending === false) ? 'desc' : 'asc';
      this.orderCols.push(`${col}.${dir}`);
      return this;
    }
    limit(n) { this.limitNum = n; return this; }
    single() { this.singleMode = 'single'; return this; }
    maybeSingle() { this.singleMode = 'maybe'; return this; }

    insert(payload) { this.method = 'POST'; this.bodyData = payload; return this; }
    update(payload) { this.method = 'PATCH'; this.bodyData = payload; return this; }
    delete() { this.method = 'DELETE'; return this; }
    upsert(payload, opts) {
      this.method = 'POST';
      this.bodyData = payload;
      this.onConflictCol = opts && opts.onConflict ? opts.onConflict : null;
      this.ignoreDup = Boolean(opts && opts.ignoreDuplicates);
      return this;
    }

    async exec() {
      const params = [];
      if (this.method === 'GET' || this.wantReturn) {
        params.push('select=' + encodeURIComponent(this.selectCols));
      }
      this.filters.forEach(f => params.push(f));
      if (this.orderCols.length) params.push('order=' + this.orderCols.join(','));
      if (this.limitNum) params.push('limit=' + this.limitNum);
      if (this.onConflictCol) params.push('on_conflict=' + encodeURIComponent(this.onConflictCol));

      const url = BASE + this.table + (params.length ? '?' + params.join('&') : '');
      const prefers = [];
      if (this.onConflictCol) {
        prefers.push(this.ignoreDup ? 'resolution=ignore-duplicates' : 'resolution=merge-duplicates');
      }
      if (this.wantReturn || this.singleMode) prefers.push('return=representation');

      const opts = {
        method: this.method,
        headers: makeHeaders(prefers.join(','))
      };
      if (this.bodyData !== null && this.method !== 'GET') {
        opts.body = JSON.stringify(this.bodyData);
      }

      try {
        const res = await fetch(url, opts);
        const text = await res.text();
        const json = text ? JSON.parse(text) : null;
        if (!res.ok) {
          return { data: null, error: { message: (json && json.message) || res.statusText || 'Ошибка запроса' } };
        }
        if (this.singleMode === 'single') {
          const item = Array.isArray(json) ? json[0] : json;
          return { data: item || null, error: item ? null : { message: 'Запись не найдена' } };
        }
        if (this.singleMode === 'maybe') {
          const item = Array.isArray(json) ? (json[0] || null) : json;
          return { data: item, error: null };
        }
        return { data: json, error: null };
      } catch (e) {
        return { data: null, error: { message: e.message || 'Нет связи с сервером' } };
      }
    }

    then(resolve, reject) {
      return this.exec().then(resolve, reject);
    }
  }

  window.sb = {
    from(table) { return new DirectQuery(table); },
    channel() {
      const listeners = [];
      const ch = {
        on(type, filter, cb) { listeners.push({ filter, cb }); return ch; },
        subscribe() {
          setInterval(() => {
            listeners.forEach(l => {
              try { l.cb({ new: {}, old: {} }); } catch (e) {}
            });
          }, 12000);
          return ch;
        }
      };
      return ch;
    }
  };

  window.ensureSupabaseReady = function () {
    return Promise.resolve(window.sb);
  };
})();