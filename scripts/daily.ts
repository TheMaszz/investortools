import { closeDb } from "../src/lib/db/client";
import { runDailyJob } from "../src/lib/jobs/daily";

async function main() {
  const report = await runDailyJob();
  console.log(JSON.stringify(report, null, 2));
  closeDb();

  if (report.status === "partial") process.exitCode = 1;
}

void main();
