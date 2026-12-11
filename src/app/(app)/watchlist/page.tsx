import { Binoculars } from "@phosphor-icons/react/dist/ssr";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/common/empty-state";
import { Panel } from "@/components/common/panel";
import { LinkButton } from "@/components/common/link-button";

export const metadata = { title: "รายการจับตา" };

const ROADMAP = [
  {
    title: "เพิ่มหุ้นพร้อมโซนราคาที่สนใจ",
    body: "เก็บเหตุผลที่อยากซื้อและราคาที่รอ แยกจากพอร์ตจริง",
  },
  {
    title: "สแกนข่าวและงบอัตโนมัติ",
    body: "แจ้งเมื่อหุ้นในรายการเข้าเงื่อนไขที่ตั้งไว้",
  },
  {
    title: "ส่งสัญญาณผ่าน Telegram",
    body: "เลือกหัวข้อที่อยากรับ เช่น งบ ข่าวสำคัญสูง หรือราคาเข้าโซนซื้อ",
  },
];

export default function WatchlistPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="รายการจับตา"
        description="พื้นที่สำหรับหุ้นที่ยังไม่อยากถือ แต่อยากให้ระบบช่วยจับตา ไม่กระทบพอร์ตจริง"
        actions={<LinkButton href="/portfolio">ไปที่พอร์ต</LinkButton>}
      />

      <EmptyState
        icon={<Binoculars size={22} />}
        title="ยังไม่เปิดใช้งานในเวอร์ชันนี้"
        description="เวอร์ชันนี้โฟกัสหุ้นในพอร์ตก่อน เพื่อให้ทุกสัญญาณมีงบและข่าวครบจริง รายการจับตาจะมาหลังสรุปเช้าและสมุดสัญญาณเสถียรแล้ว"
      />

      <Panel title="สิ่งที่จะมาในเวอร์ชันถัดไป">
        <ol className="grid gap-6 md:grid-cols-3">
          {ROADMAP.map((item, index) => (
            <li key={item.title}>
              <span className="num caption-3 text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </span>
              <p className="title-4 mt-2">{item.title}</p>
              <p className="caption-2 pretty mt-1 text-muted-foreground">{item.body}</p>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}
