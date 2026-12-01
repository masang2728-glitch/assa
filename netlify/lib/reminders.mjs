// 일정 알림 판단·문구 만들기 (Netlify 함수에서 사용). 데이터는 읽기만 한다.
//
// 알림 세 가지:
//   new   : 새 일정이 등록됐을 때
//   eve   : 일정 전날 밤 10시(한국 시간)
//   day   : 일정 당일 오전 9시

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const HOUR = 3600 * 1000;
const KST = 9 * HOUR;

export const EVE_HOUR = 22; // 전날 밤 10시
export const DAY_HOUR = 9; // 당일 오전 9시
// 이 시간 안에 등록된 일정만 "새 일정"으로 본다. 새 일정 알림은 등록 즉시 보내지만, 그게 실패하면
// 다음 정기 확인(오전 9시·밤 10시, 최대 13시간 뒤)에서 보내도록 넉넉히 잡는다.
export const NEW_LOOKBACK = 14 * HOUR;
const LATE_LIMIT = 1 * HOUR; // 서버가 늦게 돌아도 이 시간 넘게 지난 알림은 보내지 않는다

// 한국 시간 기준 날짜 문자열 (YYYY-MM-DD). offsetDays=1 이면 내일.
export function kstDateString(offsetDays = 0, now = Date.now()) {
  return new Date(now + KST + offsetDays * 86400 * 1000).toISOString().slice(0, 10);
}

export function koreanDate(date) {
  const d = new Date(date + "T00:00:00Z");
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${WEEKDAYS[d.getUTCDay()]})`;
}

// 일정 시작 시각 (epoch ms). start_time은 "HH:MM" (한국 시간).
export function startAt(s) {
  return Date.parse(`${s.date}T${String(s.start_time).slice(0, 5)}:00+09:00`);
}

// "정기연습" → "정기연습이", "합창제" → "합창제가"
function withSubjectParticle(word) {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    return word + ((code - 0xac00) % 28 === 0 ? "가" : "이");
  }
  return word + "(이)가";
}

// 지금 보내야 할 알림 목록: [{ kind, schedule, key }]
// key는 "보냄" 기록용 - 일정 날짜·시간이 수정되면 key도 바뀌어 새 시간 기준으로 다시 알린다.
export function dueReminders(schedules, now = Date.now()) {
  const due = [];
  // 한국 시간 date(YYYY-MM-DD)의 hour시 정각 (epoch ms)
  const atHour = (date, hour) => Date.parse(`${date}T${String(hour).padStart(2, "0")}:00:00+09:00`);
  // 알림 시각이 지났고, 너무 늦지 않았고, 그 시각 전에 이미 등록돼 있던 일정이면 보낸다
  // (알림 시각 뒤에 등록된 일정은 "새 일정" 알림으로 대신함)
  const isDue = (at, created) => now >= at && now - at < LATE_LIMIT && !(created > at);

  for (const s of schedules) {
    const start = startAt(s);
    if (!Number.isFinite(start) || start <= now) continue; // 이미 시작한 일정은 건너뜀
    const created = Date.parse(s.created_at);
    const when = `${s.date}_${String(s.start_time).slice(0, 5).replace(":", "")}`;

    // 새 일정
    if (Number.isFinite(created) && now - created >= 0 && now - created < NEW_LOOKBACK) {
      due.push({ kind: "new", schedule: s, key: `new_${s.id}` });
    }

    // 전날 밤 10시
    if (isDue(atHour(kstDateString(-1, start), EVE_HOUR), created)) {
      due.push({ kind: "eve", schedule: s, key: `eve_${s.id}_${when}` });
    }

    // 당일 오전 9시 (9시 전에 시작하는 일정은 위에서 이미 건너뜀)
    if (isDue(atHour(s.date, DAY_HOUR), created)) {
      due.push({ kind: "day", schedule: s, key: `day_${s.id}_${when}` });
    }
  }
  return due;
}

function titleFor(kind, s) {
  if (kind === "new") return `📢 새 일정: ${s.title}`;
  if (kind === "eve") return `📅 내일 ${withSubjectParticle(s.title)} 있어요`;
  return `⏰ 오늘 ${s.start_time.slice(0, 5)} ${withSubjectParticle(s.title)} 있어요`;
}

// due: dueReminders 결과 중 실제로 보낼 것
// subscriptions: [{ key, name, subscription }]
// 반환: [{ key, subscription, payload }]
export function buildMessages({ due, members, attendance, subscriptions }) {
  const partByName = new Map(members.map((m) => [m.name, m.part]));
  const statusOf = new Map(attendance.map((a) => [`${a.schedule_id}|${a.member_name}`, a.status]));
  const sorted = [...due].sort((a, b) => startAt(a.schedule) - startAt(b.schedule));
  const messages = [];

  for (const sub of subscriptions) {
    const part = partByName.get(sub.name);
    if (!part) continue; // 삭제된(비활성) 단원에게는 보내지 않는다
    const needsVote = part !== "반주자";
    for (const { kind, schedule: s } of sorted) {
      const status = statusOf.get(`${s.id}|${sub.name}`);
      const line = !needsVote
        ? "눌러서 일정을 확인해 주세요."
        : status
          ? `내 응답: ${status} ✓ (바꾸려면 눌러주세요)`
          : "아직 참석 응답 전이에요. 눌러서 응답해 주세요!";
      messages.push({
        key: sub.key,
        subscription: sub.subscription,
        payload: {
          title: titleFor(kind, s),
          body: `${koreanDate(s.date)} ${s.start_time.slice(0, 5)} · ${s.place}\n${line}`,
          url: `/#/schedule/${s.id}`,
          tag: `assa-${s.id}`,
        },
      });
    }
  }
  return messages;
}
