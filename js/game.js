let activeGameTab = null;
let gameScoresCache = {
  memory: [], catcher: [], g2048: [],
  sapper: [], blackjack: [], dice: [],
  simon: [], battleship: [], gomoku: []
};
let catcherTimer = null;
let catcherKeysBound = false;

const GAME_TITLES = {
  memory:     { title: '🃏 Найди пару',       unit: 'очк.', img: 'game-memory.jpg',     desc: 'Разноуровневый мемори: +2 карточки на каждом уровне' },
  catcher:    { title: '🚚 Разгрузка ТС',     unit: 'пал.', img: 'game-catcher.jpg',    desc: 'Ловите паллеты с конвейера и уворачивайтесь от потерь' },
  g2048:      { title: '⚡ 2048 Паллеты',     unit: 'очк.', img: 'game-2048.jpg',       desc: 'Объединяйте одинаковые паллеты и соберите 2048' },
  sapper:     { title: '💣 Складской Сапёр',  unit: 'очк.', img: 'game-sapper.jpg',     desc: 'Разминируйте ячейки мезонина без единого подрыва' },
  blackjack:  { title: '🃏 Блэкджек 21',      unit: 'фиш.', img: 'game-blackjack.jpg',  desc: 'Наберите 21 очко против дилера и приумножьте банк' },
  dice:       { title: '🎲 Кости 1000',       unit: 'очк.', img: 'game-dice.jpg',       desc: 'Бросайте 5 кубиков, собирайте комбинации и копите 1000' },
  simon:      { title: '🧠 Саймон',           unit: 'ур.',  img: 'game-simon.jpg',      desc: 'Запоминайте и повторяйте цепочку световых сигналов' },
  battleship: { title: '🚢 Морской бой',      unit: 'очк.', img: 'game-battleship.jpg', desc: 'Найдите все спрятанные паллеты соперника на сетке 8×8' },
  gomoku:     { title: '⭕ 5 в ряд',          unit: 'поб.', img: 'game-gomoku.jpg',     desc: 'Соберите 5 значков WB подряд на поле 10×10 быстрее бота' }
};

function renderGameModule() {
  const root = document.getElementById('view-game');
  if (!root) return;
  stopCatcherLoop();

  if (!activeGameTab || !GAME_TITLES[activeGameTab]) {
    const cardsHtml = Object.keys(GAME_TITLES).map(key => {
      const g = GAME_TITLES[key];
      const shortTitle = g.title.replace(/^[^\s]+\s/, '');
      return `
        <div onclick="switchGameTab('${key}')"
             onmouseenter="this.style.transform='translateY(-6px) scale(1.02)';this.style.borderColor='#00d2ff';this.style.boxShadow='0 14px 32px rgba(0, 174, 255, 0.35)';"
             onmouseleave="this.style.transform='';this.style.borderColor='#263554';this.style.boxShadow='0 8px 24px rgba(0, 0, 0, 0.55)';"
             style="cursor:pointer;border-radius:16px;overflow:hidden;border:2px solid #263554;background:#080d1a;box-shadow:0 8px 24px rgba(0, 0, 0, 0.55);transition:all 0.22s ease;display:flex;flex-direction:column;">
          <div style="aspect-ratio:3/4;width:100%;overflow:hidden;background:radial-gradient(circle at center, #0e1c38 0%, #050914 100%);position:relative;display:flex;align-items:center;justify-content:center;">
            <img src="${g.img}" alt="${PULS.esc(g.title)}"
                 onerror="this.style.display='none';this.nextElementSibling.style.display='flex';"
                 style="width:100%;height:100%;object-fit:cover;display:block;">
            <div style="display:none;flex-direction:column;align-items:center;justify-content:center;padding:16px;text-align:center;">
              <div style="font-size:44px;margin-bottom:10px;">${g.title.split(' ')[0]}</div>
              <div style="font-size:22px;font-weight:900;color:#00d8ff;text-shadow:0 0 14px rgba(0,216,255,0.7);">${PULS.esc(shortTitle)}</div>
            </div>
          </div>
          <div style="padding:12px 14px;background:linear-gradient(180deg, #0e1629 0%, #090e1c 100%);border-top:1px solid #1e2d4a;text-align:center;margin-top:auto;">
            <div style="font-size:12px;color:#8fa8d6;line-height:1.4;margin-bottom:8px;">${PULS.esc(g.desc)}</div>
            <span style="display:inline-block;background:linear-gradient(90deg, #0077ff, #00c6ff);color:#050b18;font-weight:800;font-size:13px;padding:6px 18px;border-radius:99px;">▶ Играть</span>
          </div>
        </div>
      `;
    }).join('');

    root.innerHTML = `
      <div class="panel" style="max-width:980px;margin:0 auto;">
        <div style="text-align:center;margin-bottom:18px;">
          <div style="font-size:21px;font-weight:800;color:#fff;">🎮 Складской перерыв</div>
          <div style="font-size:13px;color:#8b93a7;margin-top:4px;">Выберите одну из 9 игр и побейте рекорды смены ПБ2П</div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(210px, 1fr));gap:16px;">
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
  if (activeGameTab === 'memory') initMemoryGame(false);
  else if (activeGameTab === 'catcher') initCatcherGame();
  else if (activeGameTab === 'g2048') init2048Game();
  else if (activeGameTab === 'sapper') initSapperGame();
  else if (activeGameTab === 'blackjack') initBlackjackGame();
  else if (activeGameTab === 'dice') initDiceGame();
  else if (activeGameTab === 'simon') initSimonGame();
  else if (activeGameTab === 'battleship') initBattleshipGame();
  else if (activeGameTab === 'gomoku') initGomokuGame();
}

function switchGameTab(tab) {
  activeGameTab = tab;
  renderGameModule();
}

async function loadGameScores() {
  try {
    const { data } = await sb.from('app_settings').select('value').eq('key', 'GAME_SCORES_JSON').maybeSingle();
    if (data && data.value) {
      gameScoresCache = Object.assign(gameScoresCache, data.value);
    }
  } catch (e) {}
  paintGameTopList();
}

function paintGameTopList() {
  const box = document.getElementById('game-top-list');
  if (!box || !activeGameTab) return;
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
    const all = Object.assign({}, gameScoresCache, (data && data.value) || {});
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
      const isBetter = gameKey === 'memory'
        ? ((entry.level > (old.level || 1)) || (entry.level === (old.level || 1) && entry.score > old.score))
        : (entry.score > old.score);
      if (isBetter) arr[existingIdx] = entry;
    } else {
      arr.push(entry);
    }

    if (gameKey === 'memory') {
      arr.sort((a, b) => ((b.level || 1) - (a.level || 1)) || (b.score - a.score));
    } else {
      arr.sort((a, b) => b.score - a.score);
    }
    all[gameKey] = arr.slice(0, 10);
    gameScoresCache = all;
    paintGameTopList();

    await sb.from('app_settings').upsert({ key: 'GAME_SCORES_JSON', value: all }, { onConflict: 'key' });
  } catch (e) {}
}

/* ── ИГРА 1: 🃏 Найди пару (+2 карточки за уровень) ── */
const MEM_ICONS_POOL = [
  '🚛', '📦', '🏷️', '📋', '⚡', '👑', '🗺️', '🏗️',
  '🔦', '🧤', '🧯', '📡', '🛠️', '🎯', '🚀', '💎',
  '🔋', '🧭', '📌', '⚙️', '📊', '🏆', '🛡️', '📦'
];
let memLevel = 1, memTotalScore = 0, memPairsTarget = 2, memCards = [], memFlipped = [], memMatched = 0, memMoves = 0, memLock = false, memStartTs = 0;

function initMemoryGame(keepProgress) {
  const wrap = document.getElementById('game-board-wrap');
  if (!wrap) return;
  if (!keepProgress) { memLevel = 1; memTotalScore = 0; }

  memPairsTarget = Math.min(MEM_ICONS_POOL.length, memLevel + 1);
  const totalCards = memPairsTarget * 2;
  const cols = totalCards <= 6 ? 3 : (totalCards <= 16 ? 4 : (totalCards <= 24 ? 6 : 8));
  const cardHeight = totalCards <= 12 ? 78 : (totalCards <= 24 ? 66 : 56);

  const chosen = MEM_ICONS_POOL.slice().sort(() => Math.random() - 0.5).slice(0, memPairsTarget);
  const deck = chosen.concat(chosen).sort(() => Math.random() - 0.5);

  memCards = deck.map((icon, idx) => ({ id: idx, icon, open: false, done: false, h: cardHeight }));
  memFlipped = []; memMatched = 0; memMoves = 0; memLock = false; memStartTs = Date.now();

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

function nextMemoryLevel() { memLevel++; initMemoryGame(true); }

function paintMemoryGrid() {
  const grid = document.getElementById('mem-grid');
  if (!grid) return;
  grid.innerHTML = memCards.map(c => {
    const isUp = c.open || c.done;
    const bg = c.done ? 'rgba(46, 204, 113, 0.22)' : (c.open ? '#27314d' : '#121622');
    const bd = c.done ? '2px solid #2ecc71' : (c.open ? '2px solid #7c5cff' : '2px solid #2c354d');
    const fz = c.h >= 70 ? 30 : 24;
    return `<div onclick="flipMemoryCard(${c.id})" style="height:${c.h}px;border-radius:12px;background:${bg};border:${bd};display:flex;align-items:center;justify-content:center;font-size:${fz}px;cursor:pointer;user-select:none;">${isUp ? c.icon : '<span style="font-size:14px;font-weight:800;color:#6fa8ff;">WB</span>'}</div>`;
  }).join('');
}

function flipMemoryCard(id) {
  if (memLock) return;
  const card = memCards[id];
  if (!card || card.open || card.done) return;
  card.open = true; memFlipped.push(card); paintMemoryGrid();

  if (memFlipped.length === 2) {
    memMoves++;
    const mvEl = document.getElementById('mem-moves');
    if (mvEl) mvEl.textContent = String(memMoves);
    const [a, b] = memFlipped;
    if (a.icon === b.icon) {
      a.done = true; b.done = true; memFlipped = []; memMatched++;
      const prEl = document.getElementById('mem-pairs');
      if (prEl) prEl.textContent = `${memMatched} / ${memPairsTarget}`;
      paintMemoryGrid();
      if (memMatched === memPairsTarget) {
        const sec = Math.max(1, Math.round((Date.now() - memStartTs) / 1000));
        const levelGain = Math.max(50, memPairsTarget * 150 - Math.max(0, (memMoves - memPairsTarget) * 15) - sec * 2);
        memTotalScore += levelGain;
        const scEl = document.getElementById('mem-score');
        if (scEl) scEl.textContent = PULS.fmtInt(memTotalScore);
        const st = document.getElementById('mem-status');
        if (st) {
          st.innerHTML = `<div class="banner ok" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <span>🎉 Уровень ${memLevel} пройден за ${memMoves} ход.! +<b>${levelGain}</b> очк. (Всего: <b>${PULS.fmtInt(memTotalScore)}</b>)</span>
            <button class="btn-add" style="padding:8px 14px;" onclick="nextMemoryLevel()">➡️ Уровень ${memLevel + 1} (+2 карточки)</button>
          </div>`;
        }
        submitGameRecord('memory', memTotalScore, memLevel);
      }
    } else {
      memLock = true;
      setTimeout(() => { a.open = false; b.open = false; memFlipped = []; memLock = false; paintMemoryGrid(); }, 600);
    }
  }
}

/* ── ИГРА 2: 🚚 Разгрузка ТС ── */
let catState = null;
function stopCatcherLoop() { if (catcherTimer) { clearInterval(catcherTimer); catcherTimer = null; } }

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
      <canvas id="cat-canvas" width="420" height="320" style="width:100%;max-width:420px;background:#121622;border:2px solid #2c354d;border-radius:14px;touch-action:none;"></canvas>
      <div style="display:flex;justify-content:center;gap:16px;margin-top:10px;">
        <button class="btn-refresh" style="padding:10px 24px;font-size:16px;" onclick="moveCatcher(-42)">⬅️ Влево</button>
        <button class="btn-refresh" style="padding:10px 24px;font-size:16px;" onclick="moveCatcher(42)">Вправо ➡️</button>
      </div>
    </div>
  `;
  const cvs = document.getElementById('cat-canvas');
  if (cvs) {
    cvs.addEventListener('pointermove', e => {
      if (!catState || !catState.running) return;
      const rect = cvs.getBoundingClientRect();
      catState.px = Math.max(40, Math.min(380, ((e.clientX - rect.left) / rect.width) * cvs.width));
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

function moveCatcher(dx) { if (catState && catState.running) catState.px = Math.max(40, Math.min(380, catState.px + dx)); }

function startCatcherRun() {
  stopCatcherLoop();
  catState = { running: true, px: 210, score: 0, lives: 3, tick: 0, items: [] };
  catcherTimer = setInterval(() => {
    const cvs = document.getElementById('cat-canvas');
    if (!cvs || !catState || !catState.running) { stopCatcherLoop(); return; }
    const ctx = cvs.getContext('2d');
    catState.tick++;
    const spawnEvery = Math.max(14, 30 - Math.floor(catState.score / 5));
    if (catState.tick % spawnEvery === 0) {
      const rnd = Math.random();
      catState.items.push({ x: 24 + Math.random() * 372, y: -16, vy: 3.1 + Math.min(4.2, catState.score * 0.08), kind: rnd < 0.24 ? 'bad' : (rnd > 0.9 ? 'gold' : 'box') });
    }
    ctx.clearRect(0, 0, cvs.width, cvs.height);
    ctx.fillStyle = '#7c5cff'; ctx.fillRect(catState.px - 38, 286, 76, 14);
    ctx.fillStyle = '#c9d6ff'; ctx.font = 'bold 11px Segoe UI'; ctx.textAlign = 'center'; ctx.fillText('ПБ2П', catState.px, 297);

    const nextItems = [];
    for (const it of catState.items) {
      it.y += it.vy; ctx.font = '24px Segoe UI';
      ctx.fillText(it.kind === 'bad' ? '💥' : (it.kind === 'gold' ? '👑' : '📦'), it.x, it.y);
      if (it.y >= 274 && it.y <= 304 && Math.abs(it.x - catState.px) <= 44) {
        if (it.kind === 'bad') catState.lives--; else catState.score += (it.kind === 'gold' ? 3 : 1);
        continue;
      }
      if (it.y > 330) { if (it.kind === 'box') catState.lives--; continue; }
      nextItems.push(it);
    }
    catState.items = nextItems;
    const sEl = document.getElementById('cat-score'), lEl = document.getElementById('cat-lives');
    if (sEl) sEl.textContent = String(catState.score);
    if (lEl) lEl.textContent = catState.lives > 0 ? '❤️'.repeat(catState.lives) : '💀';
    if (catState.lives <= 0) {
      catState.running = false; stopCatcherLoop();
      ctx.fillStyle = 'rgba(12,16,26,0.82)'; ctx.fillRect(0, 0, cvs.width, cvs.height);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 20px Segoe UI'; ctx.fillText('Смена окончена! Паллет: ' + catState.score, 210, 155);
      submitGameRecord('catcher', catState.score);
    }
  }, 30);
}

/* ── ИГРА 3: ⚡ 2048 Паллеты ── */
let g2048Board = [], g2048Score = 0, g2048KeysBound = false;

function init2048Game() {
  const wrap = document.getElementById('game-board-wrap');
  if (!wrap) return;
  g2048Board = Array.from({ length: 4 }, () => [0, 0, 0, 0]); g2048Score = 0;
  spawn2048Tile(); spawn2048Tile();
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
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) {
        e.preventDefault();
        step2048(e.key.replace('Arrow','').toLowerCase());
      }
    });
  }
}

function spawn2048Tile() {
  const empty = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (g2048Board[r][c] === 0) empty.push([r, c]);
  if (!empty.length) return;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  g2048Board[r][c] = Math.random() < 0.85 ? 2 : 4;
}

function paint2048Board() {
  const grid = document.getElementById('g2048-grid'), sc = document.getElementById('g2048-score');
  if (sc) sc.textContent = String(g2048Score);
  if (!grid) return;
  const colors = { 0:'#1a2033', 2:'#26314d', 4:'#2f3f66', 8:'#3a5a8c', 16:'#2a7b88', 32:'#289672', 64:'#6c5ce7', 128:'#a55eea', 256:'#e67e22', 512:'#e74c3c', 1024:'#f1c40f', 2048:'#2ecc71' };
  grid.innerHTML = g2048Board.flat().map(v => `<div style="height:68px;border-radius:10px;background:${colors[v]||'#2ecc71'};color:${v>=1024?'#12151c':'#fff'};display:flex;align-items:center;justify-content:center;font-weight:900;font-size:${v>=1000?'18px':'22px'};">${v||''}</div>`).join('');
}

function slideLine2048(line) {
  const arr = line.filter(v => v !== 0); let gained = 0;
  for (let i = 0; i < arr.length - 1; i++) if (arr[i] === arr[i + 1]) { arr[i] *= 2; gained += arr[i]; arr[i + 1] = 0; }
  const merged = arr.filter(v => v !== 0); while (merged.length < 4) merged.push(0);
  return { merged, gained };
}

function step2048(dir) {
  const prev = JSON.stringify(g2048Board); let totalGain = 0;
  for (let i = 0; i < 4; i++) {
    let line = [];
    for (let j = 0; j < 4; j++) line.push(dir === 'left' ? g2048Board[i][j] : dir === 'right' ? g2048Board[i][3 - j] : dir === 'up' ? g2048Board[j][i] : g2048Board[3 - j][i]);
    const { merged, gained } = slideLine2048(line); totalGain += gained;
    for (let j = 0; j < 4; j++) {
      if (dir === 'left') g2048Board[i][j] = merged[j];
      else if (dir === 'right') g2048Board[i][3 - j] = merged[j];
      else if (dir === 'up') g2048Board[j][i] = merged[j];
      else g2048Board[3 - j][i] = merged[j];
    }
  }
  if (JSON.stringify(g2048Board) !== prev) { g2048Score += totalGain; spawn2048Tile(); paint2048Board(); if (totalGain > 0) submitGameRecord('g2048', g2048Score); }
}

/* ── ИГРА 4: 💣 Складской Сапёр ── */
let sapGrid = [], sapSize = 8, sapMines = 10, sapOver = false, sapFlagMode = false, sapStartTs = 0;

function initSapperGame(size = 8, mines = 10) {
  sapSize = size; sapMines = mines; sapOver = false; sapFlagMode = false; sapStartTs = Date.now();
  sapGrid = Array.from({ length: size }, (_, r) => Array.from({ length: size }, (_, c) => ({ r, c, mine: false, open: false, flag: false, adj: 0 })));
  let placed = 0;
  while (placed < mines) {
    const r = Math.floor(Math.random() * size), c = Math.floor(Math.random() * size);
    if (!sapGrid[r][c].mine) { sapGrid[r][c].mine = true; placed++; }
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      let cnt = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && sapGrid[nr][nc].mine) cnt++;
      }
      sapGrid[r][c].adj = cnt;
    }
  }
  const wrap = document.getElementById('game-board-wrap');
  if (!wrap) return;
  wrap.innerHTML = `
    <div style="max-width:420px;margin:0 auto;text-align:center;">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
        <div style="display:flex;gap:6px;">
          <button class="btn-refresh ${size===8?'active-tool':''}" onclick="initSapperGame(8,10)">8×8 (10 💣)</button>
          <button class="btn-refresh ${size===10?'active-tool':''}" onclick="initSapperGame(10,16)">10×10 (16 💣)</button>
        </div>
        <button id="sap-flag-btn" class="btn-refresh" onclick="toggleSapperFlag()">🚩 Флаг: ВЫКЛ</button>
      </div>
      <div id="sap-grid" style="display:grid;grid-template-columns:repeat(${size}, 1fr);gap:4px;background:#121622;padding:8px;border-radius:12px;border:2px solid #2c354d;"></div>
      <div id="sap-status" style="margin-top:10px;"></div>
    </div>
  `;
  paintSapperGrid();
}

function toggleSapperFlag() {
  sapFlagMode = !sapFlagMode;
  const b = document.getElementById('sap-flag-btn');
  if (b) { b.textContent = sapFlagMode ? '🚩 Флаг: ВКЛ' : '🚩 Флаг: ВЫКЛ'; b.classList.toggle('active-tool', sapFlagMode); }
}

function paintSapperGrid() {
  const el = document.getElementById('sap-grid');
  if (!el) return;
  const numCols = { 1:'#6fa8ff', 2:'#2ecc71', 3:'#ff7875', 4:'#c9b8ff', 5:'#ffd966' };
  el.innerHTML = sapGrid.flat().map(cell => {
    let txt = '', bg = '#1e263d', fg = '#fff';
    if (cell.open) {
      bg = cell.mine ? '#5c1d1d' : '#121622';
      txt = cell.mine ? '💣' : (cell.adj || '');
      fg = numCols[cell.adj] || '#fff';
    } else if (cell.flag) {
      txt = '🚩';
    }
    return `<div onclick="clickSapperCell(${cell.r},${cell.c})" oncontextmenu="flagSapperCell(event,${cell.r},${cell.c});return false;"
                 style="aspect-ratio:1/1;border-radius:6px;background:${bg};color:${fg};border:1px solid #2f3b5c;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:15px;cursor:pointer;user-select:none;">${txt}</div>`;
  }).join('');
}

function flagSapperCell(e, r, c) {
  e.preventDefault();
  if (sapOver || sapGrid[r][c].open) return;
  sapGrid[r][c].flag = !sapGrid[r][c].flag;
  paintSapperGrid();
}

function clickSapperCell(r, c) {
  if (sapOver) return;
  const cell = sapGrid[r][c];
  if (sapFlagMode) { if (!cell.open) { cell.flag = !cell.flag; paintSapperGrid(); } return; }
  if (cell.flag || cell.open) return;

  if (cell.mine) {
    sapOver = true;
    sapGrid.flat().forEach(x => { if (x.mine) x.open = true; });
    paintSapperGrid();
    document.getElementById('sap-status').innerHTML = `<div class="banner warn">💥 Попалась мина! <button class="btn-refresh" style="margin-left:8px;" onclick="initSapperGame(${sapSize},${sapMines})">Ещё раз</button></div>`;
    return;
  }

  const stack = [[r, c]];
  while (stack.length) {
    const [cr, cc] = stack.pop();
    const cur = sapGrid[cr][cc];
    if (cur.open || cur.flag) continue;
    cur.open = true;
    if (cur.adj === 0) {
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const nr = cr + dr, nc = cc + dc;
        if (nr >= 0 && nr < sapSize && nc >= 0 && nc < sapSize && !sapGrid[nr][nc].open) stack.push([nr, nc]);
      }
    }
  }
  paintSapperGrid();

  const unopenedSafe = sapGrid.flat().filter(x => !x.mine && !x.open).length;
  if (unopenedSafe === 0) {
    sapOver = true;
    const sec = Math.max(1, Math.round((Date.now() - sapStartTs) / 1000));
    const score = Math.max(100, sapMines * 120 - sec * 3);
    document.getElementById('sap-status').innerHTML = `<div class="banner ok">🎉 Мезонин разминирован за ${sec} сек! Счёт: <b>${score} очк.</b></div>`;
    submitGameRecord('sapper', score);
  }
}

/* ── ИГРА 5: 🃏 Блэкджек 21 ── */
let bjChips = 500, bjBet = 50, bjPlayer = [], bjDealer = [], bjState = 'idle';

function initBlackjackGame() {
  bjChips = Math.max(100, bjChips); bjState = 'idle';
  renderBlackjackUI('Сделайте ставку и нажмите «Раздать»');
}

function bjDrawCard() {
  const ranks = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
  const suits = ['♠','♥','♦','♣'];
  return { r: ranks[Math.floor(Math.random() * ranks.length)], s: suits[Math.floor(Math.random() * suits.length)] };
}

function bjHandVal(hand) {
  let sum = 0, aces = 0;
  hand.forEach(c => {
    if (c.r === 'A') { sum += 11; aces++; }
    else if (['K','Q','J'].includes(c.r)) sum += 10;
    else sum += Number(c.r);
  });
  while (sum > 21 && aces > 0) { sum -= 10; aces--; }
  return sum;
}

function renderBlackjackUI(msg) {
  const wrap = document.getElementById('game-board-wrap');
  if (!wrap) return;
  const cardBadge = (c, hide) => hide
    ? `<span style="display:inline-flex;align-items:center;justify-content:center;width:48px;height:66px;border-radius:8px;background:#26314d;border:1px solid #49577a;font-weight:800;color:#6fa8ff;">WB</span>`
    : `<span style="display:inline-flex;align-items:center;justify-content:center;width:48px;height:66px;border-radius:8px;background:#fff;color:${['♥','♦'].includes(c.s)?'#d63031':'#12151c'};font-weight:900;font-size:17px;">${c.r}${c.s}</span>`;

  wrap.innerHTML = `
    <div style="max-width:440px;margin:0 auto;text-align:center;">
      <div style="font-size:15px;margin-bottom:12px;">Банк: <b style="color:#ffd966;font-size:18px;">${bjChips} фиш.</b> · Ставка: <b>${bjBet}</b></div>
      <div style="background:#121622;border:1px solid #2c354d;border-radius:12px;padding:12px;margin-bottom:10px;">
        <div style="font-size:12px;color:#8b93a7;margin-bottom:6px;">Дилер (${bjState === 'play' ? '?' : bjHandVal(bjDealer)})</div>
        <div style="display:flex;justify-content:center;gap:8px;min-height:66px;">${bjDealer.map((c, i) => cardBadge(c, bjState === 'play' && i === 1)).join('')}</div>
      </div>
      <div style="background:#121622;border:1px solid #2c354d;border-radius:12px;padding:12px;margin-bottom:12px;">
        <div style="font-size:12px;color:#8b93a7;margin-bottom:6px;">Ваша рука (${bjHandVal(bjPlayer)})</div>
        <div style="display:flex;justify-content:center;gap:8px;min-height:66px;">${bjPlayer.map(c => cardBadge(c, false)).join('')}</div>
      </div>
      <div style="font-size:13px;color:#4ecdc4;font-weight:700;margin-bottom:10px;">${PULS.esc(msg)}</div>
      <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
        ${bjState === 'play'
          ? `<button class="btn-add" onclick="bjHit()">➕ Ещё</button><button class="btn-refresh" style="border-color:#2ecc71;color:#2ecc71;" onclick="bjStand()">✋ Хватит</button>`
          : `<button class="btn-add" onclick="bjDeal()">🃏 Раздать (${bjBet} фиш.)</button>`}
      </div>
    </div>
  `;
}

function bjDeal() {
  if (bjChips < bjBet) bjChips = 300;
  bjChips -= bjBet;
  bjPlayer = [bjDrawCard(), bjDrawCard()];
  bjDealer = [bjDrawCard(), bjDrawCard()];
  bjState = 'play';
  if (bjHandVal(bjPlayer) === 21) { bjStand(); return; }
  renderBlackjackUI('Ваш ход: «Ещё» или «Хватит»');
}

function bjHit() {
  if (bjState !== 'play') return;
  bjPlayer.push(bjDrawCard());
  if (bjHandVal(bjPlayer) > 21) { bjState = 'idle'; renderBlackjackUI('Перебор! Вы проиграли ставку.'); }
  else renderBlackjackUI('Ваш ход');
}

function bjStand() {
  bjState = 'idle';
  while (bjHandVal(bjDealer) < 17) bjDealer.push(bjDrawCard());
  const p = bjHandVal(bjPlayer), d = bjHandVal(bjDealer);
  if (p > 21) { renderBlackjackUI('Перебор!'); return; }
  if (d > 21 || p > d) {
    bjChips += bjBet * 2;
    submitGameRecord('blackjack', bjChips);
    renderBlackjackUI(`🎉 Победа! ${p} против ${d}. Выигрыш +${bjBet * 2}`);
  } else if (p === d) {
    bjChips += bjBet;
    renderBlackjackUI(`🤝 Ничья (${p}:${d}). Ставка возвращена.`);
  } else {
    renderBlackjackUI(`Дилер выиграл (${d} против ${p}).`);
  }
}

/* ── ИГРА 6: 🎲 Кости 1000 ── */
let diceBank = 0, diceTurn = 0, diceVals = [1, 2, 3, 4, 5];

function initDiceGame() {
  diceBank = 0; diceTurn = 0; diceVals = [1, 2, 3, 4, 5];
  renderDiceUI('Нажмите «Бросить кубики», чтобы набрать 1000 очков!');
}

function renderDiceUI(msg) {
  const wrap = document.getElementById('game-board-wrap');
  if (!wrap) return;
  const faces = ['','⚀','⚁','⚂','⚃','⚄','⚅'];
  wrap.innerHTML = `
    <div style="max-width:420px;margin:0 auto;text-align:center;">
      <div style="display:flex;justify-content:space-around;margin-bottom:12px;">
        <div>В банке: <b style="color:#2ecc71;font-size:18px;">${diceBank} / 1000</b></div>
        <div>За ход: <b style="color:#ffd966;font-size:18px;">+${diceTurn}</b></div>
      </div>
      <div style="display:flex;justify-content:center;gap:10px;font-size:48px;margin:14px 0;">
        ${diceVals.map(v => `<span style="background:#121622;border:1px solid #2c354d;border-radius:12px;padding:4px 10px;">${faces[v]}</span>`).join('')}
      </div>
      <div style="font-size:13px;color:#c9d6ff;margin-bottom:12px;">${PULS.esc(msg)}</div>
      <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
        <button class="btn-add" onclick="rollDiceTurn()">🎲 Бросить кубики</button>
        <button class="btn-refresh" style="border-color:#2ecc71;color:#2ecc71;" onclick="bankDiceTurn()" ${diceTurn === 0 ? 'disabled' : ''}>💰 Забрать в банк</button>
      </div>
    </div>
  `;
}

function rollDiceTurn() {
  diceVals = Array.from({ length: 5 }, () => 1 + Math.floor(Math.random() * 6));
  const counts = [0,0,0,0,0,0,0];
  diceVals.forEach(v => counts[v]++);
  let pts = 0;
  for (let n = 1; n <= 6; n++) {
    if (counts[n] >= 3) {
      pts += (n === 1 ? 1000 : n * 100) * (counts[n] - 2);
      counts[n] = 0;
    }
  }
  pts += counts[1] * 100 + counts[5] * 50;
  if (pts === 0) {
    diceTurn = 0;
    renderDiceUI('💥 Болт (0 очков)! Накопленное за ход сгорело.');
  } else {
    diceTurn += pts;
    renderDiceUI(`Выпало +${pts} очк.! Забрать в банк или рискнуть ещё?`);
  }
}

function bankDiceTurn() {
  if (!diceTurn) return;
  diceBank += diceTurn;
  diceTurn = 0;
  submitGameRecord('dice', diceBank);
  if (diceBank >= 1000) {
    const winScore = diceBank;
    diceBank = 0;
    renderDiceUI(`🏆 Поздравляем! Вы набрали ${winScore} очков!`);
  } else {
    renderDiceUI(`Очки сохранены в банк (${diceBank}). Бросайте снова!`);
  }
}

/* ── ИГРА 7: 🧠 Саймон (Повтори цепочку) ── */
let simonSeq = [], simonUserIdx = 0, simonLock = false;

function initSimonGame() {
  simonSeq = []; simonUserIdx = 0; simonLock = false;
  const wrap = document.getElementById('game-board-wrap');
  if (!wrap) return;
  const pads = [
    { id: 0, color: '#ff4d4f', label: '1' },
    { id: 1, color: '#2ecc71', label: '2' },
    { id: 2, color: '#409cff', label: '3' },
    { id: 3, color: '#ffd966', label: '4' }
  ];
  wrap.innerHTML = `
    <div style="max-width:340px;margin:0 auto;text-align:center;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>Уровень цепочки: <b id="simon-lvl" style="color:#4ecdc4;font-size:18px;">0</b></div>
        <button class="btn-add" onclick="startSimonRound()">▶ Начать</button>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        ${pads.map(p => `<div id="simon-pad-${p.id}" onclick="pressSimonPad(${p.id})" style="height:105px;border-radius:16px;background:${p.color};opacity:0.35;cursor:pointer;transition:opacity .15s, transform .15s;"></div>`).join('')}
      </div>
      <div id="simon-msg" style="font-size:13px;color:#c9d6ff;margin-top:12px;">Нажмите «Начать» и запомните порядок вспышек</div>
    </div>
  `;
}

function flashSimonPad(id) {
  const el = document.getElementById('simon-pad-' + id);
  if (!el) return;
  el.style.opacity = '1'; el.style.transform = 'scale(1.04)';
  setTimeout(() => { el.style.opacity = '0.35'; el.style.transform = ''; }, 340);
}

function startSimonRound() {
  simonSeq = [];
  nextSimonStep();
}

function nextSimonStep() {
  simonSeq.push(Math.floor(Math.random() * 4));
  simonUserIdx = 0; simonLock = true;
  const lvlEl = document.getElementById('simon-lvl');
  if (lvlEl) lvlEl.textContent = String(simonSeq.length);
  const msgEl = document.getElementById('simon-msg');
  if (msgEl) msgEl.textContent = 'Запоминайте последовательность…';

  simonSeq.forEach((padId, i) => {
    setTimeout(() => flashSimonPad(padId), 450 * (i + 1));
  });
  setTimeout(() => {
    simonLock = false;
    if (msgEl) msgEl.textContent = 'Ваш черёд — повторите!';
  }, 450 * (simonSeq.length + 1));
}

function pressSimonPad(id) {
  if (simonLock || !simonSeq.length) return;
  flashSimonPad(id);
  if (simonSeq[simonUserIdx] !== id) {
    const reached = Math.max(0, simonSeq.length - 1);
    const msgEl = document.getElementById('simon-msg');
    if (msgEl) msgEl.textContent = `❌ Ошибка! Вы прошли ${reached} ур. Нажмите «Начать» заново.`;
    if (reached > 0) submitGameRecord('simon', reached);
    simonSeq = [];
    return;
  }
  simonUserIdx++;
  if (simonUserIdx === simonSeq.length) {
    submitGameRecord('simon', simonSeq.length);
    setTimeout(nextSimonStep, 600);
  }
}

/* ── ИГРА 8: 🚢 Морской бой ПБ2П (8×8) ── */
let bsBoard = [], bsShots = 0, bsHits = 0, bsTotalTargets = 10, bsOver = false;

function initBattleshipGame() {
  bsShots = 0; bsHits = 0; bsOver = false;
  bsBoard = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ ship: false, hit: false })));
  let placed = 0;
  while (placed < bsTotalTargets) {
    const r = Math.floor(Math.random() * 8), c = Math.floor(Math.random() * 8);
    if (!bsBoard[r][c].ship) { bsBoard[r][c].ship = true; placed++; }
  }
  const wrap = document.getElementById('game-board-wrap');
  if (!wrap) return;
  wrap.innerHTML = `
    <div style="max-width:380px;margin:0 auto;text-align:center;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div style="font-size:14px;">Найдено паллет: <b id="bs-hits" style="color:#2ecc71;">0 / ${bsTotalTargets}</b> · Выстрелов: <b id="bs-shots">0</b></div>
        <button class="btn-refresh" onclick="initBattleshipGame()">🔄 Заново</button>
      </div>
      <div id="bs-grid" style="display:grid;grid-template-columns:repeat(8, 1fr);gap:4px;background:#121622;padding:8px;border-radius:12px;border:2px solid #2c354d;"></div>
      <div id="bs-status" style="margin-top:10px;"></div>
    </div>
  `;
  paintBattleshipGrid();
}

function paintBattleshipGrid() {
  const el = document.getElementById('bs-grid');
  if (!el) return;
  el.innerHTML = bsBoard.map((row, r) => row.map((cell, c) => {
    const bg = !cell.hit ? '#1e263d' : (cell.ship ? 'rgba(46,204,113,0.28)' : '#121622');
    const txt = !cell.hit ? '' : (cell.ship ? '📦' : '•');
    return `<div onclick="shootBattleship(${r},${c})" style="aspect-ratio:1/1;border-radius:6px;background:${bg};border:1px solid #2f3b5c;display:flex;align-items:center;justify-content:center;font-size:16px;cursor:pointer;color:#6fa8ff;">${txt}</div>`;
  }).join('')).join('');
}

function shootBattleship(r, c) {
  if (bsOver || bsBoard[r][c].hit) return;
  bsBoard[r][c].hit = true; bsShots++;
  if (bsBoard[r][c].ship) bsHits++;
  const hEl = document.getElementById('bs-hits'), sEl = document.getElementById('bs-shots');
  if (hEl) hEl.textContent = `${bsHits} / ${bsTotalTargets}`;
  if (sEl) sEl.textContent = String(bsShots);
  paintBattleshipGrid();
  if (bsHits === bsTotalTargets) {
    bsOver = true;
    const score = Math.max(100, 1000 - (bsShots - bsTotalTargets) * 20);
    document.getElementById('bs-status').innerHTML = `<div class="banner ok">🎉 Все 10 паллет найдены за ${bsShots} выстрелов! Счёт: <b>${score} очк.</b></div>`;
    submitGameRecord('battleship', score);
  }
}

/* ── ИГРА 9: ⭕ 5 в ряд (10×10 против бота) ── */
let gmBoard = [], gmOver = false, gmWins = 0;

function initGomokuGame() {
  gmOver = false;
  gmBoard = Array.from({ length: 10 }, () => Array(10).fill(''));
  const wrap = document.getElementById('game-board-wrap');
  if (!wrap) return;
  wrap.innerHTML = `
    <div style="max-width:400px;margin:0 auto;text-align:center;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <div style="font-size:14px;">Ваши победы: <b style="color:#ffd966;">${gmWins}</b> (Соберите 5 🔵 в ряд)</div>
        <button class="btn-refresh" onclick="initGomokuGame()">🔄 Новая партия</button>
      </div>
      <div id="gm-grid" style="display:grid;grid-template-columns:repeat(10, 1fr);gap:3px;background:#121622;padding:6px;border-radius:12px;border:2px solid #2c354d;"></div>
      <div id="gm-status" style="margin-top:10px;"></div>
    </div>
  `;
  paintGomokuGrid();
}

function paintGomokuGrid() {
  const el = document.getElementById('gm-grid');
  if (!el) return;
  el.innerHTML = gmBoard.map((row, r) => row.map((v, c) => `<div onclick="playGomokuCell(${r},${c})" style="aspect-ratio:1/1;border-radius:5px;background:#1b2236;border:1px solid #2c354d;display:flex;align-items:center;justify-content:center;font-size:15px;cursor:pointer;">${v}</div>`).join('')).join('');
}

function checkGomokuWin(sym) {
  const dirs = [[1,0],[0,1],[1,1],[1,-1]];
  for (let r = 0; r < 10; r++) for (let c = 0; c < 10; c++) {
    if (gmBoard[r][c] !== sym) continue;
    for (const [dr, dc] of dirs) {
      let k = 1;
      while (k < 5 && gmBoard[r + dr * k] && gmBoard[r + dr * k][c + dc * k] === sym) k++;
      if (k === 5) return true;
    }
  }
  return false;
}

function playGomokuCell(r, c) {
  if (gmOver || gmBoard[r][c]) return;
  gmBoard[r][c] = '🔵';
  paintGomokuGrid();
  if (checkGomokuWin('🔵')) {
    gmOver = true; gmWins++;
    document.getElementById('gm-status').innerHTML = `<div class="banner ok">🎉 Вы собрали 5 в ряд! Побед подряд: <b>${gmWins}</b></div>`;
    submitGameRecord('gomoku', gmWins);
    return;
  }
  // Ход бота: ставит рядом с игроком или в центр
  const empty = [];
  for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) if (!gmBoard[i][j]) empty.push([i, j]);
  if (!empty.length) { gmOver = true; return; }
  empty.sort((a, b) => (Math.abs(a[0] - r) + Math.abs(a[1] - c)) - (Math.abs(b[0] - r) + Math.abs(b[1] - c)));
  const pick = empty[Math.floor(Math.random() * Math.min(4, empty.length))];
  gmBoard[pick[0]][pick[1]] = '🔴';
  paintGomokuGrid();
  if (checkGomokuWin('🔴')) {
    gmOver = true;
    document.getElementById('gm-status').innerHTML = `<div class="banner warn">🔴 Бот собрал 5 в ряд! Попробуйте ещё раз.</div>`;
  }
}
