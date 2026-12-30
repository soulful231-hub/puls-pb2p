let activeGameTab = null;
let gameScoresCache = { memory: [], catcher: [], g2048: [] };
let catcherTimer = null;
let catcherKeysBound = false;

const GAME_TITLES = {
  memory:  { title: '🃏 Найди пару',    unit: 'очк.', img: 'game-memory.jpg',  desc: 'Открывайте парные карточки на скорость и проходите уровни' },
  catcher: { title: '🚚 Разгрузка ТС',  unit: 'пал.', img: 'game-catcher.jpg', desc: 'Ловите паллеты с конвейера и уворачивайтесь от потерь' },
  g2048:   { title: '⚡ 2048 Паллеты',  unit: 'очк.', img: 'game-2048.jpg',    desc: 'Объединяйте одинаковые паллеты и соберите 2048' }
};

function renderGameModule() {
  const root = document.getElementById('view-game');
  if (!root) return;
  stopCatcherLoop();

  if (!activeGameTab) {
    const cardsHtml = Object.keys(GAME_TITLES).map(key => {
      const g = GAME_TITLES[key];
      return `
        <div onclick="switchGameTab('${key}')"
             onmouseenter="this.style.transform='translateY(-6px) scale(1.02)';this.style.borderColor='#00d2ff';this.style.boxShadow='0 14px 32px rgba(0, 174, 255, 0.35)';"
             onmouseleave="this.style.transform='';this.style.borderColor='#263554';this.style.boxShadow='0 8px 24px rgba(0, 0, 0, 0.55)';"
             style="cursor:pointer;border-radius:16px;overflow:hidden;border:2px solid #263554;background:#080d1a;box-shadow:0 8px 24px rgba(0, 0, 0, 0.55);transition:all 0.22s ease;display:flex;flex-direction:column;">
          <div style="aspect-ratio:3/4;width:100%;overflow:hidden;background:#050914;">
            <img src="${g.img}" alt="${PULS.esc(g.title)}" style="width:100%;height:100%;object-fit:cover;display:block;">
          </div>
          <div style="padding:12px 14px;background:linear-gradient(180deg, #0e1629 0%, #090e1c 100%);border-top:1px solid #1e2d4a;text-align:center;">
            <div style="font-size:12px;color:#8fa8d6;line-height:1.4;margin-bottom:8px;">${PULS.esc(g.desc)}</div>
            <span style="display:inline-block;background:linear-gradient(90deg, #0077ff, #00c6ff);color:#050b18;font-weight:800;font-size:13px;padding:6px 18px;border-radius:99px;">▶ Играть</span>
          </div>
        </div>
      `;
    }).join('');

    root.innerHTML = `
      <div class="panel" style="max-width:860px;margin:0 auto;">
        <div style="text-align:center;margin-bottom:18px;">
          <div style="font-size:21px;font-weight:800;color:#fff;">🎮 Складской перерыв</div>
          <div style="font-size:13px;color:#8b93a7;margin-top:4px;">Выберите игру на перерыве и побейте рекорды смены ПБ2П</div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(220px, 1fr));gap:18px;">
          ${cardsHtml}
        </div>
      </div>
    `;
    return;
  }

  root.innerHTML = `
    <div class="panel" style="margin-bottom:14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <button class="btn-refresh" style="border-color:#00b4ff;color:#9be2ff;font-weight:700;" onclick="switchGameTab(null)">← Выбрать другую игру</button>
          <div style="font-size:18px;font-weight:800;color:#fff;">${PULS.esc(GAME_TITLES[activeGameTab].title)}</div>
        </div>
      </div>

      <div id="game-board-wrap"></div>
    </div>

    <div class="panel">
      <div style="font-size:15px;font-weight:800;color:#ffd966;margin-bottom:10px;">🏆 Топ-5 рекордов ПБ2П (${PULS.esc(GAME_TITLES[activeGameTab].title)})</div>
      <div id="game-top-list"><div class="empty" style="padding:12px;">Загрузка рекордов…</div></div>
    </div>
  `;

  loadGameScores();
  if (activeGameTab === 'memory') initMemoryGame();
  else if (activeGameTab === 'catcher') initCatcherGame();
  else init2048Game();
}

function switchGameTab(tab) {
  activeGameTab = tab;
  renderGameModule();
}

async function loadGameScores() {
  try {
    const { data } = await sb.from('app_settings').select('value').eq('key', 'GAME_SCORES_JSON').maybeSingle();
    if (data && data.value) {
      gameScoresCache = Object.assign({ memory: [], catcher: [], g2048: [] }, data.value);
    }
  } catch (e) {}
  paintGameTopList();
}

function paintGameTopList() {
  const box = document.getElementById('game-top-list');
  if (!box) return;
  const list = (gameScoresCache[activeGameTab] || []).slice(0, 5);
  const unit = GAME_TITLES[activeGameTab].unit;

  if (!list.length) {
    box.innerHTML = '<div class="empty" style="padding:12px;">Рекордов пока нет — станьте первым в этой игре!</div>';
    return;
  }

  const medals = ['🥇', '🥈', '🥉', '4.', '5.'];
  box.innerHTML = list.map((item, i) => {
    const lvlBadge = (activeGameTab === 'memory' && item.level)
      ? `<span style="background:rgba(124,92,255,0.22);border:1px solid #7c5cff;color:#c9b8ff;padding:2px 8px;border-radius:6px;font-size:12px;font-weight:800;margin-right:8px;">Ур. ${item.level}</span>`
      : '';
    return `
      <div class="log-row" style="margin-bottom:6px;padding:8px 12px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <span style="font-size:16px;font-weight:800;min-width:26px;">${medals[i] || (i + 1) + '.'}</span>
          <b style="color:#fff;">${PULS.esc(item.name)}</b>
          <span style="font-size:11px;color:#8b93a7;">${PULS.esc(item.date || '')}</span>
        </div>
        <div style="font-weight:800;color:#4ecdc4;font-size:15px;">${lvlBadge}${PULS.fmtInt(item.score)} ${unit}</div>
      </div>
    `;
  }).join('');
}

async function submitGameRecord(gameKey, score, level) {
  if (!PULS.user || !score || score <= 0) return;
  try {
    const { data } = await sb.from('app_settings').select('value').eq('key', 'GAME_SCORES_JSON').maybeSingle();
    const all = Object.assign({ memory: [], catcher: [], g2048: [] }, (data && data.value) || {});
    const arr = Array.isArray(all[gameKey]) ? all[gameKey] : [];

    const existingIdx = arr.findIndex(x => x.badge === PULS.user.badge);
    const entry = {
      badge: PULS.user.badge,
      name: PULS.user.name,
      score: Math.round(score),
      level: level || 1,
      date: PULS.fmtDateTime()
    };

    if (existingIdx !== -1) {
      const old = arr[existingIdx];
      const isBetter = (entry.level > (old.level || 1)) || (entry.level === (old.level || 1) && entry.score > old.score);
      if (isBetter) arr[existingIdx] = entry;
    } else {
      arr.push(entry);
    }

    arr.sort((a, b) => ((b.level || 1) - (a.level || 1)) || (b.score - a.score));
    all[gameKey] = arr.slice(0, 10);
    gameScoresCache = all;
    paintGameTopList();

    await sb.from('app_settings').upsert({ key: 'GAME_SCORES_JSON', value: all }, { onConflict: 'key' });
  } catch (e) {}
}
/* ── ИГРА 1: 🃏 Найди пару (Разноуровневый Складской Мемори: +2 карточки за уровень) ── */
const MEM_ICONS_POOL = [
  '🚛', '📦', '🏷️', '📋', '⚡', '👑', '🗺️', '🏗️',
  '🔦', '🧤', '🧯', '📡', '🛠️', '🎯', '🚀', '💎',
  '🔋', '🧭', '📌', '⚙️', '📊', '🏆', '🛡️', '📦'
];

let memLevel = 1;
let memTotalScore = 0;
let memPairsTarget = 2;
let memCards = [];
let memFlipped = [];
let memMatched = 0;
let memMoves = 0;
let memLock = false;
let memStartTs = 0;

function initMemoryGame(keepProgress) {
  const wrap = document.getElementById('game-board-wrap');
  if (!wrap) return;

  if (!keepProgress) {
    memLevel = 1;
    memTotalScore = 0;
  }

  // Уровень 1 = 4 карточки (2 пары), каждый следующий уровень +2 карточки (+1 пара)
  memPairsTarget = Math.min(MEM_ICONS_POOL.length, memLevel + 1);
  const totalCards = memPairsTarget * 2;
  const cols = totalCards <= 6 ? 3 : (totalCards <= 16 ? 4 : (totalCards <= 24 ? 6 : 8));
  const cardHeight = totalCards <= 12 ? 78 : (totalCards <= 24 ? 66 : 56);

  const chosen = MEM_ICONS_POOL.slice().sort(() => Math.random() - 0.5).slice(0, memPairsTarget);
  const deck = chosen.concat(chosen).sort(() => Math.random() - 0.5);

  memCards = deck.map((icon, idx) => ({ id: idx, icon, open: false, done: false, h: cardHeight }));
  memFlipped = [];
  memMatched = 0;
  memMoves = 0;
  memLock = false;
  memStartTs = Date.now();

  wrap.innerHTML = `
    <div style="max-width:${cols * 96}px;margin:0 auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:14px;color:#c9d6ff;">
          <span style="background:rgba(124,92,255,0.22);border:1px solid #7c5cff;color:#fff;padding:3px 10px;border-radius:8px;font-weight:800;">Уровень ${memLevel} (${totalCards} карт.)</span>
          <span>Очки: <b id="mem-score" style="color:#ffd966;">${PULS.fmtInt(memTotalScore)}</b></span>
          <span>Ходов: <b id="mem-moves" style="color:#fff;">0</b></span>
          <span>Пары: <b id="mem-pairs" style="color:#2ecc71;">0 / ${memPairsTarget}</b></span>
        </div>
        <button class="btn-refresh" onclick="initMemoryGame(false)">🔄 С 1-го уровня</button>
      </div>
      <div id="mem-grid" style="display:grid;grid-template-columns:repeat(${cols}, 1fr);gap:8px;"></div>
      <div id="mem-status" style="margin-top:12px;"></div>
    </div>
  `;
  paintMemoryGrid();
}

function nextMemoryLevel() {
  memLevel++;
  initMemoryGame(true);
}

function paintMemoryGrid() {
  const grid = document.getElementById('mem-grid');
  if (!grid) return;
  grid.innerHTML = memCards.map(c => {
    const isUp = c.open || c.done;
    const bg = c.done ? 'rgba(46, 204, 113, 0.22)' : (c.open ? '#27314d' : '#121622');
    const bd = c.done ? '2px solid #2ecc71' : (c.open ? '2px solid #7c5cff' : '2px solid #2c354d');
    const fz = c.h >= 70 ? 30 : 24;
    return `
      <div onclick="flipMemoryCard(${c.id})"
           style="height:${c.h}px;border-radius:12px;background:${bg};border:${bd};display:flex;align-items:center;justify-content:center;font-size:${fz}px;cursor:pointer;user-select:none;transition:transform .15s;">
        ${isUp ? c.icon : '<span style="font-size:14px;font-weight:800;color:#6fa8ff;">WB</span>'}
      </div>
    `;
  }).join('');
}

function flipMemoryCard(id) {
  if (memLock) return;
  const card = memCards[id];
  if (!card || card.open || card.done) return;

  card.open = true;
  memFlipped.push(card);
  paintMemoryGrid();

  if (memFlipped.length === 2) {
    memMoves++;
    const mvEl = document.getElementById('mem-moves');
    if (mvEl) mvEl.textContent = String(memMoves);

    const [a, b] = memFlipped;
    if (a.icon === b.icon) {
      a.done = true;
      b.done = true;
      memFlipped = [];
      memMatched++;
      const prEl = document.getElementById('mem-pairs');
      if (prEl) prEl.textContent = `${memMatched} / ${memPairsTarget}`;
      paintMemoryGrid();

      if (memMatched === memPairsTarget) {
        const sec = Math.max(1, Math.round((Date.now() - memStartTs) / 1000));
        const baseReward = memPairsTarget * 150;
        const penalty = Math.max(0, (memMoves - memPairsTarget) * 15) + sec * 2;
        const levelGain = Math.max(50, baseReward - penalty);
        memTotalScore += levelGain;

        const scEl = document.getElementById('mem-score');
        if (scEl) scEl.textContent = PULS.fmtInt(memTotalScore);

        const st = document.getElementById('mem-status');
        if (st) {
          st.innerHTML = `
            <div class="banner ok" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
              <span>🎉 Уровень ${memLevel} пройден за ${memMoves} ход. (${sec} сек)! +<b>${levelGain}</b> очк. (Всего: <b>${PULS.fmtInt(memTotalScore)}</b>)</span>
              <button class="btn-add" style="padding:8px 14px;" onclick="nextMemoryLevel()">➡️ Уровень ${memLevel + 1} (+2 карточки)</button>
            </div>
          `;
        }
        submitGameRecord('memory', memTotalScore, memLevel);
      }
    } else {
      memLock = true;
      setTimeout(() => {
        a.open = false;
        b.open = false;
        memFlipped = [];
        memLock = false;
        paintMemoryGrid();
      }, 600);
    }
  }
}

/* ── ИГРА 2: 🚚 Разгрузка ТС ── */
let catState = null;

function stopCatcherLoop() {
  if (catcherTimer) {
    clearInterval(catcherTimer);
    catcherTimer = null;
  }
}

function initCatcherGame() {
  const wrap = document.getElementById('game-board-wrap');
  if (!wrap) return;
  stopCatcherLoop();

  wrap.innerHTML = `
    <div style="max-width:460px;margin:0 auto;text-align:center;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div style="font-size:14px;">Принято паллет: <b id="cat-score" style="color:#4ecdc4;font-size:17px;">0</b> · Жизни: <b id="cat-lives" style="color:#ff7875;">❤️❤️❤️</b></div>
        <button class="btn-add" style="padding:7px 14px;" onclick="startCatcherRun()">▶ Старт</button>
      </div>
      <canvas id="cat-canvas" width="420" height="320"
              style="width:100%;max-width:420px;background:#121622;border:2px solid #2c354d;border-radius:14px;touch-action:none;"></canvas>
      <div style="display:flex;justify-content:center;gap:16px;margin-top:10px;">
        <button class="btn-refresh" style="padding:10px 24px;font-size:16px;" onclick="moveCatcher(-42)">⬅️ Влево</button>
        <button class="btn-refresh" style="padding:10px 24px;font-size:16px;" onclick="moveCatcher(42)">Вправо ➡️</button>
      </div>
      <div style="font-size:12px;color:#8b93a7;margin-top:6px;">Ловите паллеты 📦 и золотые бонусы 👑, уворачивайтесь от красных потерь 💥</div>
    </div>
  `;

  const cvs = document.getElementById('cat-canvas');
  if (cvs) {
    cvs.addEventListener('pointermove', e => {
      if (!catState || !catState.running) return;
      const rect = cvs.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * cvs.width;
      catState.px = Math.max(40, Math.min(cvs.width - 40, x));
    });
  }

  if (!catcherKeysBound) {
    catcherKeysBound = true;
    document.addEventListener('keydown', e => {
      if (activeGameTab !== 'catcher' || !catState || !catState.running) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'ф') moveCatcher(-36);
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'в') moveCatcher(36);
    });
  }
}

function moveCatcher(dx) {
  if (!catState || !catState.running) return;
  catState.px = Math.max(40, Math.min(380, catState.px + dx));
}

function startCatcherRun() {
  stopCatcherLoop();
  catState = { running: true, px: 210, score: 0, lives: 3, tick: 0, items: [] };
  const scEl = document.getElementById('cat-score');
  const lvEl = document.getElementById('cat-lives');
  if (scEl) scEl.textContent = '0';
  if (lvEl) lvEl.textContent = '❤️❤️❤️';

  catcherTimer = setInterval(() => {
    const cvs = document.getElementById('cat-canvas');
    if (!cvs || !catState || !catState.running) { stopCatcherLoop(); return; }
    const ctx = cvs.getContext('2d');
    catState.tick++;

    const spawnEvery = Math.max(14, 30 - Math.floor(catState.score / 5));
    if (catState.tick % spawnEvery === 0) {
      const rnd = Math.random();
      const kind = rnd < 0.24 ? 'bad' : (rnd > 0.9 ? 'gold' : 'box');
      catState.items.push({
        x: 24 + Math.random() * 372,
        y: -16,
        vy: 3.1 + Math.min(4.2, catState.score * 0.08),
        kind
      });
    }

    ctx.clearRect(0, 0, cvs.width, cvs.height);

    // Платформа-паллета игрока
    ctx.fillStyle = '#7c5cff';
    ctx.fillRect(catState.px - 38, 286, 76, 14);
    ctx.fillStyle = '#c9d6ff';
    ctx.font = 'bold 11px Segoe UI';
    ctx.textAlign = 'center';
    ctx.fillText('ПБ2П', catState.px, 297);

    const nextItems = [];
    for (const it of catState.items) {
      it.y += it.vy;
      ctx.font = '24px Segoe UI';
      ctx.fillText(it.kind === 'bad' ? '💥' : (it.kind === 'gold' ? '👑' : '📦'), it.x, it.y);

      const caught = it.y >= 274 && it.y <= 304 && Math.abs(it.x - catState.px) <= 44;
      if (caught) {
        if (it.kind === 'bad') {
          catState.lives--;
        } else {
          catState.score += (it.kind === 'gold' ? 3 : 1);
        }
        continue;
      }
      if (it.y > 330) {
        if (it.kind === 'box') catState.lives--;
        continue;
      }
      nextItems.push(it);
    }
    catState.items = nextItems;

    const sEl = document.getElementById('cat-score');
    const lEl = document.getElementById('cat-lives');
    if (sEl) sEl.textContent = String(catState.score);
    if (lEl) lEl.textContent = catState.lives > 0 ? '❤️'.repeat(catState.lives) : '💀';

    if (catState.lives <= 0) {
      catState.running = false;
      stopCatcherLoop();
      ctx.fillStyle = 'rgba(12, 16, 26, 0.82)';
      ctx.fillRect(0, 0, cvs.width, cvs.height);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 20px Segoe UI';
      ctx.fillText('Смена окончена! Паллет: ' + catState.score, 210, 155);
      submitGameRecord('catcher', catState.score);
    }
  }, 30);
}

/* ── ИГРА 3: ⚡ 2048 Паллеты ── */
let g2048Board = [];
let g2048Score = 0;
let g2048KeysBound = false;

function init2048Game() {
  const wrap = document.getElementById('game-board-wrap');
  if (!wrap) return;
  g2048Board = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  g2048Score = 0;
  spawn2048Tile();
  spawn2048Tile();

  wrap.innerHTML = `
    <div style="max-width:360px;margin:0 auto;text-align:center;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div style="font-size:14px;">Счёт: <b id="g2048-score" style="color:#ffd966;font-size:18px;">0</b></div>
        <button class="btn-refresh" onclick="init2048Game()">🔄 Новая игра</button>
      </div>
      <div id="g2048-grid" style="display:grid;grid-template-columns:repeat(4, 1fr);gap:8px;background:#121622;padding:10px;border-radius:14px;border:2px solid #2c354d;"></div>
      <div style="display:grid;grid-template-columns:repeat(3, 56px);gap:6px;justify-content:center;margin-top:12px;">
        <div></div><button class="btn-refresh" onclick="step2048('up')">⬆️</button><div></div>
        <button class="btn-refresh" onclick="step2048('left')">⬅️</button>
        <button class="btn-refresh" onclick="step2048('down')">⬇️</button>
        <button class="btn-refresh" onclick="step2048('right')">➡️</button>
      </div>
    </div>
  `;
  paint2048Board();

  if (!g2048KeysBound) {
    g2048KeysBound = true;
    document.addEventListener('keydown', e => {
      if (activeGameTab !== 'g2048' || document.getElementById('view-game').style.display === 'none') return;
      if (e.key === 'ArrowUp') { e.preventDefault(); step2048('up'); }
      if (e.key === 'ArrowDown') { e.preventDefault(); step2048('down'); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step2048('left'); }
      if (e.key === 'ArrowRight') { e.preventDefault(); step2048('right'); }
    });
  }
}

function spawn2048Tile() {
  const empty = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (g2048Board[r][c] === 0) empty.push([r, c]);
    }
  }
  if (!empty.length) return;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  g2048Board[r][c] = Math.random() < 0.85 ? 2 : 4;
}

function paint2048Board() {
  const grid = document.getElementById('g2048-grid');
  const sc = document.getElementById('g2048-score');
  if (sc) sc.textContent = String(g2048Score);
  if (!grid) return;

  const colors = {
    0: '#1a2033', 2: '#26314d', 4: '#2f3f66', 8: '#3a5a8c',
    16: '#2a7b88', 32: '#289672', 64: '#6c5ce7', 128: '#a55eea',
    256: '#e67e22', 512: '#e74c3c', 1024: '#f1c40f', 2048: '#2ecc71'
  };

  grid.innerHTML = g2048Board.flat().map(v => `
    <div style="height:68px;border-radius:10px;background:${colors[v] || '#2ecc71'};color:${v >= 1024 ? '#12151c' : '#fff'};display:flex;align-items:center;justify-content:center;font-weight:900;font-size:${v >= 1000 ? '18px' : '22px'};">
      ${v || ''}
    </div>
  `).join('');
}

function slideLine2048(line) {
  const arr = line.filter(v => v !== 0);
  let gained = 0;
  for (let i = 0; i < arr.length - 1; i++) {
    if (arr[i] === arr[i + 1]) {
      arr[i] *= 2;
      gained += arr[i];
      arr[i + 1] = 0;
    }
  }
  const merged = arr.filter(v => v !== 0);
  while (merged.length < 4) merged.push(0);
  return { merged, gained };
}

function step2048(dir) {
  const prev = JSON.stringify(g2048Board);
  let totalGain = 0;

  for (let i = 0; i < 4; i++) {
    let line = [];
    for (let j = 0; j < 4; j++) {
      if (dir === 'left') line.push(g2048Board[i][j]);
      if (dir === 'right') line.push(g2048Board[i][3 - j]);
      if (dir === 'up') line.push(g2048Board[j][i]);
      if (dir === 'down') line.push(g2048Board[3 - j][i]);
    }
    const { merged, gained } = slideLine2048(line);
    totalGain += gained;
    for (let j = 0; j < 4; j++) {
      if (dir === 'left') g2048Board[i][j] = merged[j];
      if (dir === 'right') g2048Board[i][3 - j] = merged[j];
      if (dir === 'up') g2048Board[j][i] = merged[j];
      if (dir === 'down') g2048Board[3 - j][i] = merged[j];
    }
  }

  if (JSON.stringify(g2048Board) !== prev) {
    g2048Score += totalGain;
    spawn2048Tile();
    paint2048Board();
    if (totalGain > 0) submitGameRecord('g2048', g2048Score);
  }
}
