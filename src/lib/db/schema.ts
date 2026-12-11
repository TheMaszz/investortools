export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS holdings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,
  shares REAL NOT NULL CHECK (shares > 0),
  avg_cost REAL NOT NULL CHECK (avg_cost >= 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  sector TEXT,
  account TEXT,
  opened_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_holdings_symbol ON holdings(symbol);

CREATE TABLE IF NOT EXISTS quotes (
  symbol TEXT NOT NULL,
  as_of TEXT NOT NULL,
  price REAL NOT NULL,
  change_pct REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (symbol, as_of)
);

CREATE TABLE IF NOT EXISTS price_bars (
  symbol TEXT NOT NULL,
  bar_date TEXT NOT NULL,
  open REAL NOT NULL,
  high REAL NOT NULL,
  low REAL NOT NULL,
  close REAL NOT NULL,
  adj_open REAL NOT NULL,
  adj_high REAL NOT NULL,
  adj_low REAL NOT NULL,
  adj_close REAL NOT NULL,
  volume REAL NOT NULL DEFAULT 0,
  source TEXT NOT NULL,
  PRIMARY KEY (symbol, bar_date)
);
CREATE INDEX IF NOT EXISTS idx_price_bars_symbol_date ON price_bars(symbol, bar_date DESC);

CREATE TABLE IF NOT EXISTS signals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,
  as_of TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('buy','hold','trim','sell')),
  confidence INTEGER NOT NULL CHECK (confidence BETWEEN 0 AND 100),
  price_at_signal REAL,
  buy_zone_low REAL,
  buy_zone_high REAL,
  target REAL,
  stop REAL,
  score_fundamentals REAL NOT NULL DEFAULT 50,
  score_valuation REAL NOT NULL DEFAULT 50,
  score_news REAL NOT NULL DEFAULT 50,
  score_technical REAL NOT NULL DEFAULT 50,
  entry_reasons TEXT NOT NULL DEFAULT '[]',
  risk_reasons TEXT NOT NULL DEFAULT '[]',
  summary TEXT,
  model TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_signals_symbol_asof ON signals(symbol, as_of DESC);

CREATE TABLE IF NOT EXISTS signal_outcomes (
  signal_id INTEGER NOT NULL REFERENCES signals(id) ON DELETE CASCADE,
  horizon_days INTEGER NOT NULL,
  checked_at TEXT NOT NULL,
  price REAL NOT NULL,
  return_pct REAL NOT NULL,
  PRIMARY KEY (signal_id, horizon_days)
);

CREATE TABLE IF NOT EXISTS news_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,
  published_at TEXT NOT NULL,
  source TEXT NOT NULL,
  headline TEXT NOT NULL,
  summary TEXT,
  url TEXT,
  sentiment REAL NOT NULL DEFAULT 0,
  importance INTEGER NOT NULL DEFAULT 3,
  tags TEXT NOT NULL DEFAULT '[]',
  model TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_news_symbol_published ON news_items(symbol, published_at DESC);

CREATE TABLE IF NOT EXISTS daily_briefs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brief_date TEXT NOT NULL UNIQUE,
  summary TEXT NOT NULL,
  items TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS news_digests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  digest_date TEXT NOT NULL UNIQUE,
  overview TEXT NOT NULL,
  items TEXT NOT NULL DEFAULT '[]',
  model TEXT,
  input_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS calendar_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('earnings','dividend','macro','review')),
  symbol TEXT,
  title TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_calendar_event_date ON calendar_events(event_date);

CREATE TABLE IF NOT EXISTS analyses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,
  as_of TEXT NOT NULL,
  kind TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT,
  input_hash TEXT,
  output TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_analyses_symbol_asof ON analyses(symbol, as_of DESC);
CREATE INDEX IF NOT EXISTS idx_analyses_kind_hash ON analyses(kind, input_hash);

CREATE TABLE IF NOT EXISTS job_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL,
  detail TEXT
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
`;
