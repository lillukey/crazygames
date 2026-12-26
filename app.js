const FINDER_URL = "https://heykids.lucas0li0825.workers.dev/";
const JSON_URL = "https://lillukey.github.io/crazygames/games.json";

let CACHED_GAMES = null;
let currentResults = [];
let navHistory = [];
let navIndex = -1;

const launcherView = document.getElementById('launcherView');
const playerView = document.getElementById('playerView');
const gameFrame = document.getElementById('gameFrame');
const navBackBtn = document.getElementById('navBackBtn');
const navForwardBtn = document.getElementById('navForwardBtn');
const navReloadBtn = document.getElementById('navReloadBtn');
const navHomeBtn = document.getElementById('navHomeBtn');
const navThumb = document.getElementById('navThumb');
const navTitle = document.getElementById('navTitle');

const searchBox = document.getElementById('searchBox');
const searchBtn = document.getElementById('searchBtn');
const statusEl = document.getElementById('status');
const sectionTitle = document.getElementById('sectionTitle');
const gamesGrid = document.getElementById('gamesGrid');

function formatDisplayTitle(rawTitle) {
  if (rawTitle.includes('-') && !rawTitle.includes(' ')) {
    return rawTitle.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }
  return rawTitle;
}

function updateNavButtons() {
  navBackBtn.disabled = navIndex <= 0;
  navForwardBtn.disabled = navIndex >= navHistory.length - 1;
}

function setNavMeta(targetUrl, fallbackTitle = "Game") {
  const clean = targetUrl.replace(/\/$/, "");
  const match = (CACHED_GAMES || []).find(g => g.url.replace(/\/$/, "") === clean);

  const title = match ? match.title : fallbackTitle;
  navTitle.textContent = formatDisplayTitle(title);

  if (match && match.img) {
    navThumb.src = match.img.replace("width=100", "width=160");
    navThumb.style.display = 'block';
  } else {
    navThumb.style.display = 'none';
  }
}

function openGameInFrame(targetUrl, title = "Game", pushToHistory = true) {
  launcherView.style.display = 'none';
  playerView.style.display = 'flex';
  setNavMeta(targetUrl, title);

  if (pushToHistory) {
    navHistory = navHistory.slice(0, navIndex + 1);
    navHistory.push({ url: targetUrl, title });
    navIndex = navHistory.length - 1;
  }

  updateNavButtons();

  // Use location.replace inside the iframe so it never pollutes the main browser's Back/Forward stack
  const fullProxyUrl = FINDER_URL + targetUrl;
  try {
    if (gameFrame.contentWindow && gameFrame.contentWindow.location.href !== "about:blank") {
      gameFrame.contentWindow.location.replace(fullProxyUrl);
      return;
    }
  } catch (e) {}
  gameFrame.src = fullProxyUrl;
}

navReloadBtn.addEventListener('click', () => {
  if (navIndex >= 0 && navHistory[navIndex]) {
    const fullProxyUrl = FINDER_URL + navHistory[navIndex].url;
    try {
      gameFrame.contentWindow.location.replace(fullProxyUrl);
    } catch (e) {
      gameFrame.src = fullProxyUrl;
    }
  }
});

navHomeBtn.addEventListener('click', () => {
  try {
    gameFrame.contentWindow.location.replace('about:blank');
  } catch (e) {
    gameFrame.src = 'about:blank';
  }
  playerView.style.display = 'none';
  launcherView.style.display = 'block';
  navHistory = [];
  navIndex = -1;
  updateNavButtons();
});

// Sync history & top bar on full iframe page loads
gameFrame.addEventListener('load', () => {
  try {
    const frameHref = gameFrame.contentWindow.location.href;
    if (frameHref && frameHref.startsWith(FINDER_URL)) {
      const cleanUrl = frameHref.slice(FINDER_URL.length).split('?')[0].split('#')[0];
      const slug = (cleanUrl.split('/game/')[1] || '').replace(/\/$/, '');
      setNavMeta(cleanUrl, slug || 'Game');

      if (navHistory[navIndex]?.url !== cleanUrl) {
        navHistory = navHistory.slice(0, navIndex + 1);
        navHistory.push({ url: cleanUrl, title: slug || 'Game' });
        navIndex = navHistory.length - 1;
        updateNavButtons();
      }
    }
  } catch (e) {}
});

// Sync history & top bar on React Router SPA navigation (pushState)
window.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CG_NAV_CHANGE' && event.data.url) {
    let incoming = event.data.url;
    if (incoming.startsWith(FINDER_URL)) {
      incoming = incoming.slice(FINDER_URL.length);
    }

    if (incoming.includes('/game/')) {
      const cleanUrl = incoming.split('?')[0].split('#')[0];
      const slug = (cleanUrl.split('/game/')[1] || '').replace(/\/$/, '');
      setNavMeta(cleanUrl, slug || 'Game');

      if (navHistory[navIndex]?.url !== cleanUrl) {
        navHistory = navHistory.slice(0, navIndex + 1);
        navHistory.push({ url: cleanUrl, title: slug || 'Game' });
        navIndex = navHistory.length - 1;
        updateNavButtons();
      }
    }
  }
});

// Load & Fuzzy Search Catalog
async function loadGamesList() {
  if (CACHED_GAMES) return CACHED_GAMES;
  const res = await fetch(JSON_URL);
  if (!res.ok) return [];
  CACHED_GAMES = await res.json();
  return CACHED_GAMES;
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 4) return 99;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

async function search_games(query, limit = 36) {
  const clean = (query || "").toLowerCase().trim();
  const games = await loadGamesList();
  if (!clean) return games.slice(0, limit);

  const cleanStripped = clean.replace(/[^a-z0-9]/g, "");
  const queryTokens = clean.split(/[\s.-]+/).filter(Boolean);
  const scored = [];

  for (let idx = 0; idx < games.length; idx++) {
    const game = games[idx];
    const title = game.title.toLowerCase();
    const titleStripped = title.replace(/[^a-z0-9]/g, "");
    const slug = (game.url.split("/game/")[1] || "").toLowerCase();
    const titleWords = title.split(/[\s.-]+/).filter(Boolean);
    let score = 0;

    if (title === clean || slug === clean || titleStripped === cleanStripped) {
      score = 120;
    } else if (title.startsWith(clean) || slug.startsWith(clean) || titleStripped.startsWith(cleanStripped)) {
      score = 100;
    } else if (title.includes(clean) || slug.includes(clean)) {
      score = 85;
    } else {
      let tokenScore = 0;
      for (const qToken of queryTokens) {
        let bestWordMatch = 0;
        for (const tWord of titleWords) {
          if (tWord.startsWith(qToken)) {
            bestWordMatch = Math.max(bestWordMatch, 40);
          } else {
            const dist = editDistance(qToken, tWord);
            const maxLen = Math.max(qToken.length, tWord.length);
            const sim = 1 - dist / maxLen;
            if (sim >= 0.65) {
              bestWordMatch = Math.max(bestWordMatch, Math.round(sim * 45));
            }
          }
        }
        tokenScore += bestWordMatch;
      }

      const wholeDist = editDistance(cleanStripped, titleStripped);
      const wholeSim = 1 - wholeDist / Math.max(cleanStripped.length, titleStripped.length);
      const wholeScore = wholeSim >= 0.62 ? Math.round(wholeSim * 80) : 0;
      score = Math.max(tokenScore, wholeScore);
    }

    if (score >= 35) {
      const popularityBonus = Math.max(0, 10 - Math.floor(idx / 50));
      scored.push({ ...game, score: score + popularityBonus });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

function renderCards(games) {
  gamesGrid.innerHTML = '';
  if (games.length === 0) {
    gamesGrid.innerHTML = '<div style="color: #94a3b8; grid-column: 1 / -1;">No matching games found.</div>';
    return;
  }

  games.forEach(game => {
    const card = document.createElement('div');
    card.className = 'game-card';

    const img = document.createElement('img');
    img.className = 'game-thumb';
    img.alt = game.title;
    img.loading = 'lazy';

    if (game.img) {
      img.src = game.img.replace("width=100", "width=360");
      img.onerror = function() { this.style.opacity = '0.15'; };
    } else {
      img.style.opacity = '0.15';
    }

    const nameDiv = document.createElement('div');
    nameDiv.className = 'game-name';
    nameDiv.textContent = formatDisplayTitle(game.title);

    card.appendChild(img);
    card.appendChild(nameDiv);

    card.addEventListener('click', () => {
      openGameInFrame(game.url, game.title);
    });

    gamesGrid.appendChild(card);
  });
}

async function updateDisplay() {
  const query = searchBox.value.trim();
  currentResults = await search_games(query, 36);

  if (!query) {
    sectionTitle.textContent = 'Popular Games';
    statusEl.textContent = `Showing top ${currentResults.length} popular games`;
  } else {
    sectionTitle.textContent = `Results for "${query}"`;
    statusEl.textContent = `Found ${currentResults.length} match(es)`;
  }

  renderCards(currentResults);
}

searchBox.addEventListener('input', updateDisplay);
searchBtn.addEventListener('click', () => {
  if (currentResults.length > 0) openGameInFrame(currentResults[0].url, currentResults[0].title);
});
searchBox.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && currentResults.length > 0) openGameInFrame(currentResults[0].url, currentResults[0].title);
});

updateDisplay();
