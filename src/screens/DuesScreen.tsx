import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { useSession } from "../session/SessionContext";
import { subscribeToMembers } from "../api/members";
import {
  CONCERT_FEE_MONTH,
  DEFAULT_DUES_SETTINGS,
  setPaid,
  subscribeToDues,
  subscribeToDuesSettings,
  type DuesPayment,
  type DuesSettings,
} from "../api/dues";
import type { Member } from "../types";
import { todayString } from "../dateUtils";
import { groupMembers } from "../partGroups";
import { BottomNav } from "../components/Layout";

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

// 회비: "나의 납부"는 단원이 입금 후 직접 체크, "전체 현황"은 모두가 보기만 한다.
export default function DuesScreen() {
  const { name: me, isAdmin } = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "all" ? "all" : "mine";
  const thisYear = Number(todayString().slice(0, 4));
  const thisMonth = Number(todayString().slice(5, 7));
  const [year, setYear] = useState(thisYear);

  const [members, setMembers] = useState<Member[]>([]);
  const [payments, setPayments] = useState<DuesPayment[]>([]);
  const [settings, setSettings] = useState<DuesSettings>(DEFAULT_DUES_SETTINGS);
  const [notReady, setNotReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => subscribeToMembers(setMembers), []);
  useEffect(() => subscribeToDuesSettings(setSettings), []);
  useEffect(
    () =>
      subscribeToDues(
        year,
        (list) => {
          setPayments(list);
          setNotReady(false);
        },
        () => setNotReady(true)
      ),
    [year]
  );

  const paidSet = useMemo(() => new Set(payments.map((p) => `${p.memberName}|${p.month}`)), [payments]);
  const isPaid = (n: string, m: number) => paidSet.has(`${n}|${m}`);
  // 올해는 이번 달까지만 "미납"으로 센다 (다음 달부터는 아직 낼 때가 아님)
  const dueUntil = year < thisYear ? 12 : year > thisYear ? 0 : thisMonth;

  const change = async (months: number[], paid: boolean) => {
    if (!me) return;
    setBusy(true);
    try {
      await setPaid(me, year, months, paid);
    } catch {
      toast.error("저장하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("계좌번호를 복사했어요.");
    } catch {
      toast.error("복사하지 못했습니다. 길게 눌러 복사해 주세요.");
    }
  };

  const myPaidCount = me ? MONTHS.filter((m) => isPaid(me, m)).length : 0;
  const myOwed = me ? MONTHS.filter((m) => m <= dueUntil && !isPaid(me, m)).length : 0;
  const groups = groupMembers(members);
  const monthPaidCount = members.filter((m) => isPaid(m.name, dueUntil || 1)).length;
  const concertPaidCount = members.filter((m) => isPaid(m.name, CONCERT_FEE_MONTH)).length;

  const accounts = [
    { label: `회비 계좌 · 월 ${won(settings.monthlyFee)}`, bank: settings.duesBank, no: settings.duesAccount },
    { label: `공연 계좌 · 공연참가비 ${won(settings.concertFee)}`, bank: settings.concertBank, no: settings.concertAccount },
    { label: "후원 계좌", bank: settings.supportBank, no: settings.supportAccount },
  ].filter((a) => a.no);

  return (
    <div className="screen has-nav">
      <div className="page-header">
        <div className="page-header-row">
          <div className="page-header-text" style={{ paddingLeft: 4 }}>
            <h1 className="page-title">회비</h1>
            <div className="page-sub">
              {tab === "mine" ? "입금한 뒤 해당 달을 눌러 직접 체크하세요" : `${year}년 납부 현황 · 모든 단원이 볼 수 있어요`}
            </div>
          </div>
        </div>
        <div className="tabs">
          <button type="button" className={"tab" + (tab === "mine" ? " on" : "")} onClick={() => setParams({})}>
            나의 납부
          </button>
          <button type="button" className={"tab" + (tab === "all" ? " on" : "")} onClick={() => setParams({ tab: "all" })}>
            전체 현황
          </button>
        </div>
      </div>

      <div className="content dues-content">
        <div className="period-row">
          <button type="button" aria-label="이전 해" onClick={() => setYear((y) => y - 1)}>
            ‹
          </button>
          <b>{year}년</b>
          <button type="button" aria-label="다음 해" onClick={() => setYear((y) => y + 1)}>
            ›
          </button>
        </div>

        {notReady ? (
          <p className="empty-text">
            회비 기능을 준비하는 중입니다. 관리자가 데이터베이스 설정(SQL)을 실행하면 바로 사용할 수 있어요.
          </p>
        ) : tab === "mine" ? (
          <>
            <section className="card dues-accounts">
              <div className="dues-accounts-head">
                <b>입금 계좌</b>
                {isAdmin && (
                  <button type="button" className="small-gold" onClick={() => navigate("/dues/settings")}>
                    관리자 · 수정
                  </button>
                )}
              </div>
              {accounts.map((a) => (
                <div key={a.label} className="dues-account">
                  <div>
                    <small>{a.label}</small>
                    <b>
                      {a.bank} {a.no}
                    </b>
                  </div>
                  <button type="button" onClick={() => copy(a.no)}>
                    복사
                  </button>
                </div>
              ))}
            </section>

            <section className="card dues-mine">
              <div className="dues-mine-head">
                <b>
                  {year}년 {me} 님
                </b>
                <span>
                  <strong>{myPaidCount}</strong> / 12개월
                </span>
              </div>
              <div className="dues-bar">
                <i style={{ width: `${(myPaidCount / 12) * 100}%` }} />
              </div>
              <p className={"dues-owed" + (myOwed ? " owed" : "")}>
                {myOwed ? `미납 ${myOwed}개월 · ${won(myOwed * settings.monthlyFee)}` : "지금까지 회비를 모두 냈어요"}
              </p>
              <div className="dues-months">
                {MONTHS.map((m) => {
                  const ok = !!me && isPaid(me, m);
                  const late = !ok && m <= dueUntil;
                  return (
                    <button
                      key={m}
                      type="button"
                      className={"dues-month" + (ok ? " on" : late ? " late" : "")}
                      aria-pressed={ok}
                      disabled={busy}
                      onClick={() => change([m], !ok)}
                    >
                      <b>{m}월</b>
                      <small>{ok ? "O 납부" : late ? "미납" : "예정"}</small>
                    </button>
                  );
                })}
              </div>
              {(() => {
                const ok = !!me && isPaid(me, CONCERT_FEE_MONTH);
                return (
                  <button
                    type="button"
                    className={"dues-concert" + (ok ? " on" : "")}
                    aria-pressed={ok}
                    disabled={busy}
                    onClick={() => change([CONCERT_FEE_MONTH], !ok)}
                  >
                    공연참가비 {won(settings.concertFee)} · {ok ? "O 납부" : "미납 (누르면 체크)"}
                  </button>
                );
              })()}
              <button
                type="button"
                className="gold-button"
                disabled={busy || !me}
                onClick={() => me && change(MONTHS.filter((m) => !isPaid(me, m)), true)}
              >
                남은 달 한 번에 체크 (연납)
              </button>
            </section>
            <p className="dues-help">잘못 눌렀으면 같은 칸을 다시 누르면 취소돼요.</p>
          </>
        ) : (
          <>
            <div className="dues-stats">
              <div className="card">
                <small>{dueUntil ? `${dueUntil}월` : "1월"} 회비 납부</small>
                <b>{monthPaidCount}</b>
                <span> / {members.length}명</span>
              </div>
              <div className="card">
                <small>공연참가비 납부</small>
                <b className="gold">{concertPaidCount}</b>
                <span> / {members.length}명</span>
              </div>
            </div>
            <div className="book-table-wrap">
              <table className="book-table dues-table">
                <thead>
                  <tr>
                    <th className="name-col">이름</th>
                    {MONTHS.map((m) => (
                      <th key={m}>
                        <span className={"dues-head" + (year === thisYear && m === thisMonth ? " now" : "")}>{m}</span>
                      </th>
                    ))}
                    <th>
                      <span className="dues-head gold">공연</span>
                    </th>
                  </tr>
                </thead>
                {groups.map((g) => (
                  <tbody key={g.label}>
                    <tr className="book-group">
                      <td colSpan={14}>{g.label}</td>
                    </tr>
                    {g.members.map((mem) => (
                      <tr key={mem.id} className={mem.name === me ? "me-row" : ""}>
                        <th className="name-col" scope="row">
                          {mem.name}
                        </th>
                        {[...MONTHS, CONCERT_FEE_MONTH].map((m) => {
                          const ok = isPaid(mem.name, m);
                          const late = !ok && (m === CONCERT_FEE_MONTH ? false : m <= dueUntil);
                          return (
                            <td key={m}>
                              <span
                                className={
                                  "book-cell" + (ok ? (m === CONCERT_FEE_MONTH ? " paid-gold" : " paid") : late ? " unpaid" : "")
                                }
                              >
                                {ok ? "O" : ""}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </div>
          </>
        )}
      </div>
      <BottomNav />
    </div>
  );
}
