const Database = require('better-sqlite3')
const path = require('path')

const db = new Database(path.join(__dirname, 'stocks_v4.db'))

db.exec(`
  CREATE TABLE IF NOT EXISTS trades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT,
    pair TEXT,
    direction TEXT,
    bias TEXT,
    session TEXT,
    grade TEXT,
    poi TEXT,
    planned_rr REAL,
    sl_pips REAL,
    lot REAL,
    pips REAL,
    achieved_rr REAL,
    execution_review TEXT,
    notes TEXT,
    bias_alignment TEXT,
    discipline TEXT,
    result TEXT,
    pnl REAL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`)

db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_size REAL DEFAULT 5000,
    daily_loss_limit_pct REAL DEFAULT 5,
    max_drawdown_pct REAL DEFAULT 10,
    default_risk_aplus REAL DEFAULT 1,
    default_risk_a REAL DEFAULT 0.75,
    default_risk_b REAL DEFAULT 0.5,
    funded_firm TEXT DEFAULT 'My Broker',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`)

db.exec(`
  CREATE TABLE IF NOT EXISTS strategy (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version INTEGER DEFAULT 1,
    rules_json TEXT,
    checklist_json TEXT,
    risk_rules_json TEXT,
    conditions_json TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`)

db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT,
    mood INTEGER,
    daily_loss_limit REAL,
    max_trades INTEGER,
    walk_away_trigger TEXT,
    contract_signed INTEGER DEFAULT 0,
    tilt_triggered INTEGER DEFAULT 0,
    consecutive_losses INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`)

db.exec(`
  CREATE TABLE IF NOT EXISTS backtest_trades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT,
    pair TEXT,
    direction TEXT,
    result TEXT,
    pips REAL,
    conditions_json TEXT,
    grade TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`)

db.exec(`
  CREATE TABLE IF NOT EXISTS analysis_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_type TEXT,
    content_json TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`)

const existingSettings = db.prepare('SELECT id FROM settings LIMIT 1').get()
if (!existingSettings) {
  db.prepare(`
    INSERT INTO settings (account_size, daily_loss_limit_pct, max_drawdown_pct, default_risk_aplus, default_risk_a, default_risk_b, funded_firm)
    VALUES (5000, 5, 10, 1, 0.75, 0.5, 'My Broker')
  `).run()
}

for (const col of ['conditions_json TEXT','execution_review TEXT','discipline TEXT','bias_alignment TEXT','poi TEXT','achieved_rr REAL','planned_rr REAL','notes TEXT','result TEXT','grade TEXT','sl_pips REAL','screenshot_path TEXT','market TEXT','currency TEXT','halal_status TEXT','entry_price REAL','exit_price REAL','stop_price REAL','fees REAL']) {
  try { db.exec(`ALTER TABLE trades ADD COLUMN ${col}`) } catch (e) { /* already added */ }
}

for (const col of ['session TEXT','bias TEXT','pair TEXT','direction TEXT','date TEXT','pips REAL','grade TEXT','planned_rr REAL','sl_pips REAL','lot REAL','achieved_rr REAL','pnl REAL','result TEXT','conditions_json TEXT','notes TEXT','execution_review TEXT','bias_alignment TEXT','discipline TEXT','screenshot_path TEXT','would_take_live INTEGER','hindsight_bias TEXT','market TEXT','currency TEXT','halal_status TEXT','entry_price REAL','exit_price REAL','stop_price REAL','fees REAL']) {
  try { db.exec(`ALTER TABLE backtest_trades ADD COLUMN ${col}`) } catch (e) { /* already added */ }
}

// Made-up sample trades, added only when a table is empty
const stocks = [['DEMO-A','NSE','INR',500],['DEMO-B','US','USD',120],['DEMO-C','Saudi','SAR',80],['DEMO-D','LSE','GBP',40]]
const moves = [3,-1.5,2.2,4,-2,1.8,-1,5,0.9,-2.5,3.5,2,-1.2,2.8]
for (const table of ['trades','backtest_trades']) {
  if (db.prepare(`SELECT COUNT(*) n FROM ${table}`).get().n) continue
  moves.forEach((m, i) => {
    const [pair, market, currency, entry] = stocks[i % 4]
    const row = {
      date: new Date(Date.now() - (13 - i) * 86400000).toISOString().slice(0, 10),
      pair, market, currency, direction: 'BUY', bias: 'BULLISH', session: ['OPEN','MIDDAY','CLOSE'][i % 3],
      grade: ['A+','A','B'][i % 3], halal_status: ['HALAL','HARAM','DOUBTFUL','NOT CHECKED'][i % 4],
      entry_price: entry, exit_price: +(entry * (1 + m / 100)).toFixed(2), stop_price: entry * 0.98, fees: 1,
      lot: 10, sl_pips: 2, pips: m, planned_rr: 2, achieved_rr: +(m / 2).toFixed(2),
      pnl: +(entry * m / 10 - 1).toFixed(2), result: m > 0 ? 'WIN' : 'LOSS', notes: 'SAMPLE: ' + (m > 0 ? 'waited for the pullback, volume confirmed, held to target.' : 'entered early, volume was weak, stopped out.'),
      poi: JSON.stringify([['BREAKOUT','PULLBACK','SUPPORT BOUNCE','MOMENTUM'][i % 4]]),
      conditions_json: JSON.stringify([['BREAKOUT','PULLBACK','SUPPORT BOUNCE','MOMENTUM'][i % 4]]),
      execution_review: JSON.stringify([m > 0 ? 'STABLE' : 'FOMO']), discipline: m > 0 ? 'DISCIPLINED' : 'EMOTIONAL', bias_alignment: 'ALIGNED'
    }
    if (table === 'backtest_trades') { row.result = row.result.toLowerCase(); row.would_take_live = m > 0 ? 1 : 0; delete row.poi }
    const keys = Object.keys(row)
    db.prepare(`INSERT INTO ${table} (${keys}) VALUES (${keys.map(k => '@' + k)})`).run(row)
  })
}

if (!db.prepare('SELECT COUNT(*) n FROM strategy').get().n) {
  db.prepare('INSERT INTO strategy (rules_json,checklist_json,conditions_json) VALUES (?,?,?)').run("STOCK SWING AND INTRADAY RULES (sample)\n1. Trade only liquid stocks I have researched, with my own halal screening done first.\n2. No entry on results day or major company news.\n3. Trade with the daily trend.\n4. Enter on a pullback or a breakout with above-average volume.\n5. Set the stop beyond support or resistance before entering.\n6. Minimum reward to risk 2:1.\n7. Risk at most 1% of the account per trade.\n8. Stop for the day after two losses.", "{\"aplus\": \"All ten answers yes.\", \"a\": \"Core rules yes and three of questions 4\\u20137 yes.\", \"b\": \"Core rules yes and two of questions 4\\u20137 yes.\", \"no_trade\": \"Any core rule (1, 2, 3, 8, 9, 10) is no.\", \"questions\": [\"Have you checked there are no results or major news today?\", \"Is the daily trend clear?\", \"Does the trade follow that trend?\", \"Has price pulled back or broken out cleanly?\", \"Is volume above average?\", \"Is the path to target clear?\", \"Has the 1-hour candle confirmed?\", \"Is the stop beyond support or resistance?\", \"Is reward to risk at least 2?\", \"Is risk 1% or less?\"]}", "[\"Daily trend is clear\", \"Volume above average\", \"No results today\", \"Reward to risk at least 2\"]")
}

module.exports = db