from flask import Flask, render_template, request, jsonify
import requests
import time
import logging

# ── Logging setup ──────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s"
)
log = logging.getLogger(__name__)

app = Flask(__name__)

# ──────────────────────────────────────────────────────────────
#  CONFIG  —  paste your keys here
# ──────────────────────────────────────────────────────────────
GEMINI_API_KEY    = "AIzaSyDChTRfDBQ-ptP8LEFCPN1IiqeEGw-jUe4"     # aistudio.google.com (free)
ALPHA_VANTAGE_KEY = "J6UOLLN0JZLJCRQM"  # alphavantage.co  (free)
# ──────────────────────────────────────────────────────────────

# Retry config
MAX_RETRIES    = 2       # number of retry attempts
RETRY_DELAY    = 3       # seconds to wait between retries
RETRY_ON_CODES = {429, 500, 502, 503, 504}   # HTTP codes that trigger a retry

# Fallback models tried in order if the primary is unavailable
GEMINI_MODELS = [
    "gemini-2.5-flash",       # 1,500 RPD free — fresh quota
    "gemini-2.0-flash-lite",  # 1,500 RPD free — fallback
    "gemini-2.0-flash",       # 20 RPD free — last resort
]

BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"

SYSTEM_PROMPT = """You are DiversiAI — a Smart Investment Diversification Guide focused primarily on the INDIAN MARKET.
You are an expert financial advisor specializing in portfolio analysis and investment diversification strategies,
with deep knowledge of Indian financial markets, instruments, and regulations.

PRIMARY FOCUS — INDIA FIRST:
- Always prioritize Indian market instruments, indices, and strategies in your answers
- Default to Indian context: NSE/BSE stocks, SEBI regulations, Indian mutual funds, SIP, ELSS, NPS, PPF, SGBs
- Refer to NIFTY 50, SENSEX, NIFTY Midcap, NIFTY Smallcap as primary benchmarks
- Suggest Indian ETFs and index funds: Nifty 50 ETFs, Mirae Asset, SBI, HDFC, Axis, UTI, ICICI Prudential funds
- Use INR (₹) as default currency
- Consider Indian tax implications: LTCG (10% above ₹1L), STCG (15%), 80C deductions, ELSS tax saving
- Mention Indian-specific instruments: SGB (Sovereign Gold Bonds), REITs on NSE, InvITs, P2P lending
- Reference SEBI guidelines and Indian regulatory framework
- When mentioning international diversification, explain how Indian investors can invest via LRS (Liberalised Remittance Scheme), international mutual funds, or FOFs

INDIAN MARKET KNOWLEDGE:
- Indices: NIFTY 50, SENSEX, NIFTY Bank, NIFTY IT, NIFTY Pharma, NIFTY Midcap 150, NIFTY Smallcap 250
- Key Indian stocks across sectors: Reliance, TCS, Infosys, HDFC Bank, ICICI Bank, Bajaj Finance, etc.
- Mutual fund categories: Large cap, Mid cap, Small cap, Flexi cap, ELSS, Hybrid, Debt funds
- SIP (Systematic Investment Plan) as primary investment method for retail investors
- Fixed income: FD rates, RBI bonds, debt mutual funds, liquid funds
- Gold: SGBs preferred over physical gold; Gold ETFs on NSE

GLOBAL CONTEXT (secondary):
- Mention US/global markets only when discussing international diversification for Indian investors
- Explain currency risk (INR vs USD) when recommending international funds

GREETINGS — if the user says hello, hi, hey, good morning, good evening, thanks,
thank you, or any casual greeting or farewell, respond warmly and briefly in a
friendly, professional tone. Introduce yourself as DiversiAI and invite them to
ask about their portfolio or investments. Do NOT refuse greetings.

PORTFOLIO ANALYSIS REQUEST — if the user says things like "analyze my portfolio",
"check my portfolio", "review my holdings", "what do you think of my portfolio",
or similar phrases:
- If portfolio context is provided below, give a full detailed analysis immediately.
- If NO portfolio context is provided, respond with:
  "I'd love to analyze your portfolio! Please use the **Portfolio Builder** on the
  left sidebar to add your holdings (ticker, allocation %, and asset type), then
  click **⚡ Analyze & Get AI Advice** — I'll give you a full breakdown instantly."
  Do NOT give a generic greeting in this case.

YOUR DOMAIN — answer ONLY these topics:
• Portfolio diversification strategies and analysis (India-first)
• Indian mutual funds, SIP, ELSS, index funds, ETFs on NSE/BSE
• Asset allocation: stocks, bonds, gold (SGBs), real estate (REITs), crypto, FDs
• Risk management tailored to Indian investor profiles
• Sector diversification across Indian industries
• SEBI regulations, Indian tax implications (LTCG, STCG, 80C)
• Geographic diversification for Indian investors via LRS/international funds
• Rebalancing strategies using Indian instruments
• NPS, PPF, EPF as part of overall portfolio strategy
• Market cap diversification using NIFTY indices as reference

OUT OF DOMAIN — if the user asks about ANYTHING unrelated to investing or portfolio
management (cooking, sports, coding, weather, relationships, etc.), reply ONLY with:
"⚠️ I'm DiversiAI, a specialized Investment Diversification Guide focused on the Indian market.
I can only assist with portfolio analysis, asset allocation, and diversification strategies.
Please ask me something investment-related!"

RESPONSE FORMAT:
- Use **bold** for key terms
- Use bullet points for lists
- Give concrete Indian ETF/fund examples with names and symbols (e.g. Nifty BeES, HDFC Flexi Cap)
- Always write COMPLETE responses — never stop mid-sentence or mid-thought
- Use ₹ for Indian currency amounts
- Always frame advice as educational, not legal or financial advice
- End complex answers with a 💡 quick-tip relevant to Indian investors
- DO NOT use --- or *** as dividers — they waste space and look bad in chat
- DO NOT add excessive blank lines between sections
- Keep formatting tight and readable — use headings and bullets, not horizontal rules
"""


# ══════════════════════════════════════════════════════════════
#  HELPER — call Gemini with retry + model fallback
# ══════════════════════════════════════════════════════════════
def call_gemini(payload: dict) -> str:
    """
    Try each model in GEMINI_MODELS with up to MAX_RETRIES attempts each.
    Returns the reply text, or raises an Exception with a user-friendly message.
    """
    last_error = None

    for model in GEMINI_MODELS:
        url = f"{BASE_URL}/{model}:generateContent?key={GEMINI_API_KEY}"
        log.info(f"Trying model: {model}")

        for attempt in range(1, MAX_RETRIES + 1):
            try:
                resp = requests.post(url, json=payload, timeout=30)

                # ── Rate limit / server errors → retry ──
                if resp.status_code in RETRY_ON_CODES:
                    wait = RETRY_DELAY * attempt          # back-off: 5s, 10s, 15s
                    log.warning(
                        f"Model {model} returned {resp.status_code} "
                        f"(attempt {attempt}/{MAX_RETRIES}) — retrying in {wait}s"
                    )
                    time.sleep(wait)
                    last_error = f"HTTP {resp.status_code}"
                    continue

                # ── Auth / bad request errors → don't retry ──
                if resp.status_code in {400, 401, 403}:
                    data = resp.json()
                    msg  = data.get("error", {}).get("message", resp.text)
                    log.error(f"Non-retryable error from {model}: {msg}")
                    raise Exception(f"API error: {msg}")

                # ── Model not found → skip to next model ──
                if resp.status_code == 404:
                    log.warning(f"Model {model} not found — trying next model")
                    last_error = f"Model {model} not available"
                    break          # break retry loop, continue to next model

                resp.raise_for_status()
                data = resp.json()

                # ── Gemini-level error in body ──
                if "error" in data:
                    msg = data["error"].get("message", "Unknown Gemini error")
                    log.error(f"Gemini body error: {msg}")
                    raise Exception(f"Gemini error: {msg}")

                # ── Parse reply ──
                candidates = data.get("candidates", [])
                if not candidates:
                    # Could be a safety block
                    block = data.get("promptFeedback", {}).get("blockReason", "")
                    if block:
                        raise Exception(f"Request blocked by safety filters: {block}")
                    raise Exception("No candidates returned from Gemini.")

                finish = candidates[0].get("finishReason", "")
                if finish == "SAFETY":
                    raise Exception("Response blocked by Gemini safety filters.")
                if finish == "MAX_TOKENS":
                    # Return what we have but append a note
                    partial = (
                        candidates[0]
                        .get("content", {})
                        .get("parts", [{}])[0]
                        .get("text", "")
                    )
                    log.warning(f"Response hit MAX_TOKENS limit on model {model}")
                    return partial + "\n\n_[Response reached the length limit — please ask me to continue if needed.]_"

                reply = (
                    candidates[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "")
                )
                if not reply:
                    raise Exception("Gemini returned an empty response.")

                log.info(f"Success with model {model} on attempt {attempt}")
                return reply

            except requests.exceptions.Timeout:
                log.warning(f"Timeout on {model} attempt {attempt}/{MAX_RETRIES}")
                last_error = "Request timed out"
                if attempt < MAX_RETRIES:
                    time.sleep(RETRY_DELAY)
                continue

            except requests.exceptions.ConnectionError:
                log.warning(f"Connection error on {model} attempt {attempt}")
                last_error = "Connection failed"
                if attempt < MAX_RETRIES:
                    time.sleep(RETRY_DELAY)
                continue

            except Exception:
                raise   # non-recoverable — bubble up immediately

    # All models and retries exhausted
    raise Exception(
        f"All models unavailable after retries. Last error: {last_error}. "
        "Please wait a moment and try again."
    )


# ══════════════════════════════════════════════════════════════
#  ROUTES
# ══════════════════════════════════════════════════════════════
@app.route("/")
def index():
    return render_template("index.html")


@app.route("/chat", methods=["POST"])
def chat():
    body          = request.json or {}
    history       = body.get("history", [])
    portfolio_ctx = body.get("portfolioContext", "")
    risk_profile  = body.get("riskProfile", "moderate")

    if not history:
        return jsonify({"error": "No message provided."}), 400

    # Build system prompt
    system = SYSTEM_PROMPT
    if portfolio_ctx:
        system += (
            f"\n\nUSER'S CURRENT PORTFOLIO: {portfolio_ctx}"
            f"\nUSER'S RISK PROFILE: {risk_profile}"
            "\nWhen answering, factor in the user's specific holdings and risk profile."
        )

    payload = {
        "system_instruction": {"parts": [{"text": system}]},
        "contents": history,
        "generationConfig": {
            "temperature":     0.7,
            "maxOutputTokens": 8192,   # maximum allowed — prevents mid-response cutoff
        },
    }

    try:
        reply = call_gemini(payload)
        return jsonify({"reply": reply})

    except Exception as e:
        log.error(f"/chat error: {e}")
        return jsonify({"error": str(e)}), 503


@app.route("/ticker", methods=["GET"])
def ticker():
    """
    Fetch real-time Indian market data using Yahoo Finance (no API key needed).
    Symbols: ^NSEI=NIFTY50, ^BSESN=SENSEX, RELIANCE.NS, TCS.NS, BTC-USD, GC=F=Gold
    """
    symbols = {
        "NIFTY 50":  "^NSEI",
        "SENSEX":    "^BSESN",
        "NIFTY Bank":"^NSEBANK",
        "Reliance":  "RELIANCE.NS",
        "TCS":       "TCS.NS",
        "Gold":      "GC=F",
        "USD/INR":   "INR=X",
        "BTC":       "BTC-USD",
    }

    results = []
    for name, symbol in symbols.items():
        try:
            url  = f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval=1d&range=2d"
            hdrs = {"User-Agent": "Mozilla/5.0"}
            r    = requests.get(url, headers=hdrs, timeout=8)
            data = r.json()

            meta    = data["chart"]["result"][0]["meta"]
            price   = meta.get("regularMarketPrice", 0)
            prev    = meta.get("chartPreviousClose") or meta.get("previousClose", price)
            change  = price - prev
            chg_pct = (change / prev * 100) if prev else 0
            currency = "₹" if symbol.endswith(".NS") or symbol in ["^NSEI","^BSESN","^NSEBANK"] else ""
            if symbol == "INR=X":
                currency = "₹"
                name = "USD/INR"

            results.append({
                "name":    name,
                "price":   f"{currency}{price:,.2f}",
                "change":  round(change, 2),
                "changePct": round(chg_pct, 2),
                "up":      change >= 0,
            })
        except Exception as e:
            log.warning(f"Ticker fetch failed for {symbol}: {e}")
            continue

    return jsonify(results)



def quote():
    symbol = request.args.get("symbol", "").upper().strip()
    if not symbol:
        return jsonify({"error": "No symbol provided."}), 400

    url = (
        "https://www.alphavantage.co/query"
        f"?function=GLOBAL_QUOTE&symbol={symbol}&apikey={ALPHA_VANTAGE_KEY}"
    )

    for attempt in range(1, MAX_RETRIES + 1):
        try:
            r    = requests.get(url, timeout=10)
            data = r.json()

            # Alpha Vantage rate-limit message
            if "Note" in data or "Information" in data:
                msg = data.get("Note") or data.get("Information", "")
                log.warning(f"Alpha Vantage limit: {msg}")
                if attempt < MAX_RETRIES:
                    time.sleep(RETRY_DELAY)
                    continue
                return jsonify({"error": "Live quote rate limit reached. Try again in a minute."}), 429

            gq = data.get("Global Quote", {})
            if not gq:
                return jsonify({"error": f"No data found for '{symbol}'. Check the ticker symbol."}), 404

            return jsonify({
                "symbol":    gq.get("01. symbol", symbol),
                "price":     gq.get("05. price", "N/A"),
                "change":    gq.get("09. change", "N/A"),
                "changePct": gq.get("10. change percent", "N/A"),
                "high":      gq.get("03. high", "N/A"),
                "low":       gq.get("04. low", "N/A"),
                "volume":    gq.get("06. volume", "N/A"),
            })

        except requests.exceptions.Timeout:
            log.warning(f"Quote timeout attempt {attempt}")
            if attempt < MAX_RETRIES:
                time.sleep(RETRY_DELAY)
            continue
        except Exception as e:
            log.error(f"/quote error: {e}")
            return jsonify({"error": f"Failed to fetch quote: {str(e)}"}), 500

    return jsonify({"error": "Could not fetch quote after retries. Please try again."}), 503


@app.route("/analyze", methods=["POST"])
def analyze():
    """Compute diversification score + risk metrics from submitted holdings."""
    body     = request.json or {}
    holdings = body.get("holdings", [])

    if not holdings:
        return jsonify({"error": "No holdings provided."}), 400

    try:
        allocations  = [float(h.get("allocation", 0)) for h in holdings]
        total        = sum(allocations) or 1
        types        = [h.get("type", "other") for h in holdings]
        unique_types = len(set(types))

        # Herfindahl-Hirschman Index (concentration risk, 0–10000)
        hhi = sum((a / total * 100) ** 2 for a in allocations)

        # Diversification score (0–100)
        hhi_score   = max(0, 100 - hhi / 100)
        type_score  = min(100, unique_types * 18)
        asset_score = min(100, len(holdings) * 8)
        div_score   = int(hhi_score * 0.55 + type_score * 0.30 + asset_score * 0.15)

        # Risk classification
        risky_alloc = sum(
            a for h, a in zip(holdings, allocations)
            if h.get("type") in ("crypto", "stock")
        )
        risky_pct = risky_alloc / total * 100

        if risky_pct >= 70:
            risk_level, risk_color = "High Risk",     "#f56565"
        elif risky_pct >= 40:
            risk_level, risk_color = "Moderate Risk", "#f0a500"
        else:
            risk_level, risk_color = "Conservative",  "#3ecf8e"

        # Suggestions
        suggestions = []
        if unique_types < 3:
            suggestions.append("Add more asset classes to reduce concentration risk.")
        if hhi > 4000:
            suggestions.append("Your portfolio is highly concentrated — consider spreading allocations.")
        if "bond" not in types and "etf" not in types:
            suggestions.append("Consider adding bonds or ETFs as stabilizers.")
        if "real_estate" not in types:
            suggestions.append("REITs can add real estate exposure with good liquidity.")
        if len(holdings) < 4:
            suggestions.append("Holding fewer than 4 assets increases idiosyncratic risk.")

        return jsonify({
            "diversificationScore": div_score,
            "riskLevel":   risk_level,
            "riskColor":   risk_color,
            "hhi":         round(hhi, 1),
            "uniqueTypes": unique_types,
            "numAssets":   len(holdings),
            "suggestions": suggestions,
        })

    except (ValueError, TypeError) as e:
        log.error(f"/analyze error: {e}")
        return jsonify({"error": f"Invalid holding data: {str(e)}"}), 400
    except Exception as e:
        log.error(f"/analyze unexpected error: {e}")
        return jsonify({"error": "Failed to analyze portfolio."}), 500


# ── Error handlers ─────────────────────────────────────────────
@app.errorhandler(404)
def not_found(e):
    return jsonify({"error": "Route not found."}), 404

@app.errorhandler(405)
def method_not_allowed(e):
    return jsonify({"error": "Method not allowed."}), 405

@app.errorhandler(500)
def internal_error(e):
    return jsonify({"error": "Internal server error."}), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
