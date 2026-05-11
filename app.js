/* ============================================================
   DiversiAI — app.js
   Frontend logic: chat, portfolio builder, charts, stock quote
   ============================================================ */

// ── State ──────────────────────────────────────────────────
let conversationHistory = [];
let holdings            = [];    // [{name, allocation, type}]
let portfolioContext    = '';
let donutChart          = null;
let pieChart            = null;

// ── Asset type colours ──────────────────────────────────────
const TYPE_COLORS = {
  stock:       '#4a9eff',
  etf:         '#2dd68a',
  bond:        '#c8982a',
  crypto:      '#f25c5c',
  commodity:   '#f0a020',
  real_estate: '#b47ef5',
  cash:        '#5a6a88',
  other:       '#3a4a62',
};

// ══════════════════════════════════════════════════════════════
//  INIT
// ══════════════════════════════════════════════════════════════
window.addEventListener('DOMContentLoaded', () => {
  currentChatId = genId();   // fresh session ID on load
  showWelcome();
  loadTicker();
  setInterval(loadTicker, 60000);  // refresh ticker every 60 seconds
  renderRecentChats();             // show any saved sessions
});

// ══════════════════════════════════════════════════════════════
//  REAL-TIME INDIAN MARKET TICKER
// ══════════════════════════════════════════════════════════════
async function loadTicker() {
  try {
    const res  = await fetch('/ticker');
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) return;

    const track = document.getElementById('ticker-inner');
    if (!track) return;

    // Build ticker items — duplicate for seamless loop
    const items = data.map(item => {
      const arrow = item.up ? '▲' : '▼';
      const cls   = item.up ? 'up' : 'dn';
      const sign  = item.up ? '+' : '';
      return `<span>${item.name} &nbsp;<b>${item.price}</b>&nbsp;<em class="${cls}">${arrow} ${sign}${item.changePct}%</em></span>`;
    }).join('');

    track.innerHTML = items + items; // duplicate for seamless CSS scroll loop
  } catch (e) {
    console.warn('Ticker load failed:', e);
  }
}

function showWelcome() {
  appendBot(`
    <strong>Hi! I'm DiversiAI — your Smart Investment Diversification Guide for the Indian Market. 🇮🇳</strong><br><br>
    I specialize in <em>Indian portfolio analysis</em> — NIFTY, SENSEX, mutual funds, SIP, ELSS, SGBs, REITs and more.
    Here's what I can help you with:<br><br>
    <span class="tag">NSE/BSE Stocks</span>
    <span class="tag">Mutual Funds & SIP</span>
    <span class="tag">ELSS & Tax Saving</span>
    <span class="tag">Gold (SGBs)</span>
    <span class="tag">Sector Diversification</span>
    <span class="tag">NPS & PPF</span><br><br>
    💡 <strong>Tip:</strong> Use the <em>Portfolio Builder</em> on the left to enter your holdings,
    then click <em>⚡ Analyze & Get AI Advice</em> for personalized Indian market recommendations.
    Or just type your question below!
  `);
}

// ══════════════════════════════════════════════════════════════
//  CHAT
// ══════════════════════════════════════════════════════════════
function chip(btn) {
  sendText(btn.textContent.trim());
}

function sendMessage() {
  const ta   = document.getElementById('user-input');
  const text = ta.value.trim();
  if (!text) return;
  ta.value = '';
  autoResize(ta);
  sendText(text);
}

// Keywords that signal the user wants their portfolio analyzed
const ANALYZE_INTENTS = [
  'analyze my portfolio', 'analyse my portfolio',
  'check my portfolio', 'review my portfolio',
  'analyze portfolio', 'analyse portfolio',
  'review my holdings', 'check my holdings',
  'analyze my holdings', 'what do you think of my portfolio',
  'evaluate my portfolio', 'assess my portfolio',
  'look at my portfolio', 'portfolio analysis',
];

function isAnalyzeIntent(text) {
  const lower = text.toLowerCase().trim();
  return ANALYZE_INTENTS.some(phrase => lower.includes(phrase));
}

function sendText(text) {
  appendUser(text);
  hideSuggestions();

  // If user asks to analyze portfolio AND has holdings loaded → trigger full analysis
  if (isAnalyzeIntent(text) && holdings.length > 0) {
    buildPortfolioContext();
    const riskProfile = document.querySelector('input[name="risk"]:checked')?.value || 'moderate';
    const autoMsg = `Please analyze my current portfolio and give me detailed diversification recommendations.\n\nMy holdings: ${portfolioContext}\nRisk profile: ${riskProfile}`;
    // Run score calculation silently then chat
    fetch('/analyze', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ holdings }),
    })
    .then(r => r.json())
    .then(data => { if (!data.error) renderScoreCard(data); })
    .catch(() => {});

    callChat(autoMsg, text);
    return;
  }

  callChat(text);
}

function handleKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

async function callChat(userText, displayText = null) {
  document.getElementById('send-btn').disabled = true;
  const typId = appendTyping();

  // Use userText as the actual API prompt, displayText is what was shown in UI
  const apiText = userText;
  conversationHistory.push({ role: 'user', parts: [{ text: apiText }] });

  const riskProfile = document.querySelector('input[name="risk"]:checked')?.value || 'moderate';

  try {
    const res = await fetch('/chat', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        history:          conversationHistory,
        portfolioContext: portfolioContext,
        riskProfile:      riskProfile,
      }),
    });
    const data = await res.json();
    removeTyping(typId);

    if (data.error) {
      conversationHistory.pop();
      handleChatError(data.error);
    } else {
      conversationHistory.push({ role: 'model', parts: [{ text: data.reply }] });
      appendBot(formatMd(data.reply));
      autoSave();   // save session to localStorage after every reply
    }
  } catch (err) {
    removeTyping(typId);
    conversationHistory.pop();
    handleChatError(err.message);
  }

  document.getElementById('send-btn').disabled = false;
}

// ── Smart error handler with cooldown timer ──────────────────
function handleChatError(errorMsg) {
  const isRateLimit = errorMsg.includes('429') || errorMsg.includes('quota') ||
                      errorMsg.includes('Too Many') || errorMsg.includes('rate');
  const isUnavailable = errorMsg.includes('503') || errorMsg.includes('502') ||
                        errorMsg.includes('unavailable') || errorMsg.includes('overloaded');
  const isTimeout = errorMsg.includes('timeout') || errorMsg.includes('504');

  if (isRateLimit) {
    let secs = 60;
    const msgId = 'rate-msg-' + Date.now();

    appendBot(`
      <div style="display:flex;align-items:flex-start;gap:10px">
        <span style="font-size:22px">⏳</span>
        <div>
          <strong style="color:var(--amber)">Rate limit reached</strong><br>
          The free API tier allows 15 requests per minute. Please wait
          <span id="${msgId}" style="color:var(--gold-lt);font-weight:600">${secs}s</span>
          and your next message will go through automatically.<br><br>
          <span style="font-size:12px;color:var(--text-muted)">
            💡 Tip: Avoid sending messages too quickly. The quota resets every 60 seconds.
          </span>
        </div>
      </div>`, 'warning');

    const btn = document.getElementById('send-btn');
    btn.disabled = true;

    const timer = setInterval(() => {
      secs--;
      const el = document.getElementById(msgId);
      if (el) el.textContent = secs + 's';
      if (secs <= 0) {
        clearInterval(timer);
        btn.disabled = false;
        if (el) el.closest('.bubble').innerHTML +=
          '<br><span style="color:var(--green);font-size:13px">✅ Ready — you can send your message now!</span>';
      }
    }, 1000);

  } else if (isUnavailable) {
    appendBot(`
      <div style="display:flex;align-items:flex-start;gap:10px">
        <span style="font-size:22px">🔄</span>
        <div>
          <strong style="color:var(--amber)">AI service temporarily busy</strong><br>
          The AI server is under high load right now. Please wait a few seconds and try again.
        </div>
      </div>`, 'warning');

  } else if (isTimeout) {
    appendBot(`
      <div style="display:flex;align-items:flex-start;gap:10px">
        <span style="font-size:22px">🕐</span>
        <div>
          <strong style="color:var(--amber)">Request timed out</strong><br>
          The response took too long. Please try again — shorter questions tend to respond faster.
        </div>
      </div>`, 'warning');

  } else {
    appendBot(`
      <div style="display:flex;align-items:flex-start;gap:10px">
        <span style="font-size:22px">❌</span>
        <div>
          <strong>Something went wrong</strong><br>
          ${escHtml(errorMsg)}<br><br>
          <span style="font-size:12px;color:var(--text-muted)">Try again or restart the Flask server.</span>
        </div>
      </div>`, 'error');
  }
}

// ══════════════════════════════════════════════════════════════
//  PORTFOLIO BUILDER
// ══════════════════════════════════════════════════════════════
function addHolding() {
  const name  = document.getElementById('h-name').value.trim().toUpperCase();
  const alloc = parseFloat(document.getElementById('h-alloc').value);
  const type  = document.getElementById('h-type').value;

  if (!name)         return flash('h-name',  'Enter an asset name');
  if (!alloc || alloc <= 0) return flash('h-alloc', 'Enter a valid %');

  holdings.push({ name, allocation: alloc, type });

  document.getElementById('h-name').value  = '';
  document.getElementById('h-alloc').value = '';

  renderHoldings();
  updatePieChart();
  buildPortfolioContext();
}

function removeHolding(idx) {
  holdings.splice(idx, 1);
  renderHoldings();
  updatePieChart();
  buildPortfolioContext();
  updateAllocBar();
  if (holdings.length === 0) {
    document.getElementById('pie-panel').style.display   = 'none';
    document.getElementById('score-card').style.display  = 'none';
    document.getElementById('alloc-bar-wrap').style.display = 'none';
  }
}

function renderHoldings() {
  const list  = document.getElementById('holdings-list');
  const total = holdings.reduce((s, h) => s + h.allocation, 0) || 1;
  const typeLabels = {
    stock: 'Stock', etf: 'ETF / Index Fund', bond: 'Bond / Debt',
    crypto: 'Crypto', commodity: 'Commodity', real_estate: 'Real Estate / REIT', cash: 'Cash / FD'
  };
  list.innerHTML = holdings.map((h, i) => `
    <div class="holding-item">
      <div class="holding-left">
        <span class="holding-name">${escHtml(h.name)}</span>
        <span class="holding-type">${typeLabels[h.type] || h.type.replace('_',' ')}</span>
      </div>
      <div class="holding-right">
        <span class="holding-pct">${((h.allocation / total) * 100).toFixed(1)}%</span>
        <button class="holding-del" onclick="removeHolding(${i})" title="Remove">✕ Remove</button>
      </div>
    </div>
  `).join('');
  updateAllocBar();
}

function updateAllocBar() {
  const total = holdings.reduce((s, h) => s + h.allocation, 0);
  const pct   = Math.min(100, total);
  const wrap  = document.getElementById('alloc-bar-wrap');
  const fill  = document.getElementById('alloc-bar-fill');
  const label = document.getElementById('alloc-total-pct');
  if (!wrap) return;
  wrap.style.display = holdings.length > 0 ? '' : 'none';
  fill.style.width   = pct + '%';
  fill.style.background = pct > 100 ? '#f25c5c' : 'linear-gradient(90deg,#c8982a,#e8bc5a)';
  label.textContent  = Math.round(total) + '%';
  label.style.color  = total > 100 ? 'var(--red)' : 'var(--gold-lt)';
}

function buildPortfolioContext() {
  if (!holdings.length) { portfolioContext = ''; return; }
  const total = holdings.reduce((s, h) => s + h.allocation, 0) || 1;
  portfolioContext = holdings
    .map(h => `${h.name} (${((h.allocation / total) * 100).toFixed(1)}% — ${h.type.replace('_', ' ')})`)
    .join(', ');
}

// ── Analyze portfolio ──
async function analyzePortfolio() {
  if (!holdings.length) {
    alert('Please add at least one holding first.');
    return;
  }

  buildPortfolioContext();

  try {
    // 1. Get score from Flask /analyze
    const res  = await fetch('/analyze', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ holdings }),
    });
    const data = await res.json();
    if (data.error) { alert(data.error); return; }

    renderScoreCard(data);

    // 2. Ask AI for specific advice
    const riskProfile = document.querySelector('input[name="risk"]:checked')?.value || 'moderate';
    const aiPrompt = `I've just entered my portfolio into DiversiAI. Here are my holdings: ${portfolioContext}. My risk profile is: ${riskProfile}. My diversification score is ${data.diversificationScore}/100 and my risk level is ${data.riskLevel}. Please give me a detailed analysis and specific diversification recommendations.`;
    sendText(aiPrompt);

  } catch (err) {
    alert('Error analyzing portfolio: ' + err.message);
  }
}

function renderScoreCard(data) {
  document.getElementById('score-card').style.display = '';
  document.getElementById('score-num').textContent    = data.diversificationScore;

  // Risk chip
  const chip = document.getElementById('risk-chip');
  chip.textContent    = data.riskLevel;
  chip.style.color    = data.riskColor;
  chip.style.borderColor = data.riskColor;
  chip.style.background  = data.riskColor + '18';

  // Facts
  document.getElementById('score-facts').innerHTML = `
    Asset types: <b>${data.uniqueTypes}</b><br>
    Total assets: <b>${data.numAssets}</b><br>
    Concentration (HHI): <b>${data.hhi}</b>
  `;

  // Suggestions
  const box = document.getElementById('suggestions-box');
  box.innerHTML = (data.suggestions || [])
    .map(s => `<div class="sug-item">💡 ${escHtml(s)}</div>`)
    .join('');

  // Donut chart
  const score = data.diversificationScore;
  const rest  = 100 - score;
  if (donutChart) donutChart.destroy();

  donutChart = new Chart(document.getElementById('donut-chart'), {
    type: 'doughnut',
    data: {
      datasets: [{
        data: [score, rest],
        backgroundColor: [data.riskColor, '#1a2540'],
        borderWidth: 0,
        cutout: '72%',
      }],
    },
    options: {
      responsive: false,
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      animation: { duration: 900, easing: 'easeInOutQuart' },
    },
  });
}

// ── Pie chart ──
function updatePieChart() {
  if (!holdings.length) return;
  document.getElementById('pie-panel').style.display = '';

  const total  = holdings.reduce((s, h) => s + h.allocation, 0) || 1;
  const labels = holdings.map(h => `${h.name} ${((h.allocation / total) * 100).toFixed(1)}%`);
  const values = holdings.map(h => (h.allocation / total) * 100);
  const colors = holdings.map(h => TYPE_COLORS[h.type] || '#5a6a88');

  if (pieChart) pieChart.destroy();

  pieChart = new Chart(document.getElementById('pie-chart'), {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data:            values,
        backgroundColor: colors,
        borderColor:     '#080c14',
        borderWidth:     2,
        hoverOffset:     6,
      }],
    },
    options: {
      responsive: true,
      cutout: '55%',
      plugins: {
        legend: {
          display:  true,
          position: 'bottom',
          labels: {
            color:     '#5a6a88',
            font:      { size: 10, family: 'Outfit' },
            padding:   8,
            boxWidth:  10,
            boxHeight: 10,
          },
        },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.parsed.toFixed(1)}%`,
          },
        },
      },
      animation: { duration: 700, easing: 'easeInOutQuart' },
    },
  });
}

// ══════════════════════════════════════════════════════════════
//  LIVE QUOTE (Alpha Vantage via Flask /quote)
// ══════════════════════════════════════════════════════════════
async function fetchQuote() {
  const sym = document.getElementById('quote-sym').value.trim().toUpperCase();
  if (!sym) return;

  const box = document.getElementById('quote-result');
  box.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding:6px 0">Fetching ${sym}…</div>`;

  try {
    const res  = await fetch(`/quote?symbol=${encodeURIComponent(sym)}`);
    const data = await res.json();

    if (data.error) {
      box.innerHTML = `<div style="font-size:12px;color:var(--red);padding:6px 0">❌ ${escHtml(data.error)}</div>`;
      return;
    }

    const chg    = parseFloat(data.change  || 0);
    const chgPct = data.changePct || '';
    const cls    = chg >= 0 ? 'up' : 'dn';
    const arrow  = chg >= 0 ? '▲' : '▼';

    box.innerHTML = `
      <div class="quote-card">
        <div class="quote-sym">${escHtml(data.symbol)}</div>
        <div class="quote-price">$${parseFloat(data.price).toFixed(2)}</div>
        <div class="quote-chg ${cls}">${arrow} ${chg >= 0 ? '+' : ''}${chg.toFixed(2)} (${chgPct.replace('%', '')}%)</div>
        <div class="quote-meta">
          H: $${parseFloat(data.high).toFixed(2)} &nbsp;|&nbsp;
          L: $${parseFloat(data.low).toFixed(2)}<br>
          Vol: ${Number(data.volume).toLocaleString()}
        </div>
      </div>`;
  } catch (err) {
    box.innerHTML = `<div style="font-size:12px;color:var(--red);padding:6px 0">❌ ${err.message}</div>`;
  }
}

// ══════════════════════════════════════════════════════════════
//  DOM HELPERS
// ══════════════════════════════════════════════════════════════
function appendUser(text) {
  const msgs = document.getElementById('messages');
  const div  = document.createElement('div');
  div.className = 'msg user';
  div.innerHTML = `
    <div class="msg-row">
      <div class="bubble">${escHtml(text)}</div>
      <div class="msg-icon user-icon">👤</div>
    </div>
    <div class="ts" style="text-align:right">You · ${now()}</div>`;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

function appendBot(html, cls = '') {
  const msgs = document.getElementById('messages');
  const div  = document.createElement('div');
  div.className = 'msg bot';
  div.innerHTML = `
    <div class="msg-row">
      <div class="msg-icon bot-icon">📊</div>
      <div class="bubble ${cls}">${html}</div>
    </div>
    <div class="ts">DiversiAI · ${now()}</div>`;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

function appendTyping() {
  const msgs = document.getElementById('messages');
  const id   = 'typ-' + Date.now();
  const div  = document.createElement('div');
  div.className = 'msg bot';
  div.id        = id;
  div.innerHTML = `
    <div class="msg-row">
      <div class="msg-icon bot-icon">📊</div>
      <div class="bubble">
        <div class="typing-dots"><span></span><span></span><span></span></div>
      </div>
    </div>`;
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
  return id;
}

function removeTyping(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

function hideSuggestions() {
  const c = document.getElementById('chips');
  if (c) { c.style.opacity = '0'; setTimeout(() => c.remove(), 300); }
}

function flash(id, msg) {
  const el = document.getElementById(id);
  el.placeholder = msg;
  el.style.borderColor = 'var(--red)';
  setTimeout(() => {
    el.placeholder   = '';
    el.style.borderColor = '';
  }, 1800);
}

// ── Markdown → HTML ──────────────────────────────────────────
function formatMd(text) {
  // Remove --- and *** horizontal rules
  text = text.replace(/^[-*]{3,}$/gm, '');
  // Collapse 3+ consecutive newlines into 2
  text = text.replace(/\n{3,}/g, '\n\n');
  // Extract and style 💡 tip lines
  text = text.replace(/💡\s*(.+)/g, '<div class="tip">💡 $1</div>');
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g,     '<em>$1</em>')
    .replace(/^### (.+)$/gm,  '<h3>$1</h3>')
    .replace(/^## (.+)$/gm,   '<h3>$1</h3>')
    .replace(/^- (.+)$/gm,    '<li>$1</li>')
    .replace(/(<li>[\s\S]*?<\/li>)/g, m => `<ul>${m}</ul>`)
    .replace(/\n\n/g, '<br><br>')
    .replace(/\n/g,   '<br>');
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 140) + 'px';
}

function now() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ══════════════════════════════════════════════════════════════
//  VOICE INPUT — Web Speech API (browser built-in, no key needed)
// ══════════════════════════════════════════════════════════════
let recognition   = null;
let isListening   = false;
let voiceTimeout  = null;

function initRecognition() {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) return null;

  const r = new SpeechRecognition();
  r.lang            = 'en-IN';     // Indian English — recognizes Indian accent
  r.continuous      = false;       // single utterance
  r.interimResults  = true;        // show partial text while speaking
  r.maxAlternatives = 1;

  r.onstart = () => {
    isListening = true;
    document.getElementById('mic-btn').classList.add('listening');
    document.getElementById('voice-status').classList.add('visible');
    document.getElementById('voice-status-text').textContent = 'Listening… speak your question';
    // Auto-stop after 10 seconds if no result
    voiceTimeout = setTimeout(() => stopVoice(), 10000);
  };

  r.onresult = (e) => {
    clearTimeout(voiceTimeout);
    const transcript = Array.from(e.results)
      .map(res => res[0].transcript)
      .join('');

    const ta = document.getElementById('user-input');
    ta.value = transcript;
    autoResize(ta);

    // Show interim text in status bar
    document.getElementById('voice-status-text').textContent =
      e.results[0].isFinal ? `✅ "${transcript}"` : `Hearing: "${transcript}"`;

    // Auto-send on final result
    if (e.results[0].isFinal) {
      setTimeout(() => {
        stopVoice();
        if (transcript.trim()) sendMessage();
      }, 600);
    }
  };

  r.onerror = (e) => {
    clearTimeout(voiceTimeout);
    stopVoice();
    const msgs = {
      'no-speech':        'No speech detected — please try again.',
      'audio-capture':    'Microphone not found. Check your device settings.',
      'not-allowed':      'Microphone access denied. Please allow mic permission in your browser.',
      'network':          'Network error during voice recognition.',
      'aborted':          '',   // user cancelled — no message needed
    };
    const msg = msgs[e.error] || `Voice error: ${e.error}`;
    if (msg) appendBot(`<span style="color:var(--amber)">🎤 ${msg}</span>`, 'warning');
  };

  r.onend = () => {
    clearTimeout(voiceTimeout);
    if (isListening) stopVoice();
  };

  return r;
}

function toggleVoice() {
  if (isListening) {
    stopVoice();
    return;
  }

  // Check browser support
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    appendBot(`
      <span style="color:var(--amber)">🎤 Voice input is not supported in this browser.</span><br>
      <span style="font-size:12px;color:var(--text-muted)">
        Please use <strong>Google Chrome</strong> or <strong>Microsoft Edge</strong> for voice input.
        Firefox and Safari have limited support.
      </span>`, 'warning');
    return;
  }

  recognition = initRecognition();
  if (recognition) {
    try {
      recognition.start();
    } catch (e) {
      appendBot(`<span style="color:var(--amber)">🎤 Could not start microphone: ${e.message}</span>`, 'warning');
    }
  }
}

function stopVoice() {
  isListening = false;
  clearTimeout(voiceTimeout);
  if (recognition) {
    try { recognition.stop(); } catch (_) {}
    recognition = null;
  }
  document.getElementById('mic-btn').classList.remove('listening');
  document.getElementById('voice-status').classList.remove('visible');
  document.getElementById('voice-status-text').textContent = 'Listening…';
  // Clear textarea placeholder back
  document.getElementById('user-input').placeholder = 'Type your investment question…';
}

// ══════════════════════════════════════════════════════════════
//  RECENT CHATS — localStorage (no database needed)
// ══════════════════════════════════════════════════════════════
const STORAGE_KEY   = 'diversiai_chats';
const MAX_SESSIONS  = 20;   // keep last 20 sessions
let   currentChatId = null;

// ── Generate unique ID ──────────────────────────────────────
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ── Load all sessions from localStorage ────────────────────
function loadSessions() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch { return []; }
}

// ── Save all sessions to localStorage ──────────────────────
function saveSessions(sessions) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch (e) {
    console.warn('Could not save chat sessions:', e);
  }
}

// ── Start a brand new chat session ─────────────────────────
function startNewChat() {
  // Save current session before clearing
  saveCurrentSession();

  // Reset state
  currentChatId        = genId();
  conversationHistory  = [];
  holdings             = [];
  portfolioContext     = '';
  donutChart           = null;
  pieChart             = null;

  // Clear UI — remove messages and all date dividers
  document.getElementById('messages').innerHTML         = '';
  document.querySelectorAll('.date-divider').forEach(el => el.remove());

  // Re-add a single "Today" divider
  const msgs = document.getElementById('messages');
  const d = document.createElement('div');
  d.className = 'date-divider';
  d.innerHTML = '<span>Today</span>';
  msgs.before(d);
  document.getElementById('holdings-list').innerHTML    = '';
  document.getElementById('score-card').style.display   = 'none';
  document.getElementById('pie-panel').style.display    = 'none';
  document.getElementById('alloc-bar-wrap').style.display = 'none';
  const chips = document.getElementById('chips');
  if (!chips) {
    // Re-add chips if they were removed
    const chatShell = document.querySelector('.chat-shell');
    const inputBar  = document.querySelector('.input-bar');
    const chipsEl   = document.createElement('div');
    chipsEl.className = 'chips';
    chipsEl.id        = 'chips';
    chipsEl.innerHTML = `
      <button class="chip" onclick="chip(this)">How diversified should my portfolio be?</button>
      <button class="chip" onclick="chip(this)">Best ETFs for a beginner investor?</button>
      <button class="chip" onclick="chip(this)">Should I add international stocks?</button>
      <button class="chip" onclick="chip(this)">Explain the 60/40 portfolio strategy</button>
      <button class="chip" onclick="chip(this)">Safe haven assets during a recession?</button>
    `;
    chatShell.insertBefore(chipsEl, inputBar.parentNode.querySelector('#voice-status') || inputBar);
  }

  // Reset risk to moderate
  const radios = document.querySelectorAll('input[name="risk"]');
  radios.forEach(r => r.checked = r.value === 'moderate');

  // Fresh welcome
  showWelcome();

  // Mark new session as active
  renderRecentChats();
}

// ── Save current active session ─────────────────────────────
function saveCurrentSession() {
  if (!currentChatId || conversationHistory.length === 0) return;

  const sessions = loadSessions();

  // Find first user message as the session title
  const firstUser = conversationHistory.find(m => m.role === 'user');
  const title     = firstUser
    ? firstUser.parts[0].text.slice(0, 60)
    : 'Chat session';

  // Find last bot message as preview
  const lastBot = [...conversationHistory].reverse().find(m => m.role === 'model');
  const preview = lastBot
    ? lastBot.parts[0].text.replace(/\*\*/g, '').replace(/\n/g, ' ').slice(0, 100)
    : '';

  const msgCount = conversationHistory.filter(m => m.role === 'user').length;

  const session = {
    id:        currentChatId,
    title,
    preview,
    msgCount,
    timestamp: Date.now(),
    history:   conversationHistory,
  };

  // Update or insert
  const idx = sessions.findIndex(s => s.id === currentChatId);
  if (idx >= 0) {
    sessions[idx] = session;
  } else {
    sessions.unshift(session);
  }

  // Keep only MAX_SESSIONS
  saveSessions(sessions.slice(0, MAX_SESSIONS));
}

// ── Restore a past session ──────────────────────────────────
function restoreSession(id) {
  // Save current first
  saveCurrentSession();

  const sessions = loadSessions();
  const session  = sessions.find(s => s.id === id);
  if (!session) return;

  currentChatId       = session.id;
  conversationHistory = session.history || [];

  // Clear messages area
  const msgs = document.getElementById('messages');
  msgs.innerHTML = '';

  // Remove ALL existing date dividers from the chat shell
  document.querySelectorAll('.date-divider').forEach(el => el.remove());

  // Add a single fresh date divider
  const d = document.createElement('div');
  d.className = 'date-divider';
  d.innerHTML = `<span>${formatSessionDate(session.timestamp)}</span>`;
  msgs.before(d);

  // Replay messages
  conversationHistory.forEach(msg => {
    if (msg.role === 'user') {
      appendUser(msg.parts[0].text);
    } else if (msg.role === 'model') {
      appendBot(formatMd(msg.parts[0].text));
    }
  });

  // Remove chips
  hideSuggestions();

  renderRecentChats();
}

// ── Delete a session ────────────────────────────────────────
function deleteSession(id, e) {
  e.stopPropagation();
  const sessions = loadSessions().filter(s => s.id !== id);
  saveSessions(sessions);

  // If deleted the current one, start fresh
  if (id === currentChatId) startNewChat();
  else renderRecentChats();
}

// ── Clear all sessions ──────────────────────────────────────
function clearAllChats() {
  if (!confirm('Clear all recent chats?')) return;
  saveSessions([]);
  currentChatId = genId();
  conversationHistory = [];
  renderRecentChats();
}

// ── Render the recent chats list in sidebar ─────────────────
function renderRecentChats() {
  const list     = document.getElementById('recent-chats-list');
  const sessions = loadSessions();

  if (sessions.length === 0) {
    list.innerHTML = '<div class="no-chats-msg">No recent chats yet.<br>Start a conversation!</div>';
    return;
  }

  list.innerHTML = sessions.map(s => `
    <div class="chat-session-item ${s.id === currentChatId ? 'active' : ''}"
         onclick="restoreSession('${s.id}')">
      <div class="cs-header">
        <div class="cs-title">${escHtml(s.title)}</div>
        <div class="cs-time">${timeAgo(s.timestamp)}</div>
      </div>
      <div class="cs-preview">${escHtml(s.preview)}</div>
      <div class="cs-footer">
        <span class="cs-count">${s.msgCount} message${s.msgCount !== 1 ? 's' : ''}</span>
        <button class="cs-del" onclick="deleteSession('${s.id}', event)" title="Delete">✕</button>
      </div>
    </div>
  `).join('');
}

// ── Auto-save after every bot response ─────────────────────
function autoSave() {
  saveCurrentSession();
  renderRecentChats();
}

// ── Time helpers ────────────────────────────────────────────
function timeAgo(ts) {
  const diff = Date.now() - ts;
  const m    = Math.floor(diff / 60000);
  const h    = Math.floor(diff / 3600000);
  const d    = Math.floor(diff / 86400000);
  if (m < 1)  return 'Just now';
  if (m < 60) return `${m}m ago`;
  if (h < 24) return `${h}h ago`;
  return `${d}d ago`;
}

function formatSessionDate(ts) {
  return new Date(ts).toLocaleDateString('en-IN', {
    weekday: 'short', day: 'numeric', month: 'short'
  });
}

// ══════════════════════════════════════════════════════════════
//  KNOWLEDGE BASE MODAL
// ══════════════════════════════════════════════════════════════
function openKB() {
  document.getElementById('kb-overlay').style.display = 'block';
  document.getElementById('kb-modal').style.display   = 'flex';
  document.body.style.overflow = 'hidden';
}

function closeKB() {
  document.getElementById('kb-overlay').style.display = 'none';
  document.getElementById('kb-modal').style.display   = 'none';
  document.body.style.overflow = '';
}

function switchTab(tabId, btn) {
  // Hide all tabs
  document.querySelectorAll('.kb-tab-content').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.kb-tab').forEach(b => b.classList.remove('active'));
  // Show selected
  document.getElementById('tab-' + tabId).classList.add('active');
  btn.classList.add('active');
}

// Make FAQ items clickable — closes modal and sends the question to chat
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.kb-faq-item').forEach(item => {
    item.addEventListener('click', () => {
      const question = item.querySelector('span:last-child').textContent.trim();
      closeKB();
      sendText(question);
    });
  });
});

// Close on Escape key
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeKB();
});
