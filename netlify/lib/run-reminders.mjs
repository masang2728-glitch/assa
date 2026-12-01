// 알림 보내기 본체. 매일 오전 9시·밤 10시에 도는 send-reminders와, 관리자가 일정을 등록한 직후
// 앱이 부르는 notify-new-schedule이 함께 쓴다. Supabase 데이터는 읽기만 한다.
import { getStore } from "@netlify/blobs";
import { subscriptionStore, sendPush, vapidReady } from "./push.mjs";
import { dueReminders, buildMessages, kstDateString, NEW_LOOKBACK } from "./reminders.mjs";

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY;

async function rest(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  });
  if (!res.ok) throw new Error(`supabase ${res.status} ${path}`);
  return res.json();
}

// 이미 보낸 알림 기록 (같은 알림을 두 번 보내지 않기 위해)
function sentStore() {
  return getStore({ name: "push-sent", consistency: "strong" });
}

// kinds: 확인할 알림 종류 (예: ["new"]만 확인)
export async function runReminders({ kinds = ["new", "eve", "day"], now = Date.now() } = {}) {
  if (!vapidReady() || !SUPABASE_URL || !SUPABASE_KEY) {
    console.error("missing env");
    return { error: "missing env" };
  }

  // 오늘·내일·모레 일정 + 최근에 등록된 일정만 읽는다
  const since = new Date(now - NEW_LOOKBACK).toISOString();
  const filter = `(and(date.gte.${kstDateString(0, now)},date.lte.${kstDateString(2, now)}),created_at.gte."${since}")`;
  const schedules = await rest(
    `schedules?select=id,date,title,start_time,place,created_at&or=${encodeURIComponent(filter)}`
  );
  const candidates = dueReminders(schedules, now).filter((d) => kinds.includes(d.kind));
  if (candidates.length === 0) return { sent: 0 };

  // 보냄 기록을 먼저 남기고(먼저 남긴 쪽만 보냄) 보낸다 → 동시에 두 번 돌아도 한 번만 감
  const sent = sentStore();
  const due = [];
  for (const d of candidates) {
    const { modified } = await sent.setJSON(d.key, { at: now }, { onlyIfNew: true });
    if (modified) due.push(d);
  }
  if (due.length === 0) return { sent: 0 };

  const ids = [...new Set(due.map((d) => d.schedule.id))].join(",");
  const [attendance, members] = await Promise.all([
    rest(`attendance?select=schedule_id,member_name,status&schedule_id=in.(${ids})`),
    rest(`members?select=name,part&active=eq.true`),
  ]);

  const store = subscriptionStore();
  const { blobs } = await store.list();
  const subscriptions = (
    await Promise.all(
      blobs.map(async (b) => {
        const v = await store.get(b.key, { type: "json" });
        return v ? { key: b.key, name: v.name, subscription: v.subscription } : null;
      })
    )
  ).filter(Boolean);

  const messages = buildMessages({ due, members, attendance, subscriptions });
  const counts = { sent: 0, gone: 0, failed: 0 };
  const goneKeys = new Set();
  await Promise.all(
    messages.map(async (m) => {
      const result = await sendPush(m.subscription, m.payload);
      counts[result]++;
      if (result === "gone") goneKeys.add(m.key);
    })
  );
  await Promise.all([...goneKeys].map((k) => store.delete(k)));
  console.log(
    "reminders",
    due.map((d) => d.key),
    `${subscriptions.length} subscribers`,
    counts
  );
  return counts;
}
