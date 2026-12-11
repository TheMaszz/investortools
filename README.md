# InvestorTools

แดชบอร์ดวิเคราะห์หุ้นส่วนตัวสำหรับพอร์ตใน Webull — รวมราคา งบการเงิน ข่าว และแผนของผู้บริหาร แล้วสรุปเป็นสัญญาณ **ซื้อ / ถือ / ลดสัดส่วน / ขาย** พร้อมเหตุผล โซนซื้อ เป้าหมาย และจุดยอมแพ้

> เครื่องมือช่วยตัดสินใจ ไม่ใช่คำแนะนำการลงทุน ระบบเป็น **read-only** ไม่เชื่อมสิทธิ์ซื้อขายและไม่ส่งคำสั่งไปยังโบรกเกอร์

---

## สถานะปัจจุบัน

ทำงานได้แล้ว:

- พอร์ต manual: เพิ่ม/ลบหุ้น ต้นทุน จำนวนหุ้น กลุ่มธุรกิจ และบัญชี
- ภาพรวมพอร์ต: มูลค่า กำไรขาดทุน น้ำหนัก รายการสัญญาณล่าสุด กราฟมูลค่าพอร์ต 30 วัน
- หน้าเจาะหุ้น `tickers/[symbol]`: เหตุผล 4 ชั้นคะแนน โซนราคา ATR ข่าว และปฏิทิน
- สรุปเช้า ความเสี่ยงพอร์ต และสมุดสัญญาณ (พร้อมผลตอบแทน 1/3 เดือนจากข้อมูลตัวอย่าง)
- API สำหรับอ่านข้อมูลและรับงานรายวัน
- งานรายวัน: ดึงราคาและข่าวจาก Finnhub, จำแนกข่าวด้วย AI (ถ้าตั้งค่า), สร้างสรุปเช้า

ประสบการณ์ใช้งาน:

- กราฟมูลค่าพอร์ตและกราฟราคารายหุ้นแบบโต้ตอบ: ลากเมาส์หรือกดลูกศรซ้ายขวา ตัวเลขหัวกราฟเปลี่ยนตามวันที่ชี้ เลือกช่วง 1 เดือน, 3 เดือน, ทั้งหมด
- กราฟราคาซ้อนค่าเฉลี่ย 50 วัน โซนซื้อ เป้าหมาย จุดยอมแพ้ และต้นทุนของคุณ เปิดปิดได้
- ค้นหาแบบเร็ว `Ctrl K` ไปที่หุ้นหรือหน้าใดก็ได้
- ตารางพอร์ตเรียงได้ กรองตามสัญญาณได้ แก้ไขจำนวนหุ้นและต้นทุนได้โดยไม่ต้องลบแล้วเพิ่มใหม่
- แถบสถานะตลาดสหรัฐและความสดของราคา เตือนเมื่อข้อมูลเก่ากว่า 36 ชั่วโมง
- รายการสิ่งที่ควรทำในสรุปเช้า ติ๊กได้และจำไว้เฉพาะวัน
- ปุ่มรันงานรายวันในหน้าตั้งค่า พร้อมผลแต่ละขั้น
- มือถือใช้แถบเมนูล่างและรายการแบบการ์ดแทนตารางกว้าง

ยังไม่ทำ (ตามแผนสัปดาห์ถัดไป):

- คำนวณสัญญาณใหม่จากข้อมูลจริงอัตโนมัติ (ตอนนี้สัญญาณมาจาก seed หรือไลบรารีวิเคราะห์)
- ประเมินผลสัญญาณครบกำหนด 30/90 วันโดยอัตโนมัติ
- Watchlist, Telegram, นำเข้า CSV และซิงก์ Webull

---

## เทคโนโลยี

| ส่วน | ที่ใช้ |
| --- | --- |
| Framework | Next.js 16.5.1 (App Router, Turbopack, Cache Components) |
| เดสก์ท็อป | Electron 45 + electron-builder (Windows 11) |
| UI | React 19.3, Tailwind CSS v4, shadcn/ui (base-nova), Phosphor Icons |
| ภาษา | TypeScript |
| ฐานข้อมูล | SQLite ผ่าน `better-sqlite3` (ไฟล์ในเครื่อง) |
| AI | Gemini ↔ Ollama ↔ Groq สลับได้ผ่าน env พร้อม fallback |
| แหล่งข้อมูล | Finnhub (ราคา/ข่าว), SEC EDGAR (10-K, 10-Q, 8-K, XBRL) |
| ฟอนต์ | Geist (ตัวอักษรละตินและตัวเลข) + Anuphan (เติมเฉพาะอักษรไทย) + Geist Mono (โค้ดและคำสั่ง) |

---

## เริ่มใช้งาน

```bash
npm install
copy .env.example .env      # macOS/Linux: cp .env.example .env
npm run dev
```

เปิด <http://localhost:3000> แล้วเพิ่มหุ้นที่หน้า **พอร์ต**

ถ้าอยากดูหน้าจอเต็มก่อนใส่พอร์ตจริง:

```bash
npm run db:seed             # ใส่หุ้นตัวอย่าง 6 ตัว + ราคา/ข่าว/สัญญาณ
npm run db:demo             # ล้างข้อมูลเดิมแล้ว seed ใหม่
npm run db:reset            # ล้างข้อมูลทั้งหมด
```

ข้อมูลตัวอย่างจะถูกทำเครื่องหมาย `data_mode=demo` และแสดงแบนเนอร์เตือนบนหน้าภาพรวม ห้ามใช้ตัดสินใจลงทุนจริง

### ข้อมูลจริงหรือข้อมูลตัวอย่าง?

`data_mode` ในฐานข้อมูลเป็นตัวตัดสินว่าหน้าจอแสดงข้อมูลจริงหรือตัวอย่าง:

- **ข้อมูลตัวอย่าง**: เกิดจาก `db:seed` / `db:demo` และมีแบนเนอร์เตือนบนหน้าภาพรวม
- **ข้อมูลจริง**: ยังไม่มีแบนเนอร์ และราคา/ข่าวจะถูกเขียนทับด้วยข้อมูลจาก Finnhub ทุกครั้งที่รันงานรายวัน

ถ้าใส่ `FINNHUB_API_KEY` แล้วแต่ยังเห็นแบนเนอร์ ให้ล้างข้อมูลตัวอย่างก่อน:

```bash
npm run db:reset     # ล้างทุกตาราง (รวม data_mode=demo)
# แล้วเพิ่มหุ้นจริงที่หน้า /portfolio
npm run job:daily    # ดึงราคา + ข่าวจริง และวิเคราะห์ด้วย AI
```

หลัง `db:reset` ค่า `data_mode` จะถูกล้าง ระบบจึงถือว่าเป็นข้อมูลจริงของคุณเอง

---

## เดสก์ท็อป Windows 11 (Electron)

แอปเดสก์ท็อปคือหน้าต่าง Electron ที่รันเซิร์ฟเวอร์ Next.js ตัวเดียวกันในเครื่อง (127.0.0.1) แล้วแสดงผลเป็นหน้าต่างปกติ ไม่ต้องเปิดเบราว์เซอร์และไม่ต้องมี Node.js ติดตั้งตอนใช้งาน

```bash
npm run electron:dev      # พัฒนา: เปิด next dev + หน้าต่าง Electron (hot reload)
npm run electron:start    # build แล้วเปิดหน้าต่างเดสก์ท็อปทันที (ไม่สร้าง installer)
npm run electron:pack     # build เป็นโฟลเดอร์ release/win-unpacked ไว้ทดสอบ
npm run electron:build    # build เป็น installer + portable ใน release/
```

ไฟล์ที่ได้จาก `electron:build`:

- `release/InvestorTools-Setup-0.1.0.exe` — ตัวติดตั้ง (ติดตั้งเฉพาะผู้ใช้ ไม่ต้องสิทธิ์ admin)
- `release/InvestorTools-0.1.0-portable.exe` — รันได้ทันทีไม่ต้องติดตั้ง

**ตำแหน่งข้อมูลเมื่อติดตั้งแล้ว**

| อะไร | ที่อยู่ |
| --- | --- |
| ฐานข้อมูล SQLite | `%APPDATA%\InvestorTools\data\investortools.db` |
| ไฟล์ตั้งค่า | `%APPDATA%\InvestorTools\.env` (สร้างจาก `.env.example` ครั้งแรก) |
| บันทึกเซิร์ฟเวอร์ | `%APPDATA%\InvestorTools\logs\server.log` |

เปิดโฟลเดอร์ข้อมูลหรือแก้ `.env` ได้จากเมนู **ไฟล์** ในหน้าต่างแอป (กด `Alt` เพื่อแสดงเมนู) แล้วเลือก **รีสตาร์ทแอป** ให้ค่าใหม่มีผล

**ย้ายพอร์ตเดิมไปใช้กับแอปเดสก์ท็อป**

1. ปิดแอปให้สนิท
2. คัดลอกโฟลเดอร์ `data\` ของโปรเจกต์ไปไว้ที่ `%APPDATA%\InvestorTools\data\` (ทับไฟล์เดิม)
3. เปิดแอปอีกครั้ง

หมายเหตุ:

- `.env` ของโปรเจกต์จะไม่ถูกฝังไปกับ installer — ความลับอยู่ในเครื่องคุณเท่านั้น
- ตัวติดตั้งยังไม่ได้ลงลายเซ็น (code signing) Windows SmartScreen อาจเตือน ให้กด **More info → Run anyway**
- แนะนำติดตั้งในตำแหน่งเริ่มต้น (per-user) เพื่อให้แอปเขียนแคชของ Next.js ได้ ถ้าเลือกติดตั้งใน `Program Files` ต้องรันด้วยสิทธิ์ administrator
- อยากได้ไอคอนของตัวเอง แทนที่ `build/icon.png` / `build/icon.ico` แล้ว build ใหม่ (หรือรัน `npm run electron:icon` เพื่อสร้างจากโลโก้เดิม)
- ถ้า build แล้วค้างตอนดาวน์โหลดเครื่องมือของ electron-builder ให้ใช้ mirror:
  ```powershell
  $env:ELECTRON_BUILDER_BINARIES_MIRROR = "https://npmmirror.com/mirrors/electron-builder-binaries/"
  npm run electron:build
  ```
- งานรายวันยังใช้ปุ่มในหน้า **ตั้งค่า** ของแอป หรือรัน `npm run job:daily` จากโปรเจกต์ผ่าน Task Scheduler ตามหัวข้อถัดไป

---

## Environment variables

ค่าด้านล่างนี้ตั้งได้จากหน้า **ตั้งค่า** ในแอป (เก็บใน SQLite) และใช้ค่าใน `.env` เป็น fallback
ค่าเดียวที่ต้องอยู่ใน `.env` คือ `DATABASE_PATH` เพราะแอปต้องรู้ตำแหน่งฐานข้อมูลก่อนจะอ่านค่าตั้งอื่นได้
ในหน้า **ตั้งค่า** ยังมี dashboard ตรวจสอบว่าบริการใดเชื่อมต่อได้จริง (Gemini, Groq, Ollama, Finnhub, Tiingo, SEC) โดยคีย์ไม่ถูกส่งออกจากเซิร์ฟเวอร์

คัดลอกจาก `.env.example` แล้วเติมเฉพาะที่ใช้จริง ค่าเหล่านี้อยู่ฝั่ง server ทั้งหมด
ไฟล์ `.env.example` เหลือเฉพาะ `DATABASE_PATH` — ค่าอื่นไม่ต้องคัดลอกมา ตั้งผ่านหน้า **ตั้งค่า** ได้เลย
ตารางด้านล่างเป็นรายการที่ยังใช้เป็น fallback ได้หากต้องการตั้งผ่าน `.env`

| ตัวแปร | จำเป็น | คำอธิบาย |
| --- | --- | --- |
| `DATABASE_PATH` | ไม่ | ตำแหน่งไฟล์ SQLite (ค่าเริ่มต้น `data/investortools.db`) — แอปเดสก์ท็อปกำหนดเป็น `%APPDATA%\InvestorTools\data` เอง |
| `AI_PROVIDER` | ไม่ | `gemini` (ค่าเริ่มต้น), `ollama`, หรือ `groq` |
| `AI_FALLBACK_PROVIDER` | ไม่ | ตัวสำรอง ค่าเริ่มต้น `ollama` |
| `GEMINI_API_KEY` | ถ้าใช้ Gemini | key จาก Google AI Studio |
| `GEMINI_MODEL` | ไม่ | ค่าเริ่มต้น `gemini-flash-lite-latest` (โควตาฟรีสูงกว่าและเร็ว) |
| `GEMINI_THINKING_BUDGET` | ไม่ | `0` = ปิด thinking ให้ตอบเร็วขึ้น (ค่าเริ่มต้น `0`) |
| `AI_NEWS_PER_SYMBOL` | ไม่ | จำนวนข่าวต่อหุ้นที่ส่งให้ AI วิเคราะห์ ค่าเริ่มต้น `2` (สูงสุด 5) |
| `AI_MAX_CALLS_PER_RUN` | ไม่ | เพดานการเรียก AI ต่อรอบ ค่าเริ่มต้น `20` กันชนโควตารายวัน |
| `OLLAMA_HOST` | ไม่ | ค่าเริ่มต้น `http://127.0.0.1:11434` |
| `OLLAMA_MODEL` | ไม่ | ค่าเริ่มต้น `qwen3:4b` |
| `GROQ_API_KEY` | ถ้าใช้ Groq | key จาก Groq Console |
| `GROQ_MODEL` | ไม่ | ค่าเริ่มต้น `llama-3.3-70b-versatile` |
| `FINNHUB_API_KEY` | ถ้าต้องการราคา/ข่าวจริง | Finnhub free tier (ตลาดสหรัฐ) |
| `SEC_USER_AGENT` | ถ้าใช้ SEC | ต้องเป็นชื่อและอีเมลที่ติดต่อได้ เช่น `Somchai somchai@example.com` |
| `CRON_SECRET` | แนะนำ | ถ้าตั้ง ต้องส่ง `Authorization: Bearer <secret>` กับ `/api/cron/daily` |
| `DEMO_DATA` | ไม่ | ใช้แสดงป้ายโหมดตัวอย่างเพิ่มเติม |

> `Ollama` ถือว่าพร้อมใช้งานเสมอถ้าเลือกไว้ เพราะรันในเครื่อง ไม่ต้องมี key — ถ้าไม่ได้เปิดเซิร์ฟเวอร์ ระบบจะ fallback ต่อตามลำดับ

---

## คำสั่งที่ใช้บ่อย

| คำสั่ง | ทำอะไร |
| --- | --- |
| `npm run dev` | dev server (Turbopack) |
| `npm run build` | production build |
| `npm run start` | รัน build ที่สร้างแล้ว |
| `npm run typecheck` | ตรวจ TypeScript |
| `npm test` | unit test ของ scoring/technical |
| `npm run lint` | ESLint |
| `npm run db:seed` | ใส่ข้อมูลตัวอย่าง (ไม่ทับพอร์ตที่มีอยู่) |
| `npm run db:demo` | reset + seed |
| `npm run db:reset` | ล้างทุกตาราง |
| `npm run job:daily` | รันงานรายวันจาก command line |
| `npm run electron:dev` | เปิดแอปเดสก์ท็อปโหมดพัฒนา (Electron + next dev) |
| `npm run electron:start` | build แล้วเปิดหน้าต่างเดสก์ท็อป |
| `npm run electron:build` | สร้าง installer + portable สำหรับ Windows |

---

## กฎการให้สัญญาณ

ปรับได้ที่ไฟล์เดียว: `src/config/scoring.ts`

**น้ำหนักคะแนน**

| ชั้น | น้ำหนัก | วัดอะไร |
| --- | --- | --- |
| Fundamentals | 30% | รายได้ กำไร margin หนี้ กระแสเงินสด |
| Valuation | 25% | P/E, PEG, EV/Sales เทียบอดีตและคู่แข่ง |
| News & plans | 25% | guidance ดีลใหม่ ฟ้องร้อง การซื้อขายของผู้บริหาร |
| Technical | 20% | MA50/200, RSI, ATR, แนวรับ–แนวต้าน |

**เกณฑ์ตัดสินจากคะแนนรวม**

| คะแนน | สัญญาณ |
| --- | --- |
| ≥ 70 | ซื้อ |
| ≥ 50 | ถือ |
| ≥ 35 | ลดสัดส่วน |
| < 35 | ขาย |

กฎ override ที่สำคัญ:

- พื้นฐาน < 30 → **ขาย** ทันที (confidence 88) แม้ข่าวระยะสั้นจะดี
- พื้นฐาน < 40 และคะแนนรวมยัง ≥ 50 → **ลดสัดส่วน** (confidence 72)
- Confidence = `50 + |score − 50|` จำกัดในช่วง 55–95

**โซนราคาอ้างอิง ATR (ไม่ใช่การพยากรณ์)**

- โซนซื้อ: `price − 0.75×ATR` ถึง `price − 0.15×ATR`
- เป้าหมาย: `price + 4×ATR` (ถ้า valuation ตึงมาก ใช้ `+2×ATR`)
- จุดยอมแพ้: `price − 2×ATR`

**เพดานความเสี่ยงพอร์ต**

- หุ้นตัวเดียว ≤ 15% ของมูลค่าพอร์ต
- กลุ่มธุรกิจเดียว ≤ 40%
- เป็นกรอบเตือน ระบบไม่บังคับขาย

ตัวเลขทั้งหมดคำนวณด้วยโค้ด AI ทำหน้าที่เพียงอ่านข้อความ (ข่าว/เอกสาร) และให้คะแนนพร้อมเหตุผลเท่านั้น

---

## งานรายวันและ Task Scheduler

endpoint: `POST /api/cron/daily` (รองรับ `GET` เพื่อความสะดวกของ scheduler)

```powershell
curl.exe -X POST http://localhost:3000/api/cron/daily -H "authorization: Bearer YOUR_SECRET"
```

หรือรันตรงจากโปรเจกต์:

```powershell
npm run job:daily
```

**วิธีที่ง่ายที่สุด (ใช้คนเดียวในเครื่อง ไม่ต้องเปิดแอปและไม่ต้องใช้ `CRON_SECRET`):**
ให้ Task Scheduler รัน `scripts/run-daily.ps1` ซึ่งเรียก `npm run job:daily` ตรง ๆ แล้วเขียนผลลง `data/job-daily.log`

```powershell
$root = "D:\DEV\investortools"
$action = New-ScheduledTaskAction -Execute powershell.exe -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$root\scripts\run-daily.ps1`"" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Tuesday,Wednesday,Thursday,Friday,Saturday -At 7:00AM
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName investortools-daily -Action $action -Trigger $trigger -Settings $settings
```

อังคารถึงเสาร์ 07:00 เวลาไทย ตรงกับช่วงหลังตลาดสหรัฐปิด (จันทร์ถึงศุกร์ตามเวลาสหรัฐ) ถ้าเครื่องปิดตอนนั้น จะรันให้เมื่อเปิดเครื่อง ทดสอบทันทีด้วย `Start-ScheduledTask investortools-daily` ลบด้วย `Unregister-ScheduledTask investortools-daily`

ตั้งผ่านหน้าจอ (วิธีเรียก endpoint ต้องเปิดแอปค้างไว้):

1. Create Task → Triggers → Daily 07:00
2. Actions → Start a program
   - Program: `powershell.exe`
   - Arguments: `-NoProfile -Command "Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/cron/daily -Headers @{ Authorization = 'Bearer YOUR_SECRET' }"`
   - Start in: `D:\DEV\investortools`
3. ต้องมี `npm run dev` หรือ `npm run start` ทำงานอยู่ก่อน

บน macOS/Linux ใช้ cron:

```cron
0 7 * * 1-5 curl -s -X POST http://localhost:3000/api/cron/daily -H "authorization: Bearer YOUR_SECRET"
```

ผลลัพธ์ของงานจะถูกบันทึกในตาราง `job_runs` และแสดงสถานะแต่ละขั้น (ok / skipped / failed)

---

## เส้นทางและ API

| เส้นทาง | หน้า |
| --- | --- |
| `/` | ภาพรวมพอร์ตและสัญญาณที่ต้องตัดสินใจ |
| `/portfolio` | จัดการหุ้นและน้ำหนักกลุ่มธุรกิจ |
| `/tickers/[symbol]` | วิเคราะห์รายหุ้น 4 ชั้น |
| `/morning` | สรุปเช้า |
| `/risk` | ความเสี่ยงพอร์ตและเพดาน |
| `/journal` | สมุดสัญญาณและผลตอบแทน |
| `/watchlist` | ฟีเจอร์ที่วางแผนไว้ |
| `/settings` | สถานะการเชื่อมต่อ API, น้ำหนักคะแนน, คำสั่งงาน |

| API | ความสามารถ |
| --- | --- |
| `GET /api/health` | สถานะฐานข้อมูลและ config (ไม่ส่ง secret) |
| `GET/POST /api/holdings` | อ่าน/เพิ่มหุ้น (POST ตรวจด้วย zod) |
| `GET/DELETE /api/holdings/[id]` | อ่าน/ลบหุ้น |
| `GET /api/tickers/[symbol]` | ข้อมูลรวมของหุ้น |
| `GET/POST /api/cron/daily` | งานรายวัน (ใส่ secret ได้) |

---

## โครงสร้างโปรเจกต์

```text
src/
  app/
    (app)/              # หน้าจอหลักที่ใช้ layout เดียวกัน
      page.tsx          # ภาพรวม
      portfolio/        # พอร์ต + server actions
      tickers/[symbol]/ # เจาะหุ้น
      morning/ risk/ journal/ watchlist/ settings/
    api/                # route handlers
    layout.tsx          # ฟอนต์ ธีม dark metadata
    globals.css         # design tokens + named text styles
  components/
    common/ dashboard/ layout/ portfolio/ ui/
  config/
    scoring.ts          # น้ำหนัก เกณฑ์ และเพดานความเสี่ยง
    nav.ts              # เมนู
  lib/
    ai/                 # Gemini / Ollama / Groq + fallback + JSON validation
    analysis/           # fundamentals, valuation, news, technicals, signal
    db/                 # client, schema, repositories
    domain/types.ts     # ชนิดข้อมูลกลาง
    jobs/daily.ts       # pipeline งานรายวัน
    portfolio/service.ts
    providers/          # Finnhub, SEC EDGAR
    scoring/            # สูตรคะแนน + unit test
scripts/                # seed, reset, daily (tsx)
electron/               # Electron main process + splash + icon
electron-builder.yml    # การแพ็กเกจ installer/portable สำหรับ Windows
docs/ARCHITECTURE.md
data/                   # SQLite (gitignored)
```

---

## ข้อมูลและ backup

- ฐานข้อมูลคือไฟล์ `data/investortools.db` (โหมด WAL จะมี `-wal`/`-shm` ระหว่างใช้งาน)
- backup: ปิดแอปก่อน แล้วคัดลอกทั้งโฟลเดอร์ `data/`
- ไฟล์ฐานข้อมูลถูก ignore ใน git เพราะมีพอร์ตจริงของคุณ

---

## แก้ปัญหาที่พบบ่อย

| อาการ | ตรวจ |
| --- | --- |
| หน้าเว็บขึ้น 500 เรื่องฐานข้อมูล | โฟลเดอร์ `data/` เขียนได้ และไม่ได้เปิดไฟล์ด้วยโปรแกรมอื่น |
| `better-sqlite3` โหลดไม่ได้หลังเปลี่ยน Node | `npm rebuild better-sqlite3` |
| ราคา/ข่าวไม่ขึ้น | ตั้ง `FINNHUB_API_KEY` ใน `.env` แล้วรัน `npm run job:daily` (คำสั่งนี้โหลด `.env` ให้อัตโนมัติ) |
| AI ไม่ทำงาน | ตั้ง key ของ provider หรือเปิด Ollama; งานจะยังเก็บข่าวดิบไว้ |
| AI ขึ้น 429 / โควตาเต็ม | free tier ของ `gemini-3.x-flash` จำกัดเพียง ~20 ครั้ง/วัน เปลี่ยนเป็น `gemini-flash-lite-latest` หรือลด `AI_NEWS_PER_SYMBOL` |
| สัญญาณไม่เปลี่ยนตามข่าว | ปัจจุบันยังไม่มีตัวสร้างสัญญาณอัตโนมัติจากข้อมูลจริง (อยู่ในแผนถัดไป) |
| ต้องการเริ่มพอร์ตจริง | `npm run db:reset` แล้วเพิ่มหุ้นเอง |

---

## ข้อจำกัด

- Finnhub free tier จำกัดอัตราการเรียก งานรายวันจึงหน่วงประมาณ 1.1 วินาทีต่อ symbol
- SEC ต้องมี User-Agent จริงและไม่เกิน 10 request/วินาที
- ไม่มีระบบ login — ใช้ในเครื่องตัวเองเท่านั้น ถ้าเปิดสู่ LAN ควรมี reverse proxy และรหัสผ่าน
- ตัวเลขและสัญญาณเป็นเครื่องมือช่วยตัดสินใจ ไม่รับประกันผลตอบแทน
