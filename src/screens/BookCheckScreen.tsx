import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { useSession } from "../session/SessionContext";
import { subscribeToSchedules } from "../api/schedules";
import { subscribeToMembers } from "../api/members";
import { subscribeToAttendance } from "../api/attendance";
import { addChecks, setCheck, subscribeToChecks, type AttendanceCheck } from "../api/book";
import type { AttendanceRecord, Member, Schedule } from "../types";
import { formatDateWithWeekday } from "../dateUtils";
import { groupMembers } from "../partGroups";
import { PageHeader } from "../components/Layout";

const VOTE_CLASS: Record<string, string> = {
  참석: "v-yes",
  늦참: "v-late",
  불참: "v-no",
  온라인: "v-online",
  미정: "v-maybe",
};

// 출석부 > 날짜(행사) 칸을 누르면 오는 화면. 관리자가 실제로 온 사람을 O로 체크한다.
// 누르는 즉시 저장되고, 단원의 참석 투표는 참고용으로만 보여준다 (투표 기록은 바꾸지 않음).
export default function BookCheckScreen() {
  const { scheduleId = "" } = useParams();
  const { name: me, isAdmin } = useSession();
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [votes, setVotes] = useState<AttendanceRecord[]>([]);
  const [checks, setChecks] = useState<AttendanceCheck[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => subscribeToSchedules(setSchedules), []);
  useEffect(() => subscribeToMembers(setMembers), []);
  useEffect(() => subscribeToAttendance(scheduleId, setVotes), [scheduleId]);
  useEffect(() => subscribeToChecks(setChecks, () => toast.error("출석부를 불러오지 못했습니다.")), []);

  const schedule = schedules.find((s) => s.id === scheduleId);
  const voteOf = useMemo(() => new Map(votes.map((v) => [v.memberName, v.status as string])), [votes]);
  const checked = useMemo(
    () => new Set(checks.filter((c) => c.scheduleId === scheduleId).map((c) => c.memberName)),
    [checks, scheduleId]
  );
  const groups = useMemo(() => groupMembers(members), [members]);

  const votedYes = (n: string) => voteOf.get(n) === "참석" || voteOf.get(n) === "늦참";
  const voteYesCount = members.filter((m) => votedYes(m.name)).length;
  const presentCount = members.filter((m) => checked.has(m.name)).length;
  const diffCount = members.filter((m) => checked.has(m.name) !== votedYes(m.name)).length;

  const toggle = async (n: string) => {
    if (!isAdmin || !me) return;
    setBusy(n);
    try {
      await setCheck(scheduleId, n, !checked.has(n), me);
    } catch {
      toast.error("저장하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setBusy(null);
    }
  };

  const fillFromVotes = async () => {
    if (!me) return;
    setBusy("*");
    try {
      await addChecks(
        scheduleId,
        members.filter((m) => votedYes(m.name) && !checked.has(m.name)).map((m) => m.name),
        me
      );
      toast.success("투표 참석·늦참한 사람을 출석으로 채웠어요.");
    } catch {
      toast.error("저장하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setBusy(null);
    }
  };

  const title = schedule ? `${formatDateWithWeekday(schedule.date)} ${schedule.title}` : "출석 체크";

  return (
    <div className="screen">
      <PageHeader
        title={title}
        sub={isAdmin ? "관리자 · 누르면 바로 저장됩니다" : "관리자만 체크할 수 있어요"}
        backTo={schedule?.kind === "공식" ? "/book?tab=official" : "/book"}
      />
      <div className="content">
        <div className="card check-summary">
          <div className="check-stats">
            <div>
              <small>투표 참석</small>
              <b className="c-vote">{voteYesCount}</b>
              <small>명</small>
            </div>
            <div>
              <small>실제 출석</small>
              <b className="c-present">{presentCount}</b>
              <small>명</small>
            </div>
            <div>
              <small>투표와 다름</small>
              <b className="c-diff">{diffCount}</b>
              <small>명</small>
            </div>
          </div>
          {isAdmin && (
            <button type="button" className="gold-button" onClick={fillFromVotes} disabled={busy !== null}>
              투표 참석·늦참한 사람으로 먼저 채우기
            </button>
          )}
        </div>

        {groups.map((g) => (
          <section key={g.label} className="check-group">
            <div className="check-group-head">
              <b>{g.label}</b>
              <small>
                출석 {g.members.filter((m) => checked.has(m.name)).length} / {g.members.length}
              </small>
            </div>
            <div className="card check-list">
              {g.members.map((m) => {
                const on = checked.has(m.name);
                const vote = voteOf.get(m.name);
                return (
                  <div key={m.id} className="check-row">
                    <div className="check-name">
                      <b>{m.name}</b>
                      <small className={vote ? VOTE_CLASS[vote] : "v-none"}>투표: {vote ?? "미응답"}</small>
                    </div>
                    <button
                      type="button"
                      className={"check-toggle" + (on ? " on" : "")}
                      aria-pressed={on}
                      aria-label={`${m.name} ${on ? "출석" : "미출석"}`}
                      disabled={!isAdmin || busy !== null}
                      onClick={() => toggle(m.name)}
                    >
                      {on ? "O 출석" : "—"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
