const FINDER_URL = "https://heykids.lucas0li0825.workers.dev/";
const JSON_URL = "https://lillukey.github.io/crazygames/games.json";

let CACHED_GAMES = null;
let currentResults = [];
const launcherView = document.getElementById('launcherView');
const playerView = document.getElementById('playerView');
const gameFrame = document.getElementById('gameFrame');
const backToLauncherBtn = document.getElementById('backToLauncherBtn');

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

function openGameInFrame(targetUrl) {
  launcherView.style.display = 'none';
  playerView.style.display = 'flex';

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

backToLauncherBtn.addEventListener('click', () => {
  try {
    gameFrame.contentWindow.location.replace('about:blank');
  } catch (e) {
    gameFrame.src = 'about:blank';
  }
  playerView.style.display = 'none';
  launcherView.style.display = 'block';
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
