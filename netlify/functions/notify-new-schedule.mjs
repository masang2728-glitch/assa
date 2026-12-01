// 관리자가 새 일정을 등록한 직후 앱이 부른다 → 10분을 기다리지 않고 바로 "새 일정" 알림을 보낸다.
// 받는 값은 없다. 서버가 직접 최근 등록된 일정을 확인하고, 이미 보낸 일정은 다시 보내지 않는다.
import { runReminders } from "../lib/run-reminders.mjs";

export default async (req) => {
  if (req.method !== "POST") return Response.json({ error: "method" }, { status: 405 });
  try {
    return Response.json(await runReminders({ kinds: ["new"] }));
  } catch (err) {
    console.error(err);
    return Response.json({ error: "failed" }, { status: 500 });
  }
};
