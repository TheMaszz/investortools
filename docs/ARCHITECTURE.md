# สถาปัตยกรรม InvestorTools

เอกสารนี้อธิบายว่าแต่ละส่วนต่อกันอย่างไร ทำไมเลือกแบบนี้ และจะขยายต่อตรงไหน

---

## 1. หลักการออกแบบ

1. **ตัวเลขต้องตรวจย้อนได้** — การคำนวณทั้งหมดอยู่ใน TypeScript ที่อ่านง่ายและมี unit test ไม่ให้ AI คิดตัวเลข
2. **AI แตะแค่ข้อความ** — AI อ่านข่าว/เอกสารและให้คะแนนพร้อมเหตุผล จากนั้นโค้ดรวมคะแนนตามน้ำหนักที่ประกาศไว้
3. **จุดเดียวที่เรียก AI** — `withAiFallback()` ใน `src/lib/ai/index.ts` ทำให้สลับ Gemini ↔ Ollama ↔ Groq ได้โดยไม่แก้หน้าจอ
4. **อ่านอย่างเดียว** — ไม่มี OAuth ของโบรกเกอร์ ไม่มีคำสั่งซื้อขาย ไม่มี credential ที่แตะพอร์ตจริง
5. **Local-first** — SQLite ไฟล์เดียว ข้อมูลไม่ออกจากเครื่อง ยกเว้นข้อความที่ส่งให้ AI provider ตามที่ตั้งค่า

---

## 2. ภาพรวมการไหลของข้อมูล

```text
Finnhub ──┐
          ├─► providers ─► jobs/daily ─► repositories ─► SQLite
SEC EDGAR ┘                     │                         │
                                ▼                         ▼
                       ai/ (Gemini/Ollama/Groq)     portfolio/service
                                │                         │
                                ▼                         ▼
                         sentiment / tags          RSC pages + API routes
                                                          │
                                                          ▼
                                                    เบราว์เซอร์
                                                    
```

แยกชัดเจน 3 ชั้น:

- **Ingestion** — `src/lib/providers/*` และ `src/lib/jobs/daily.ts`
- **Storage/Compute** — `src/lib/db/*`, `src/lib/portfolio/*`, `src/lib/scoring/*`
- **Presentation** — `src/app/**` และ `src/components/**`

---

## 3. การเรนเดอร์หน้าเว็บ

โปรเจกต์เปิด `cacheComponents` และ `partialPrefetching` ใน `next.config.ts`

- ทุกหน้าดึงข้อมูลผ่าน SQLite แบบ synchronous จึงต้องเรียก `await connection()` ก่อนอ่าน เพื่อบอกว่าเป็นข้อมูล runtime
- หน้าเพจห่อเนื้อหา dynamic ด้วย `<Suspense fallback={<PageSkeleton />}>` ทำให้ static shell ส่งถึงผู้ใช้ก่อน แล้วค่อยสตรีมข้อมูลจริง
- `src/components/layout/app-sidebar.tsx` ใช้ `usePathname()` จึงต้องอยู่ใน `<Suspense>` ตามข้อกำหนดของ Cache Components
- หน้า `/tickers/[symbol]` เรียก `notFound()` เมื่อไม่พบหุ้น เนื่องจาก shell ถูกส่งก่อน ตัว response จะยังเป็น HTTP 200 แต่เนื้อหาเป็นหน้า 404 พร้อม `noindex` ตามพฤติกรรมสตรีมของ Cache Components
- `next dev`/`next build` อาจเขียน `AGENTS.md` ใหม่ ห้ามลบเฉพาะบล็อก generated โดยไม่มีเหตุผล

---

## 4. โครงสร้างโฟลเดอร์และหน้าที่

```text
src/app/
  layout.tsx                 ฟอนต์ Geist + Anuphan (เฉพาะไทย) + Geist Mono, ธีม dark, metadata, Toaster
  not-found.tsx              404 ที่มีแบรนด์
  (app)/layout.tsx           shell: sidebar, mobile nav, top bar, footer disclaimer
  (app)/*/page.tsx           หน้าจอหลักทั้งหมด
  api/*/route.ts             JSON endpoints
  globals.css                design tokens, named text styles, motion utilities

src/components/
  layout/                    sidebar, bottom tabs มือถือ, top bar (ค้นหา สถานะตลาด ความสดของราคา),
                             command palette (Ctrl K), page header
  common/                    panel, stat strip, signal badge + confidence ring, range bar (จุดยอมแพ้ถึงเป้าหมาย),
                             allocation bar, limit bar, delta, news/event list, skeletons
  charts/                    interactive-chart (SVG เขียนเอง: hover, คีย์บอร์ด, ช่วงเวลา, เส้น overlay)
  dashboard/                 portfolio hero, action queue, levels board
  ticker/                    price chart + toggle overlay, score breakdown
  portfolio/                 ฟอร์มเพิ่ม/แก้ไขหุ้น, ตารางเรียงและกรองได้, ปุ่มลบ
  morning/ settings/         checklist รายวัน, ปุ่มรันงานรายวัน
  ui/                        shadcn primitives ที่ปรับตามระบบดีไซน์ (button, input, sheet, alert dialog, tooltip, toast)

src/lib/
  domain/types.ts            Holding, Quote, Signal, NewsItem, Position, ...
  db/client.ts               singleton + WAL + สร้าง schema ครั้งแรก
  db/schema.ts               SQL ทั้งหมด (idempotent)
  db/repositories/*.ts       query เฉพาะตาราง
  providers/finnhub.ts       quote + company news (zod validate)
  providers/sec-edgar.ts      submissions, filings, companyfacts + throttle
  ai/types.ts                interface AiProvider
  ai/gemini.ts|ollama.ts|groq.ts
  ai/index.ts                provider selection + fallback
  ai/json.ts                 แกะ/ตรวจ JSON จากโมเดล
  ai/prompts.ts              prompt กลาง
  analysis/fundamentals.ts   คะแนนจากตัวเลขงบ
  analysis/valuation.ts      คะแนนจาก multiple
  analysis/news.ts           คะแนนจาก sentiment/importance
  analysis/technicals.ts     SMA, RSI, ATR
  analysis/signal.ts         ประกอบร่างสัญญาณ + โซนราคา
  scoring/score.ts           weighted score + decideAction (+ test)
  portfolio/service.ts       มูลค่า น้ำหนัก P&L รายกลุ่ม มูลค่าพอร์ตย้อนหลัง
  jobs/daily.ts              pipeline งานรายวัน + job_runs
  env.ts                     อ่าน env แบบมีค่าเริ่มต้น
  format.ts                  ตัวเลข วันที่ เปอร์เซ็นต์ ไทย/USD
```

---

### ระบบดีไซน์

- พื้นหลังเรียบ ใช้เฉพาะ `#000000 #181818 #1F1F1F #272727 #313131 #131209` ไม่มี gradient ยกเว้นข้อความหัวเรื่องบนหน้าเริ่มต้นและ 404
- สีสถานะ (เขียว เหลืองอำพัน แดง) ใช้กับตัวอักษร ไอคอน และเส้นข้อมูลเท่านั้น และมีไอคอนหรือป้ายข้อความคู่กันเสมอ ไม่พึ่งสีอย่างเดียว
- ฟอนต์: Geist สำหรับละตินและตัวเลข (tabular figures) โดย Anuphan เติมเฉพาะตัวอักษรไทยผ่าน font stack
- ทุกข้อความใช้ named style ใน `globals.css` (`heading-*`, `title-*`, `body-*`, `button-*`, `caption-*`) ที่อิงสเกลของ Tailwind
- ระยะห่างใช้เฉพาะ 0, 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96 พิกเซล รัศมีใช้ค่ามาตรฐานของ Tailwind
- การเคลื่อนไหวใช้ `ease-base` (`cubic-bezier(0.22, 1, 0.36, 1)`) animate เฉพาะ transform และ opacity และลดเหลือการเปลี่ยนทันทีเมื่อผู้ใช้ตั้ง reduced motion
- ไอคอนใช้ Phosphor ทั้งหมด

### การโต้ตอบที่ควรรู้

- `InteractiveChart` วัดขนาดด้วย `ResizeObserver` และวาดเป็น SVG เอง ไม่มี library กราฟ ใช้ทั้งกราฟพอร์ตและกราฟราคา
- `RangeBar` แสดงราคาปัจจุบันระหว่างจุดยอมแพ้กับเป้าหมาย พร้อมโซนซื้อและต้นทุน
- สมุดสัญญาณตัดสิน "ชนะตลาด" เทียบ SPY เป็นหลัก (`lib/scoring/track-record.ts`) และยังแสดง "ถูกทิศราคา" (`lib/scoring/outcome.ts`) เป็นตัวรอง
- ติ๊ก checklist สรุปเช้าเก็บใน `localStorage` ต่อวัน ไม่ถูกส่งไปที่เซิร์ฟเวอร์

---

## 5. โมเดลข้อมูล (SQLite)

สร้างอัตโนมัติเมื่อเรียก `getDb()` ครั้งแรก ด้วย `CREATE TABLE IF NOT EXISTS` จึงไม่มี migration framework ในเวอร์ชันนี้

| ตาราง | เก็บอะไร | หมายเหตุ |
| --- | --- | --- |
| `holdings` | symbol, `asset_type` (`stock`/`etf`), `etf_scope` (`broad`/`sector`), shares, avg_cost, sector, account | หนึ่งแถว = หนึ่งล็อต/บัญชี; แถวเดิมที่ sector เป็น ETF ถูกตั้งเป็น `etf` ตอน migrate ครั้งแรก |
| `quotes` | symbol + as_of + price + change_pct | primary key `(symbol, as_of)` เก็บย้อนหลังได้ |
| `price_bars` | แท่งราคารายวัน: open/high/low/close (ดิบ) + adj_* (ปรับปันผล/split) + volume + source | primary key `(symbol, bar_date)` + index `(symbol, bar_date DESC)` ดิบไว้แสดงผล, `adj_*` ใช้คำนวณตัวชี้วัดเท่านั้น |
| `signals` | action, confidence, 4 คะแนน, ราคา, เหตุผล JSON, `data_json` | หนึ่งแถวต่อ symbol ต่อวัน; `data_json` เก็บสถานะชั้น วันที่ข้อมูล และที่มาของเหตุผล |
| `signal_outcomes` | ผลตอบแทนที่ 30/90 วัน + `benchmark_return_pct` (SPY) + `start_date`/`end_date` | ใช้ในสมุดสัญญาณ (แถวเก่าไม่มีข้อมูล SPY) |
| `news_items` | headline, summary, sentiment, importance, tags, `reasons` | เก็บข่าวดิบแม้ AI ล้มเหลว (`model` ว่าง = ยังไม่วิเคราะห์); `reasons` ผ่านการตรวจที่มาแล้วเท่านั้น |
| `daily_briefs` | สรุปเช้าต่อวัน | `brief_date` unique |
| `calendar_events` | งบ/ปันผล/มหภาค/ทบทวน | ใช้เตือนในหน้าเจาะหุ้น |
| `analyses` | ผล AI + input hash | แคชผลวิเคราะห์ข่าว (index `(kind, input_hash)`) และ audit |
| `job_runs` | สถานะงานรายวัน | ok / partial / skipped |
| `app_settings` | key-value | เก็บ `data_mode`, `seeded_at`, `prices:full_refetch:<SYMBOL>` (วันที่ refetch เต็มชุดล่าสุด), `prices:not_found:<SYMBOL>` |

`data/` ถูก gitignore เพราะมีพอร์ตจริง การ backup คือคัดลอกโฟลเดอร์นี้ตอนแอปปิด

---

### 5.1 ราคาย้อนหลัง (`price_bars`)

- แหล่งข้อมูล: Tiingo End-of-Day ผ่าน interface `PriceProvider` (`providers/price-provider.ts`) เลือกตัวที่ใช้ที่จุดเดียวใน `providers/prices.ts` จะสลับเป็น Twelve Data ให้เขียน provider ใหม่แล้วแก้บรรทัดเดียวนั้น
- Free tier ของ Tiingo: 50 request/ชั่วโมง, 1,000/วัน, 500 symbol/เดือน หนึ่ง symbol ใช้ 1 request ต่อรอบ (บวก 1 เมื่อต้อง refetch เต็มชุด) ถ้าพอร์ตเกิน 50 ตัว job จะหยุดเมื่อชน limit แล้วรันซ้ำทำต่อ โดยตัวที่ยังไม่มีข้อมูลหรือเก่าสุดจะถูกทำก่อน
- `backfillPrices()` (`jobs/backfill-prices.ts`): ครั้งแรกย้อนหลัง 2 ปี, ครั้งถัดไปดึงจากแท่งล่าสุดถอยหลัง 5 วัน, refetch เต็มชุดทุก 30 วัน และทันทีเมื่อ adjClose ของวันที่ซ้อนกันต่างจากที่เก็บไว้ (แปลว่ามี split/ปันผลใหม่) เพื่อไม่ให้ชุด adjusted มีรอยต่อ การ refetch เต็มชุดเริ่มจากแท่งแรกที่เก็บไว้ ไม่ตัดประวัติเก่า
- กฎเหล็ก: ตัวชี้วัด (SMA/RSI/ATR) คำนวณจาก `adj_*` ผ่าน `technicalInputFromBars()` เท่านั้น หน้าจอแสดงราคาดิบ
- `assessPriceHealth()` (`analysis/price-health.ts`) ตรวจต่อ symbol: แท่ง < 200 = "ข้อมูลไม่พอ" ไม่คำนวณ MA200, ความสดของแท่งล่าสุด, ช่องว่าง, adjusted กระโดดผิดปกติ, symbol ที่ provider ไม่รู้จัก
- รัน: `npm run backfill` (ตัวเลือก `--symbols=AAPL,MSFT`, `--years=2`, `--full`) และเป็น step `prices` ใน `runDailyJob` ก่อนขั้น quotes

---

## 6. เครื่องยนต์ให้สัญญาณ

### 6.1 คะแนน 4 ชั้น

แต่ละชั้นให้ 0–100 แล้วรวมแบบถ่วงน้ำหนัก (`weightedScore`) น้ำหนัก normalize อัตโนมัติถ้าผู้ใช้แก้ผลรวมไม่เป็น 1

```text
total = 0.30·fundamentals + 0.25·valuation + 0.25·news + 0.20·technical
```

### 6.1.1 ETF

`asset_type` มี 3 แบบ: `stock`, `etf` (ตลาดกว้าง เช่น VOO) และ `etf_sector` (เฉพาะกลุ่ม/ธีม เช่น QQQ) ในฐานข้อมูลเก็บเป็นสองคอลัมน์ (`asset_type` = stock/etf, `etf_scope` = broad/sector) เพราะ CHECK ของคอลัมน์แก้ภายหลังไม่ได้โดยไม่สร้างตารางใหม่

ETF ไม่มีงบและ P/E ของบริษัท จึง**ข้าม**ชั้นพื้นฐานกับมูลค่า (สถานะ `skipped` ไม่ใช่คะแนนต่ำ) แล้วคิดคะแนนจากข่าวกับเทคนิค น้ำหนักชุดนี้อยู่ที่ `ETF_LAYER_WEIGHTS` (ข่าว 0.25, เทคนิค 0.20) และถูก normalize ให้รวมเป็น 1

- **ตัวกันสัดส่วนพอร์ต** (`positionWeightPenalty`, `POSITION_WEIGHT_CAPS`): เพดานหุ้น 15% · ETF ตลาดกว้าง 75% · ETF เฉพาะกลุ่ม 25% ใต้เพดานไม่หักคะแนน เกินเพดานหักจากคะแนนรวมเป็นเส้นตรงจนหักเต็ม 20 คะแนนที่ 1.5 เท่าของเพดาน **หักอย่างเดียว ไม่เคยเพิ่มคะแนน** ผลเก็บใน `data.portfolioGuard` {weight, cap, penalty} หน้าความเสี่ยงใช้เพดานชุดเดียวกัน
- ETF ไม่ใช้ตัวเลขงบเลย แม้ cache จะมี และกฎ override ของงบไม่ทำงาน
- coverage ของ ETF นับเฉพาะชั้นที่ใช้ จึงเป็น 100% เมื่อข่าวและเทคนิคมีข้อมูลครบ
- กลุ่มธุรกิจที่มีแต่ ETF ตลาดกว้างไม่นับเทียบเพดานกลุ่ม 40% (เป็นแค่ป้ายกำกับ ไม่ใช่การกระจุกตัวในอุตสาหกรรม)
- คะแนนที่อ่านกลับ (`Signal.scores`) เป็น `null` สำหรับชั้นที่ `none`/`skipped` ส่วนคอลัมน์ `score_*` ใน DB ยังเป็น NOT NULL จึงเก็บ 50 เป็น placeholder เท่านั้น

### 6.2 การตัดสิน

`decideAction(total, scores)` เรียงตามลำดับ (กฎ 1–2 ใช้เฉพาะเมื่อชั้นพื้นฐานมีคะแนนจริง ชั้นที่ไม่มีข้อมูลหรือถูกข้ามไม่กระตุ้นกฎ):

1. `fundamentals < 30` → sell (override)
2. `fundamentals < 40` และ `total ≥ 50` → trim (override)
3. `total ≥ 70` → buy
4. `total ≥ 50` → hold
5. `total ≥ 35` → trim
6. อื่น ๆ → sell

Confidence มาจากระยะห่างจาก 50: `50 + |total − 50|` ถูก clamp ที่ 55–95

### 6.3 โซนราคา

`buildSignalDraft()` ใช้ ATR14:

```text
buyZoneLow  = price − 0.75·ATR
buyZoneHigh = price − 0.15·ATR
target      = price + 4·ATR   (2·ATR เมื่อ valuation < 35)
stop        = price − 2·ATR
```

ค่าเหล่านี้เป็น "กรอบอ้างอิงจากความผันผวน" ไม่ใช่เป้าราคาที่คาดการณ์

### 6.4 การปรับกฎ

แก้ที่ `src/config/scoring.ts` ที่เดียว: น้ำหนัก, threshold, เพดานพอร์ต, ตัวคูณ ATR แล้วรีสตาร์ท dev server หน้า `/settings` จะสะท้อนค่าใหม่ทันที

---

## 7. ขอบเขตของ AI

interface กลาง (`src/lib/ai/types.ts`) มีสองงาน:

- `classifyNews()` — คืน sentiment (−1..1), importance (1–5), tags, summary
- `reviewThesis()` — ตรวจ thesis ของหุ้นจากข้อความ

ทุก provider ต้องผ่าน `json.ts` เพื่อกันโมเดลตอบนอก schema

`withAiFallback()`:

1. เรียง primary → fallback (ตัดซ้ำ)
2. ข้าม provider ที่ `isConfigured() === false`
3. ถ้า provider แรก throw จะลองตัวถัดไป
4. ถ้าทุกตัวล้มเหลว โยน error ตัวสุดท้าย

ผลลัพธ์ของงานรายวันจึงยังเก็บข่าวดิบได้แม้ AI ใช้ไม่ได้ (มี `try/catch` เฉพาะขั้น classify)

> ข้อความข่าวจะถูกส่งออกไปยัง provider ที่เลือก (Gemini/Groq อยู่บนคลาวด์) — ถ้าไม่ต้องการให้ข้อมูลออกนอกเครื่อง ให้ใช้ Ollama

---

## 8. งานรายวัน

`runDailyJob()` ใน `src/lib/jobs/daily.ts`

```text
1. อ่าน holdings → unique symbols (ไม่มีหุ้น → skipped แล้วจบ)
2. prices        backfillPrices(holdings + SPY) ถ้ามี TIINGO_API_KEY
3. quotes        Finnhub quote ทีละตัว (หน่วง 1.1s)
4. news          ดึงข่าว 3 วันย้อนหลัง สูงสุด 5 ชิ้น/symbol เก็บเป็นข่าวดิบ
5. analyze       วิเคราะห์ข่าวดิบ 30 วันล่าสุดด้วย AI: ใช้แคช (analyses.input_hash) ก่อน
                 แล้วค่อยเรียก AI ภายในเพดาน ตรวจที่มาของเหตุผลก่อนบันทึก
6. digest        คัดข่าวที่ควรอ่านด้วย AI หนึ่งครั้ง (ข้ามถ้าชุดข่าวเดิม)
7. fundamentals  SEC companyfacts → ตัวเลขพื้นฐาน cache 7 วัน (ต้องมี SEC_USER_AGENT)
8. signals       buildSymbolSignal ต่อ symbol → createSignal (หนึ่งสัญญาณต่อ symbol ต่อวัน)
9. outcomes      ติดตามผลที่ 30/90 วัน เทียบ SPY
10. brief        สรุปเช้าจากสัญญาณที่เปลี่ยนจากครั้งก่อน
11. บันทึก job_runs + คืน report { status, steps }
```

ทุก step ทำงานต่อได้แม้ step ก่อนหน้าล้มเหลว และทุก step รันซ้ำได้โดยข้อมูลไม่ซ้ำ

สถานะรวม:

- `partial` ถ้ามี step ใด failed → HTTP 207
- `skipped` ถ้าทุก step ถูกข้าม
- `ok` otherwise

### 8.1 สัญญาณ (`analysis/signal-pipeline.ts`)

- ฟังก์ชันล้วน ไม่แตะ DB/เครือข่าย รับ แท่งราคา (adjusted), quote ดิบ, ตัวเลขงบที่สกัดจาก SEC, ข่าวที่วิเคราะห์แล้ว
- แต่ละชั้นมีสถานะ `ok | partial | none` (ดู `LAYER_WEIGHT_FACTOR` ใน `config/scoring.ts`): ok = น้ำหนักเต็ม, partial = ลดครึ่ง, none = ไม่นับและ normalize น้ำหนักที่เหลือใหม่ ไม่เติม 50 แทนข้อมูลที่ขาด
- น้ำหนักที่มีข้อมูลรวมกัน (coverage) ต่ำกว่า 40% → ไม่ออกสัญญาณและรายงานเหตุผล ความมั่นใจถูกลดตาม coverage
- ชั้นเทคนิค: แท่ง < 50 = none, ขาด MA200/ราคาล้าหลัง = partial
- ชั้นพื้นฐาน: ตัวเลขหลัก 6 ตัว มี ≥ 4 = ok, 1–3 = partial, 0 = none
- ชั้นมูลค่า: ต้องมี P/E จากราคา ÷ EPS TTM (EPS ติดลบ = none), มี PEG = ok; EV/Sales และ P/E เทียบประวัติ **ยังไม่คำนวณ**
- ชั้นข่าว: นับเฉพาะข่าวที่ AI วิเคราะห์แล้ว (ข่าวดิบไม่นับ) ≥ 3 รายการ = ok
- ETF (เช่น VOO) ไม่มีงบ XBRL ใน SEC → ชั้นพื้นฐานและมูลค่า = none ทุกครั้ง
- เหตุผลเข้า/ออกทุกข้อผูกกับที่มา (`ReasonSource`): ค่าที่คำนวณ (พร้อมวันที่ของข้อมูล), เลข filing SEC พร้อมลิงก์, หรือข่าวพร้อมลิงก์ ถ้าไม่มีที่มาให้อ้างจะไม่แสดงเป็นเหตุผล
- `signals.data_json` (`SignalData`) เก็บสถานะแต่ละชั้น, coverage, วันที่ของข้อมูล (แท่งราคา quote งบ ข่าว), `inputHash` และเหตุผลพร้อมที่มา
- รันซ้ำวันเดียวกัน: `inputHash` เดิม = ไม่แตะ, เปลี่ยน = แทนที่แถวของวันนั้น

### 8.2 ตัวเลขพื้นฐานจาก SEC (`analysis/sec-facts.ts`)

- ticker → CIK จาก `company_tickers.json` (SEC ใช้ `BRK-B` แอปใช้ `BRK.B`), companyfacts จาก `data.sec.gov` (10 req/s หน่วง 150ms)
- fact ซ้ำของงวดเดียวกันเลือกตัวที่ยื่นล่าสุด; งบ 10-Q เป็นตัวเลขสะสมตั้งแต่ต้นปีงบ จึงใช้ TTM = ปีงบล่าสุด + YTD ปัจจุบัน − YTD ปีก่อน
- tag ของรายได้/capex/หนี้เปลี่ยนตามปี เลือก tag ที่มีข้อมูลล่าสุด; ข้อมูลงบเก่าเกิน 18 เดือนไม่ให้คะแนน
- cache ตัวเลขที่สกัดแล้วใน `app_settings` คีย์ `sec:fundamentals:<SYMBOL>`

### 8.3 สมุดสัญญาณ (`jobs/outcomes.ts`, `scoring/track-record.ts`)

- จุดตรวจ 30 และ 90 วันปฏิทินนับจากวันที่ของแท่งราคาที่สัญญาณใช้ ผลตอบแทนคำนวณจาก adjusted close ของหุ้นและ SPY ช่วงวันเดียวกัน (รวมปันผลทั้งสองฝั่ง) ถ้าไม่มีราคา SPY ในช่วงนั้นจะไม่บันทึกผลและรายงาน
- "ชนะตลาด": buy/hold ถูกเมื่อชนะ SPY, trim/sell ถูกเมื่อแพ้ SPY (เท่ากัน = พลาด) แสดงแยกตามระดับความมั่นใจ (สูง ≥ 80, กลาง ≥ 65, ต่ำ) พร้อมจำนวนตัวอย่าง และเตือนเมื่อตัวอย่าง < 20
- ไม่มีโค้ดส่วนไหนปรับน้ำหนักอัตโนมัติจากผลที่ได้

### 8.4 คุณภาพ AI (`jobs/analyze-news.ts`, `ai/sources.ts`)

- แคช: `analyses.input_hash` = sha256(เวอร์ชัน prompt + symbol + หัวข่าว + เนื้อหา + แหล่ง + เวลา) เปลี่ยน `NEWS_PROMPT_VERSION` เมื่อแก้ prompt เพื่อล้างแคช
- AI ต้องคืนเหตุผลพร้อม `sourceId` (`news:<id>`) โค้ดทิ้งเหตุผลที่รูปแบบผิดหรืออ้างที่มาที่ไม่ตรงกับที่ส่งไปจริง และเก็บเฉพาะที่ผ่านใน `news_items.reasons`
- ส่งให้ provider (รวมคลาวด์) เฉพาะ ticker และข้อความข่าวสาธารณะ ไม่ส่งจำนวนหุ้น ต้นทุน มูลค่า น้ำหนักในพอร์ต หรือกลุ่มธุรกิจ (มี test ตรวจ prompt)

---

## 9. ความปลอดภัย

- env ทั้งหมดอ่านฝั่ง server; ไม่มี `NEXT_PUBLIC_` ของ secret
- `/api/cron/daily` ตรวจ bearer secret ถ้าตั้ง `CRON_SECRET`
- ไม่มี auth ระดับผู้ใช้ เพราะออกแบบให้รันเครื่องเดียว หากเปิดพอร์ตออก LAN ต้องเพิ่ม Basic Auth/reverse proxy
- `robots: noindex, nofollow` กันเครื่องมือค้นหา
- API ไม่มี CORS แบบเปิดกว้าง และไม่ส่งข้อมูล env ดิบออกไป

---

## 10. การขยายต่อ

### เพิ่มแหล่งข้อมูลใหม่

1. สร้าง `src/lib/providers/<name>.ts` พร้อม zod schema และ error type กลาง
2. เพิ่ม setting key ใน `src/config/settings-keys.ts` แล้วอ่านผ่าน `src/lib/settings/app-config.ts` (อย่าเพิ่มใน `.env.example` เว้นแต่จำเป็นจริง ๆ) พร้อมช่องในหน้า `/settings`
3. เรียกจาก `jobs/daily.ts` เป็น step ใหม่ แล้วรายงานใน `JobReport`
4. เก็บข้อมูลลง repository ใหม่ใน `src/lib/db/repositories/`

### เพิ่ม Telegram

สร้าง provider แจ้งเตือนที่อ่าน `daily_briefs`/`signals` แล้วส่งข้อความ — ไม่ต้องแตะหน้าจอเดิม

### เพิ่ม watchlist

เพิ่มตาราง `watchlist` (symbol, note, added_at) และหน้าใหม่ที่อ่าน quote/signal โดยไม่ต้องมี holding

---

## 11. ช่องว่างที่รู้อยู่

- migration มีเฉพาะแบบเพิ่มคอลัมน์ (`db/migrations.ts`, idempotent) ยังไม่มีการเปลี่ยน/ลบคอลัมน์
- ยังไม่มี auth และ rate limit ภายในแอป
- ยังไม่มี background worker; งานรายวันต้องถูกเรียกจากภายนอก
- ชั้นมูลค่ายังไม่มี EV/Sales และ P/E เทียบประวัติตัวเอง; earnings surprise ยังไม่มีแหล่งข้อมูล; PEG ใช้การเติบโต EPS แบบ YTD เทียบ YTD ปีก่อน ซึ่งผันผวนได้
- ESLint เป็น major ใหม่ อาจมี warning จาก peer dependency ของ `eslint-config-next`

---

## 12. เดสก์ท็อป (Electron)

- `electron/main.js` เปิด Next standalone server (`.next/standalone/server.js`) ด้วย Electron ในโหมด Node (`ELECTRON_RUN_AS_NODE=1`) บน `127.0.0.1` พอร์ตคงที่ 38471 (ถ้าซ้ำจะเลือกพอร์ตว่างให้อัตโนมัติ)
- แอปที่ติดตั้งแล้วอ่านฐานข้อมูลและ `.env` จาก `%APPDATA%\InvestorTools` ไม่แตะไฟล์ในโปรเจกต์; หน้าต่างจะรอ `/api/health` ตอบก่อนแล้วจึงโหลด UI
- `better-sqlite3` เป็น prebuild แบบ N-API จึงใช้ร่วมกับ Node ที่มากับ Electron ได้โดยไม่ต้อง rebuild
- `scripts/prepare-electron.mjs` คัดลอก `public`/`.next/static`, ลบ `.env` และ `data/` ออกจาก standalone (กันความลับ/พอร์ตจริงหลุดไปกับ installer) และแปลง junction เป็นไฟล์จริงก่อนแพ็ก
- `electron-builder.yml` แพ็กเป็น NSIS installer และ portable โดยวางเซิร์ฟเวอร์ไว้ใน `resources/server` (ไม่เข้า asar เพราะต้องรันด้วย Node ภายนอก)

