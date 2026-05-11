# DiversiAI — Smart Investment Diversification Guide

A Flask-powered AI chatbot for portfolio analysis and investment diversification.

## Project Structure

```
DiversiAI/
├── app.py                  ← Flask backend (routes, Gemini API, Alpha Vantage)
├── requirements.txt        ← Python dependencies
├── README.md
├── templates/
│   └── index.html          ← Main UI template
└── static/
    ├── css/
    │   └── style.css       ← All styles
    └── js/
        └── app.js          ← Frontend logic (chat, charts, portfolio builder)
```

## Setup Instructions

### 1. Get your API Keys (both free)
- **Gemini API Key** → https://aistudio.google.com  (click "Get API Key")
- **Alpha Vantage Key** → https://alphavantage.co/support/#api-key

### 2. Paste keys into app.py
Open `app.py` and replace the placeholders at the top:
```python
GEMINI_API_KEY    = "YOUR_GEMINI_API_KEY_HERE"
ALPHA_VANTAGE_KEY = "YOUR_ALPHA_VANTAGE_KEY_HERE"
```

### 3. Install dependencies
```bash
pip install -r requirements.txt
```

### 4. Run the app
```bash
python app.py
```
Then open your browser at → **http://127.0.0.1:5000**

---

## Features

| Feature | Description |
|---|---|
| 🤖 AI Chatbot | Gemini 2.0 Flash, domain-locked to investment topics |
| 📂 Portfolio Builder | Add assets with allocation % and type |
| 📊 Diversification Score | HHI-based score (0–100) with animated donut chart |
| 🥧 Allocation Pie Chart | Chart.js doughnut showing your portfolio split |
| 📈 Live Stock Quotes | Real-time prices via Alpha Vantage API |
| ⚡ Analyze & Advise | One click scores your portfolio AND asks the AI for advice |
| 🎯 Domain Filtering | Off-topic questions are rejected by the system prompt |

## API Routes

| Route | Method | Description |
|---|---|---|
| `/` | GET | Serves the chatbot UI |
| `/chat` | POST | Sends message to Gemini, returns AI reply |
| `/quote?symbol=AAPL` | GET | Fetches live stock quote from Alpha Vantage |
| `/analyze` | POST | Computes diversification score from holdings |
