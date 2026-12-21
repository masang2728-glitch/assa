import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useSession } from "../session/SessionContext";
import { DEFAULT_DUES_SETTINGS, saveDuesSettings, subscribeToDuesSettings, type DuesSettings } from "../api/dues";
import { PageHeader } from "../components/Layout";

// 회비 > 관리자 · 수정: 회비/공연/후원 계좌와 금액을 고친다. 저장하면 모든 단원 화면에 바로 반영된다.
export default function DuesSettingsScreen() {
  const { isAdmin } = useSession();
  const navigate = useNavigate();
  const [form, setForm] = useState<DuesSettings>(DEFAULT_DUES_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(
    () =>
      subscribeToDuesSettings((s) => {
        // 처음 한 번만 채운다 - 입력하는 중에 다른 기기의 저장으로 칸이 바뀌지 않도록
        setLoaded((was) => {
          if (!was) setForm(s);
          return true;
        });
      }),
    []
  );

  if (!isAdmin) return <Navigate to="/dues" replace />;

  const set = <K extends keyof DuesSettings>(key: K, value: DuesSettings[K]) => setForm((f) => ({ ...f, [key]: value }));
  const money = (v: string) => Number(v.replace(/[^0-9]/g, "")) || 0;

  const save = async () => {
    setSaving(true);
    try {
      await saveDuesSettings({
        ...form,
        duesAccount: form.duesAccount.trim(),
        concertAccount: form.concertAccount.trim(),
        supportAccount: form.supportAccount.trim(),
      });
      toast.success("저장했어요.");
      navigate("/dues");
    } catch {
      toast.error("저장하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  };

  const block = (
    title: string,
    bankKey: "duesBank" | "concertBank" | "supportBank",
    noKey: "duesAccount" | "concertAccount" | "supportAccount",
    fee?: { key: "monthlyFee" | "concertFee"; label: string }
  ) => (
    <section className="card settings-block">
      <b className="settings-title">{title}</b>
      <div className="settings-row">
        <label>
          <span>은행</span>
          <input className="text-field" value={form[bankKey]} onChange={(e) => set(bankKey, e.target.value)} />
        </label>
        <label>
          <span>계좌번호</span>
          <input
            className="text-field"
            inputMode="numeric"
            value={form[noKey]}
            onChange={(e) => set(noKey, e.target.value)}
          />
        </label>
      </div>
      {fee && (
        <label className="settings-fee">
          <span>{fee.label}</span>
          <input
            className="text-field"
            inputMode="numeric"
            value={form[fee.key].toLocaleString("ko-KR")}
            onChange={(e) => set(fee.key, money(e.target.value))}
          />
        </label>
      )}
    </section>
  );

  return (
    <div className="screen">
      <PageHeader title="계좌 · 금액 수정" sub="관리자만 · 저장하면 모든 단원 화면에 바로 반영" backTo="/dues" />
      <div className="content">
        {!loaded ? (
          <p className="empty-text">불러오는 중...</p>
        ) : (
          <>
            {block("회비 계좌", "duesBank", "duesAccount", { key: "monthlyFee", label: "월 회비 (원)" })}
            {block("공연 계좌", "concertBank", "concertAccount", { key: "concertFee", label: "공연참가비 (원)" })}
            {block("후원 계좌", "supportBank", "supportAccount")}
            <button type="button" className="submit-button" onClick={save} disabled={saving}>
              {saving ? "저장 중..." : "저장하기"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
