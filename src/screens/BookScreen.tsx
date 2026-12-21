import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useSession } from "../session/SessionContext";
import { subscribeToSchedules } from "../api/schedules";
import { subscribeToMembers } from "../api/members";
import { subscribeToChecks, type AttendanceCheck } from "../api/book";
import type { Member, Schedule, ScheduleKind } from "../types";
import { todayString } from "../dateUtils";
import { groupMembers } from "../partGroups";
import { BottomNav } from "../components/Layout";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function sortByDateTime(a: Schedule, b: Schedule) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  return a.startTime < b.startTime ? -1 : a.startTime > b.startTime ? 1 : 0;
}

function shiftMonth(ym: string, delta: number) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// 출석부: 관리자가 확인한 실제 출석을 종이 출석부처럼 표로 보여준다.
// 연습은 월별, 공식 일정은 연간 표. 관리자는 날짜(행사) 칸을 눌러 출석을 체크한다.
export default function BookScreen() {
  const { isAdmin } = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const kind: ScheduleKind = params.get("tab") === "official" ? "공식" : "연습";
  const [month, setMonth] = useState(todayString().slice(0, 7));
  const [year, setYear] = useState(Number(todayString().slice(0, 4)));

  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [checks, setChecks] = useState<AttendanceCheck[]>([]);
  const [notReady, setNotReady] = useState(false);

  useEffect(() => subscribeToSchedules(setSchedules), []);
  useEffect(() => subscribeToMembers(setMembers), []);
  useEffect(
    () =>
      subscribeToChecks(
        (list) => {
          setChecks(list);
          setNotReady(false);
        },
        () => setNotReady(true)
      ),
    []
  );

  const columns = useMemo(
    () =>
      schedules
        .filter((s) => s.kind === kind && (kind === "연습" ? s.date.startsWith(month) : s.date.startsWith(String(year))))
        .sort(sortByDateTime),
    [schedules, kind, month, year]
  );

  const checked = useMemo(() => new Set(checks.map((c) => `${c.scheduleId}|${c.memberName}`)), [checks]);
  // 한 명이라도 체크된 일정 = 출석 체크를 한 일정. 아니면 아직 체크 전(점선)으로 보여준다.
  const doneIds = useMemo(() => new Set(checks.map((c) => c.scheduleId)), [checks]);
  const groups = useMemo(() => groupMembers(members), [members]);

  const totals = columns.map((s) => members.filter((m) => checked.has(`${s.id}|${m.name}`)).length);

  const headLabel = (s: Schedule) => {
    const d = new Date(s.date + "T00:00:00");
    if (kind === "연습") return { top: String(d.getDate()).padStart(2, "0"), bottom: WEEKDAYS[d.getDay()] };
    return { top: s.title.length > 4 ? s.title.slice(0, 4) : s.title, bottom: `${d.getMonth() + 1}/${d.getDate()}` };
  };

  const [y, m] = month.split("-").map(Number);
  const periodLabel = kind === "연습" ? `${y}년 ${m}월` : `${year}년`;
  const go = (delta: number) => (kind === "연습" ? setMonth((p) => shiftMonth(p, delta)) : setYear((p) => p + delta));

  return (
    <div className="screen has-nav">
      <div className="page-header">
        <div className="page-header-row">
          <div className="page-header-text" style={{ paddingLeft: 4 }}>
            <h1 className="page-title">출석부</h1>
            <div className="page-sub">
              관리자가 확인한 실제 출석{isAdmin ? " · 날짜를 누르면 체크" : ""}
            </div>
          </div>
        </div>
        <div className="tabs">
          <button type="button" className={"tab" + (kind === "연습" ? " on" : "")} onClick={() => setParams({})}>
            연습 (월별)
          </button>
          <button
            type="button"
            className={"tab" + (kind === "공식" ? " on" : "")}
            onClick={() => setParams({ tab: "official" })}
          >
            공식 일정 (연간)
          </button>
        </div>
      </div>

      <div className="content book-content">
        <div className="period-row">
          <button type="button" aria-label="이전" onClick={() => go(-1)}>
            ‹
          </button>
          <b>{periodLabel}</b>
          <button type="button" aria-label="다음" onClick={() => go(1)}>
            ›
          </button>
        </div>

        {notReady ? (
          <p className="empty-text">
            출석부를 준비하는 중입니다. 관리자가 데이터베이스 설정(SQL)을 실행하면 바로 사용할 수 있어요.
          </p>
        ) : columns.length === 0 ? (
          <p className="empty-text">
            {periodLabel}에 등록된 {kind === "연습" ? "연습" : "공식 일정"}이 없습니다.
            {isAdmin ? " 일정 등록 때 구분을 고를 수 있어요." : ""}
          </p>
        ) : (
          <>
            <div className="book-legend">
              <span>
                <i className="lg-on" />
                출석
              </span>
              {kind === "공식" && (
                <span>
                  <i className="lg-no" />
                  불참
                </span>
              )}
              <span>
                <i className="lg-todo" />
                체크 전
              </span>
            </div>
            <div className="book-table-wrap">
              <table className="book-table">
                <thead>
                  <tr>
                    <th className="name-col">이름</th>
                    {columns.map((s) => {
                      const { top, bottom } = headLabel(s);
                      const todo = !doneIds.has(s.id);
                      const label = (
                        <>
                          <span>{top}</span>
                          <small>{bottom}</small>
                        </>
                      );
                      return (
                        <th key={s.id}>
                          {isAdmin ? (
                            <button
                              type="button"
                              className={"book-head" + (todo ? " todo" : "")}
                              aria-label={`${s.date} ${s.title} 출석 체크하기`}
                              onClick={() => navigate(`/book/${s.id}`)}
                            >
                              {label}
                            </button>
                          ) : (
                            <span className={"book-head" + (todo ? " todo" : "")}>{label}</span>
                          )}
                        </th>
                      );
                    })}
                    <th className="sum-col">계</th>
                  </tr>
                </thead>
                {groups.map((g) => (
                  <tbody key={g.label}>
                    <tr className="book-group">
                      <td colSpan={columns.length + 2}>{g.label}</td>
                    </tr>
                    {g.members.map((mem) => {
                      let count = 0;
                      return (
                        <tr key={mem.id}>
                          <th className="name-col" scope="row">
                            {mem.name}
                          </th>
                          {columns.map((s) => {
                            const on = checked.has(`${s.id}|${mem.name}`);
                            if (on) count++;
                            const todo = !doneIds.has(s.id);
                            return (
                              <td key={s.id}>
                                <span
                                  className={
                                    "book-cell" + (on ? " on" : todo ? " todo" : kind === "공식" ? " no" : "")
                                  }
                                >
                                  {on ? "O" : !todo && kind === "공식" ? "／" : ""}
                                </span>
                              </td>
                            );
                          })}
                          <td className="sum-col">
                            <b>{count}</b>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                ))}
                <tfoot>
                  <tr>
                    <th className="name-col">합계</th>
                    {columns.map((s, i) => (
                      <td key={s.id}>
                        <b>{doneIds.has(s.id) ? totals[i] : "-"}</b>
                      </td>
                    ))}
                    <td className="sum-col" />
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </div>
      <BottomNav />
    </div>
  );
}
