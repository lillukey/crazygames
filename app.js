const FINDER_URL = "https://heykids.lucas0li0825.workers.dev" + "/";
const JSON_URL = "https://lillukey.github.io/crazygames/games.json";

let CACHED_GAMES = null;
let currentResults = [];
let navHistory = [];
let navIndex = -1;
let searchDebounceTimer = null;
const HOME_COUNT = 50;    // games shown before searching
const SEARCH_LIMIT = 25;  // most search results shown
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

function decodeHtmlEntities(str) {
  if (!str) return "";
  return String(str)
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(new RegExp("&" + "#0?39;|" + "&" + "apos;", "g"), "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function formatDisplayTitle(rawTitle) {
  const decoded = decodeHtmlEntities(rawTitle);
  if (!decoded) return "Game";
  if (decoded.includes('-') && !decoded.includes(' ')) {
    return decoded
      .split('-')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }
  return decoded;
}

function normalizeGameUrl(url) {
  if (!url) return "";
  const s = String(url).split('#')[0];
  if (!s.includes('/game/') && s.includes('?')) return s;
  return s.split('?')[0].replace(/\/+$/, "");
}

function normalizeImageUrl(rawImg, targetWidth = 360) {
  if (!rawImg || typeof rawImg !== "string") return "";
  const decoded = decodeHtmlEntities(rawImg);
  return decoded.replace(/([?&]width=)\d+/i, `$1${targetWidth}`);
}

function updateNavButtons() {
  if (navBackBtn) navBackBtn.disabled = navIndex <= 0;
  if (navForwardBtn) navForwardBtn.disabled = navIndex >= navHistory.length - 1;
}

function portalTitle(url) {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    if (parts.includes('game')) return '';
    const last = decodeURIComponent(parts.pop() || 'CrazyGames');
    return last.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  } catch (e) {
    return '';
  }
}

function setNavMeta(targetUrl, fallbackTitle = "Game") {
  const clean = normalizeGameUrl(targetUrl);
  const match = (CACHED_GAMES || []).find(g => normalizeGameUrl(g.url) === clean);

  const title = match ? match.title : (portalTitle(clean) || fallbackTitle);
  if (navTitle) navTitle.textContent = formatDisplayTitle(title);

  if (navThumb) {
    if (match && match.img) {
      navThumb.src = normalizeImageUrl(match.img, 160);
      navThumb.style.display = 'block';
    } else {
      const slug = (clean.split('/game/')[1] || '').replace(/\/+$/, '');
      if (slug) {
        navThumb.src = "https://" + "imgs" + ".crazygames" + ".com/" + slug + "_16x9/" + slug + "_16x9-cover.png?width=160";
        navThumb.style.display = 'block';
      } else {
        navThumb.style.display = 'none';
      }
    }
  }
}

if (navThumb) {
  navThumb.onerror = function () {
    this.style.display = 'none';
  };
}
function navigateFrameWithReplace(finderFullUrl) {
  try {
    gameFrame.contentWindow.location.replace(finderFullUrl);
  } catch (e) {
    gameFrame.src = finderFullUrl;
  }
}

function openGameInFrame(targetUrl, title = "Game", pushToHistory = true) {
  const cleanUrl = normalizeGameUrl(targetUrl);
  if (!cleanUrl) return;

  launcherView.style.display = 'none';
  playerView.style.display = 'flex';
  setNavMeta(cleanUrl, title);

  if (pushToHistory) {
    if (navHistory[navIndex]?.url !== cleanUrl) {
      navHistory = navHistory.slice(0, navIndex + 1);
      navHistory.push({ url: cleanUrl, title });
      navIndex = navHistory.length - 1;
    }
  }

  updateNavButtons();
  navigateFrameWithReplace(FINDER_URL + cleanUrl);
}

function recordExternalNav(rawUrl, kind = "push") {
  const url = normalizeGameUrl(rawUrl);
  let host = '';
  try { host = new URL(url).hostname; } catch (e) { return; }
  if (host !== "www." + "crazygames.com" && !host.endsWith("1001juegos.com")) return;

  const title = url.split('/game/')[1] || portalTitle(url) || 'Game';
  setNavMeta(url, title);

  if (navHistory[navIndex]?.url !== url) {
    if (kind === "pop" && navHistory[navIndex - 1]?.url === url) navIndex--;
    else if (kind === "pop" && navHistory[navIndex + 1]?.url === url) navIndex++;
    else if (kind === "replace" && navIndex >= 0) navHistory[navIndex] = { url, title };
    else {
      navHistory = navHistory.slice(0, navIndex + 1);
      navHistory.push({ url, title });
      navIndex = navHistory.length - 1;
    }
  }
  updateNavButtons();
}

if (navBackBtn) {
  navBackBtn.addEventListener('click', () => {
    if (navIndex > 0) {
      navIndex--;
      const entry = navHistory[navIndex];
      openGameInFrame(entry.url, entry.title, false);
    }
  });
}

if (navForwardBtn) {
  navForwardBtn.addEventListener('click', () => {
    if (navIndex < navHistory.length - 1) {
      navIndex++;
      const entry = navHistory[navIndex];
      openGameInFrame(entry.url, entry.title, false);
    }
  });
}

if (navReloadBtn) {
  navReloadBtn.addEventListener('click', () => {
    if (navIndex >= 0 && navHistory[navIndex]) {
      navigateFrameWithReplace(FINDER_URL + navHistory[navIndex].url);
    }
  });
}

if (navHomeBtn) {
  navHomeBtn.addEventListener('click', () => {
    navigateFrameWithReplace('about:blank');
    playerView.style.display = 'none';
    launcherView.style.display = 'block';
    navHistory = [];
    navIndex = -1;
    updateNavButtons();
  });
}

window.addEventListener('message', (event) => {
  if (event.source !== gameFrame.contentWindow) return;
  const data = event.data;
  if (data?.type !== 'CG_NAV_CHANGE' || !data.url) return;
  let incoming = String(data.url);
  if (incoming.startsWith(FINDER_URL)) incoming = incoming.slice(FINDER_URL.length);
  recordExternalNav(incoming, data.kind);
});
// Load & Fuzzy Search Catalog
async function loadGamesList() {
  if (CACHED_GAMES) return CACHED_GAMES;
  const res = await fetch(JSON_URL);
  if (!res.ok) return [];
  const data = await res.json();
  CACHED_GAMES = Array.isArray(data) ? data : [];
  return CACHED_GAMES;
}

function editDistance(a, b) {
  const maxAllowedDiff = Math.max(4, Math.floor(Math.max(a.length, b.length) * 0.4));
  if (Math.abs(a.length - b.length) > maxAllowedDiff) return 99;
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

async function search_games(query, limit = SEARCH_LIMIT) {
  const clean = (query || "").toLowerCase().trim();
  const games = await loadGamesList();
  if (!clean) return games.slice(0, HOME_COUNT);

  const cleanStripped = clean.replace(/[^a-z0-9]/g, "");
  const queryTokens = clean.split(/[\s.-]+/).filter(Boolean);
  const scored = [];

  for (let idx = 0; idx < games.length; idx++) {
    const game = games[idx];
    const title = decodeHtmlEntities(game.title || "").toLowerCase();
    const titleStripped = title.replace(/[^a-z0-9]/g, "");
    const slug = ((game.url || "").split("/game/")[1] || "").toLowerCase();
    const titleWords = title.split(/[\s.-]+/).filter(Boolean);
    let score = 0;

    if (title === clean || slug === clean || (cleanStripped && titleStripped === cleanStripped)) {
      score = 120;
    } else if (
      title.startsWith(clean) ||
      slug.startsWith(clean) ||
      (cleanStripped && titleStripped.startsWith(cleanStripped))
    ) {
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
            const sim = maxLen > 0 ? 1 - dist / maxLen : 0;
            if (sim >= 0.65) {
              bestWordMatch = Math.max(bestWordMatch, Math.round(sim * 45));
            }
          }
        }
        tokenScore += bestWordMatch;
      }

      let wholeScore = 0;
      if (cleanStripped.length > 0 && titleStripped.length > 0) {
        if (titleStripped.includes(cleanStripped)) {
          wholeScore = 75;
        } else {
          const wholeDist = editDistance(cleanStripped, titleStripped);
          const wholeSim = 1 - wholeDist / Math.max(cleanStripped.length, titleStripped.length);
          wholeScore = wholeSim >= 0.62 ? Math.round(wholeSim * 80) : 0;
        }
      }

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
    img.alt = decodeHtmlEntities(game.title || 'Game thumbnail');
    img.loading = 'lazy';

    const thumbUrl = normalizeImageUrl(game.img, 360);
    if (thumbUrl) {
      img.src = thumbUrl;
      img.onerror = function () {
        this.style.opacity = '0.15';
      };
    } else {
      img.style.opacity = '0.15';
    }

    const nameDiv = document.createElement('div');
    nameDiv.className = 'game-name';
    nameDiv.textContent = formatDisplayTitle(game.title);

    card.appendChild(img);
    card.appendChild(nameDiv);

    card.addEventListener('click', () => {
      if (game.url) openGameInFrame(game.url, game.title);
    });

    gamesGrid.appendChild(card);
  });
}

async function updateDisplay() {
  const query = searchBox.value.trim();
  currentResults = await search_games(query, SEARCH_LIMIT);

  if (!query) {
    sectionTitle.textContent = 'Popular Games';
    statusEl.textContent = `Showing top ${currentResults.length} popular games`;
  } else {
    sectionTitle.textContent = `Results for "${query}"`;
    statusEl.textContent = `Found ${currentResults.length} match(es)`;
  }

  renderCards(currentResults);
}

searchBox.addEventListener('input', () => {
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(updateDisplay, 100);
});

async function launchTopResult() {
  clearTimeout(searchDebounceTimer);
  await updateDisplay();
  const top = currentResults[0];
  if (top?.url) openGameInFrame(top.url, top.title);
}

searchBtn.addEventListener('click', launchTopResult);
searchBox.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') launchTopResult();
});

updateDisplay();
