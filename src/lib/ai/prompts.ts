import type { NewsDigestInput, NewsInput, ThesisInput } from "./types";

export const SYSTEM_PROMPT = `คุณเป็นนักวิเคราะห์หุ้นส่วนบุคคลที่ช่วยเจ้าของพอร์ตตัดสินใจ
กฎที่ต้องทำตาม:
1. ตอบเป็น JSON object เท่านั้น ห้ามมีข้อความนอก JSON
2. แยกข้อเท็จจริงออกจากความเห็น และอ้างอิงเฉพาะข้อมูลที่ให้มา ห้ามแต่งตัวเลข
3. sentiment อยู่ในช่วง -1 ถึง 1 (ลบ = ร้าย, บวก = ดี)
4. importance 1 ถึง 5 (5 = กระทบ thesis มาก)
5. เขียนเป็นภาษาไทย กระชับ ไม่เกิน 2 ประโยคต่อช่อง
6. ไม่รับประกันราคา และไม่ใช้คำว่าแน่นอน 100%`;

/** เปลี่ยนเมื่อแก้ prompt ข่าว เพื่อให้แคชผลวิเคราะห์เดิมหมดอายุ */
export const NEWS_PROMPT_VERSION = 2;

export function newsPrompt(input: NewsInput) {
  return `วิเคราะห์ข่าวต่อไปนี้ของหุ้น ${input.symbol}
รหัสที่มา (sourceId): ${input.sourceId}
แหล่งข่าว: ${input.source}
เวลา: ${input.publishedAt}
หัวข่าว: ${input.headline}
เนื้อหาย่อ: ${input.summary ?? "ไม่มีเนื้อหาย่อ"}

ตอบ JSON ตามรูปแบบ:
{
  "sentiment": number (-1 ถึง 1),
  "importance": number (1 ถึง 5),
  "relevance": number (0 ถึง 1 ว่ากระทบหุ้นนี้โดยตรงแค่ไหน),
  "summary": "สรุปผลกระทบต่อ thesis สั้น ๆ",
  "tags": ["guidance", "earnings", ...],
  "reasons": [
    { "kind": "entry" | "risk", "text": "เหตุผลที่เป็นข้อเท็จจริงจากข่าวนี้เท่านั้น", "sourceId": "${input.sourceId}" }
  ]
}
กติกาของ reasons: ไม่เกิน 2 ข้อ แต่ละข้อต้องมาจากเนื้อหาของข่าวนี้จริง และ sourceId ต้องเป็น "${input.sourceId}" เท่านั้น
ถ้าข่าวไม่มีข้อเท็จจริงที่เป็นเหตุผลชัดเจน ให้ reasons เป็น []`;
}
export function newsDigestPrompt(input: NewsDigestInput) {
  const holdings = input.holdings
    .map((holding) => `- ${holding.symbol}`)
    .join("\n");

  const news = input.news
    .map(
      (item) =>
        `[id=${item.id}] (${item.symbol}) ${item.source} · ${item.publishedAt}\nหัวข่าว: ${item.headline}\nเนื้อหาย่อ: ${item.summary?.trim() || "ไม่มี"}`,
    )
    .join("\n\n");

  return `คัดข่าวที่เจ้าของพอร์ตควรอ่านเช้านี้ แล้วอธิบายเป็นภาษาไทยว่าข่าวนั้นกระทบหุ้นที่ถืออยู่อย่างไร

หุ้นที่ถืออยู่:
${holdings}

ข่าวล่าสุด:
${news}

หลักการคัด:
- เลือกไม่เกิน 5 ข่าวที่มีผลต่อหุ้นที่ถือจริง เรียงจากสำคัญมากไปน้อย ข้ามข่าวที่ไม่เกี่ยวข้อง ข่าวปั่นกระแส หรือข่าวซ้ำกัน
- ถ้าไม่มีข่าวที่ควรอ่านเลย ให้ items เป็น [] และอธิบายใน overview
- ข่าวภาพรวมตลาดหรือเศรษฐกิจให้โยงกับหุ้นที่ถือที่รับผลจริง (เช่น กองทุนดัชนีหรือหุ้นกลุ่มที่เกี่ยวข้อง)
- ผลกระทบต้องระบุหุ้นที่ถือเป็นรายตัว (symbol ต้องอยู่ในรายการด้านบน) และบอกว่า "ผลยังไง" เช่น ผ่านรายได้ ต้นทุน คู่แข่ง หรือความเชื่อมั่นตลาด
- ถ้าผลเป็นทางอ้อมหรือไม่แน่ใจ ให้บอกตรง ๆ ในช่อง how ห้ามเดาตัวเลขหรือราคาเป้าหมายที่ไม่มีในข่าว
- ไม่ใช่คำแนะนำซื้อขาย

ตอบ JSON ตามรูปแบบ:
{
  "overview": "ภาพรวมข่าววันนี้ 1-2 ประโยค",
  "items": [
    {
      "newsId": number (ต้องตรงกับ id ของข่าว),
      "headlineTh": "หัวข่าวแปลเป็นไทยให้อ่านง่าย",
      "whatHappened": "เกิดอะไรขึ้น 1-2 ประโยค",
      "priority": number (1 ถึง 5),
      "impacts": [
        {
          "symbol": "หุ้นที่ถือ",
          "direction": "positive" | "negative" | "mixed" | "neutral",
          "how": "กระทบหุ้นตัวนี้อย่างไร และเพราะอะไร"
        }
      ]
    }
  ]
}`;
}

export function thesisPrompt(input: ThesisInput) {
  return `ทบทวน thesis ของหุ้น ${input.symbol}
ราคาล่าสุด: ${input.price ?? "ไม่ทราบ"}
คะแนนพื้นฐาน: ${input.scores.fundamentals}/100
คะแนนมูลค่า: ${input.scores.valuation}/100
คะแนนข่าว: ${input.scores.news}/100
คะแนนเทคนิค: ${input.scores.technical}/100
สรุปงบ: ${input.fundamentalsSummary}
สรุปข่าว: ${input.newsSummary}
ความเสี่ยงที่พบ: ${input.riskFlags.length ? input.riskFlags.join("; ") : "ไม่มี"}

ตอบ JSON ตามรูปแบบ:
{
  "thesisIntact": boolean,
  "confidence": number (0 ถึง 100),
  "summary": "สรุปว่าควรทำอะไรและเพราะอะไร",
  "entryReasons": ["เหตุผลที่ยังน่าถือหรือซื้อเพิ่ม"],
  "riskReasons": ["เหตุผลที่ควรระวังหรือลด"],
  "suggestedAction": "buy" | "hold" | "trim" | "sell" | null
}`;
}
