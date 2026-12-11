/**
 * ผลตรวจสอบการเชื่อมต่อบริการภายนอก แสดงในหน้า /settings
 * เก็บเฉพาะสถานะ ไม่มีค่า key หลุดไปฝั่งเบราว์เซอร์
 */
export type ConnectionStatus = "ok" | "missing" | "error";

export type ConnectionGroup = "ai" | "data" | "system";

export interface ConnectionCheck {
  id: string;
  label: string;
  group: ConnectionGroup;
  status: ConnectionStatus;
  detail: string;
  latencyMs: number | null;
}

export interface ConnectionReport {
  checkedAt: string;
  results: ConnectionCheck[];
}
