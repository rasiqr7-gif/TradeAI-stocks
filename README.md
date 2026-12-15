# TradeAI Stocks

A stock trading journal and analytics app. Log trades from any stock market, grade each setup against your own rules, track your halal/haram status per trade, and review your performance on a dashboard.

![Dashboard](docs/screenshots/01-dashboard.png)

## Features

- **Multi-market trade journal.** Log trades for NSE, BSE, US, LSE, Europe, Japan, Hong Kong, Saudi Arabia, UAE or any other market. Each trade keeps its own currency, and totals are shown per currency.
- **Halal / haram tracking.** Each trade has a status you choose: Halal, Haram, Doubtful or Not checked. The app never decides this for you. You can filter by status.
- **Deterministic setup grading.** A rule-based engine grades each setup A+, A, B or No Trade from your answers. The AI layer only writes explanations and cannot change the grade.
- **Backtest journal.** Log historical setups, record integrity flags (would you take it live, did you know the outcome), and track progress toward 50 trades.
- **Pre-trade checklist.** Step through your rules before every entry, with session locks and daily trade limits.
- **Analysis dashboard.** Win rate, expectancy, profit factor, performance by grade and session, and drawdown monitoring.
- **Strategy page.** Write your own rules and trading conditions. An optional AI step turns them into a yes/no checklist.
- **Sample data included.** The app starts with example trades and a sample strategy, so every page has something to show. Delete them when you start logging your own trades.
- **Works without an AI key.** Every page works without a Groq key. Only the AI buttons need one.

## Screenshots

| Backtest | Checklist |
|---|---|
| ![Backtest](docs/screenshots/02-backtest.png) | ![Checklist](docs/screenshots/03-checklist.png) |

| Journal | Analysis |
|---|---|
| ![Journal](docs/screenshots/04-journal.png) | ![Analysis](docs/screenshots/05-analysis.png) |

| Strategy |
|---|
| ![Strategy](docs/screenshots/06-strategy.png) |

## Tech stack

- **Frontend:** React 19, Vite, Tailwind CSS, Recharts, Axios
- **Backend:** Node.js, Express 5, better-sqlite3
- **Database:** SQLite (created automatically on first run)
- **AI (optional):** Groq API

## Getting started

You need [Node.js](https://nodejs.org) 20.19 or newer.

### 1. Backend

```bash
cd backend
npm install
node server.js
```

The backend runs on http://localhost:3001.

### 2. Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the address shown in the terminal (usually http://localhost:5173).

### 3. Optional: AI features

Create `backend/.env`:

```
PORT=3001
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=your_model_name
```

Get a key at [console.groq.com](https://console.groq.com). Never commit your `.env` file. It is listed in `.gitignore`.

## Project structure

```
backend/
  server.js        REST API routes
  database.js      SQLite schema, migrations and sample data
  backup.js        daily database backups
  routes/          optional Notion sync
frontend/
  src/components/  pages: Dashboard, Strategy, Backtest, Checklist, Journal, Analysis, Settings
  src/utils/       grading engine and decision tree
```

## Notes

- The sample trades and strategy are made-up examples for demonstration. They are not trading advice.
- Profit and loss for trades in different currencies are not converted. Totals are shown per currency.
- Notion sync is optional and still uses older field names. Ignore it unless you need it.

## License

MIT
