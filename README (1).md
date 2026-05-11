# 📊 DiversiAI — Smart Investment Diversification Guide

> An AI-powered chatbot that analyzes your portfolio and suggests personalized diversification strategies — domain-locked to finance only.

![Python](https://img.shields.io/badge/Python-3.8+-blue?style=flat-square&logo=python)
![Flask](https://img.shields.io/badge/Flask-3.0.3-black?style=flat-square&logo=flask)
![Gemini](https://img.shields.io/badge/Gemini-2.0_Flash-orange?style=flat-square&logo=google)
![Alpha Vantage](https://img.shields.io/badge/Alpha_Vantage-Live_Quotes-green?style=flat-square)
![Chart.js](https://img.shields.io/badge/Chart.js-4.4.0-pink?style=flat-square)

---

## ✨ Features

| Feature | Description |
|---|---|
| 🤖 **AI Chatbot** | Domain-locked investment advisor — refuses off-topic questions |
| 💬 **Greetings Support** | Responds naturally to hi, hello, thanks, etc. |
| 📂 **Portfolio Builder** | Add assets with ticker, allocation %, and asset type |
| 📊 **Diversification Score** | HHI-based algorithm scores your portfolio 0–100 |
| 🍩 **Animated Donut Chart** | Visual score indicator powered by Chart.js |
| 🥧 **Allocation Pie Chart** | Color-coded breakdown of your holdings |
| 📈 **Live Stock Quotes** | Real-time prices via Alpha Vantage API |
| ⚡ **One-Click Analysis** | Scores portfolio AND generates AI advice simultaneously |
| 🔒 **Finance-Only Mode** | Off-topic questions are rejected by the system prompt |
| 📡 **Market Ticker** | Scrolling strip showing S&P 500, NASDAQ, Gold, BTC, and more |

---

## 🗂️ Project Structure

```
DiversiAI/
│
├── app.py                  ← Flask backend (routes, Gemini API, Alpha Vantage)
├── requirements.txt        ← Python dependencies
├── README.md               ← You are here
│
├── templates/
│   └── index.html          ← Main Jinja2 HTML template
│
└── static/
    ├── css/
    │   └── style.css       ← Dark finance UI styles
    └── js/
        └── app.js          ← Chat logic, portfolio builder, charts, quotes
```

---

## 🚀 Getting Started

### Prerequisites
- Python 3.8 or higher
- pip

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/DiversiAI.git
cd DiversiAI
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Get your free API keys

| API | Where to get it | Used for |
|---|---|---|
| **Gemini API** | [aistudio.google.com](https://aistudio.google.com) → Get API Key | AI chatbot responses |
| **Alpha Vantage** | [alphavantage.co](https://www.alphavantage.co/support/#api-key) | Live stock quotes |

### 4. Add your keys to `app.py`

Open `app.py` and paste your keys at the top:

```python
GEMINI_API_KEY    = "YOUR_GEMINI_API_KEY_HERE"
ALPHA_VANTAGE_KEY = "YOUR_ALPHA_VANTAGE_KEY_HERE"
```

### 5. Run the app

```bash
python app.py
```

Then open → **http://127.0.0.1:5000** in your browser.

---

## 🔌 API Routes

| Route | Method | Description |
|---|---|---|
| `/` | `GET` | Serves the chatbot UI |
| `/chat` | `POST` | Sends message + portfolio context to Gemini, returns AI reply |
| `/quote?symbol=AAPL` | `GET` | Fetches live stock quote from Alpha Vantage |
| `/analyze` | `POST` | Computes diversification score and risk level from holdings |

---

## 📂 How to Use the Portfolio Builder

1. Enter a **Ticker / Asset name** (e.g. `AAPL`, `Bitcoin`, `Gold`)
2. Enter the **allocation %** (e.g. `40`)
3. Select the **asset type** (Stock, ETF, Bond, Crypto, Commodity, Real Estate, Cash)
4. Click **＋ Add** — repeat for all your holdings
5. Set your **Risk Profile** (Conservative / Moderate / Aggressive)
6. Click **⚡ Analyze & Get AI Advice**

The app will instantly show your **diversification score** with a donut chart and send your full portfolio to the AI for personalized recommendations.

---

## 🧮 How the Diversification Score Works

```
Score = (HHI Score × 0.55) + (Asset Type Score × 0.30) + (Asset Count Score × 0.15)
```

| Component | What it measures |
|---|---|
| **HHI Score** | Herfindahl-Hirschman Index — penalizes heavy concentration in one asset |
| **Asset Type Score** | Rewards having more asset classes (stocks, bonds, crypto, etc.) |
| **Asset Count Score** | Rewards holding more individual assets |

**Risk classification:**
- 🟢 **Conservative** — less than 40% in stocks/crypto
- 🟡 **Moderate Risk** — between 40–70% in stocks/crypto
- 🔴 **High Risk** — more than 70% in stocks/crypto

---

## 🤖 How Domain-Locking Works

The Gemini system prompt instructs the AI to:

- ✅ Answer anything about investing, portfolio management, and diversification
- ✅ Respond warmly to greetings (hi, hello, thanks, good morning, etc.)
- ❌ Politely refuse any off-topic question (cooking, sports, coding, weather, etc.)

No keyword filtering — enforced entirely through the system prompt.

---

## ⚠️ API Rate Limits (Free Tier)

| API | Limit |
|---|---|
| Gemini 2.0 Flash | 15 requests / minute · 1,500 / day |
| Alpha Vantage | 5 requests / minute · 25 / day |

If you see a `429 Too Many Requests` error, wait 60 seconds and try again.

---

## 🛠️ Built With

- **[Flask](https://flask.palletsprojects.com/)** — Python web framework
- **[Google Gemini API](https://aistudio.google.com/)** — AI language model
- **[Alpha Vantage API](https://www.alphavantage.co/)** — Real-time stock market data
- **[Chart.js](https://www.chartjs.org/)** — Donut and pie chart visualizations
- **[Playfair Display + Outfit](https://fonts.google.com/)** — Google Fonts typography

---

## 📄 License

Built for the **AI Essentials Course** project. Free to use for educational purposes.

---

## 👤 Author

Made with ❤️ for the AI Essentials Course
