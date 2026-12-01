// 매일 오전 9시·밤 10시(한국 시간)에 자동 실행:
//   오전 9시 → 오늘 일정 알림, 밤 10시 → 내일 일정 알림.
//   등록 직후 못 보낸 "새 일정" 알림이 있으면 이때 함께 보낸다.
import { runReminders } from "../lib/run-reminders.mjs";

export default async () => {
  await runReminders();
};

// 00:00 UTC = 한국 09:00, 13:00 UTC = 한국 22:00
export const config = { schedule: "0 0,13 * * *" };
