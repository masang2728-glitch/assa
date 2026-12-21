import { supabase } from "../supabaseClient";

// 회비 납부: 단원이 입금한 뒤 직접 체크한다. month 1~12 = 월 회비, 13 = 공연참가비.
export const CONCERT_FEE_MONTH = 13;

export interface DuesPayment {
  memberName: string;
  month: number;
}

export function subscribeToDues(
  year: number,
  onChange: (payments: DuesPayment[]) => void,
  onError?: (error: unknown) => void
) {
  let cancelled = false;

  const load = async () => {
    const { data, error } = await supabase.from("dues_payments").select("member_name, month").eq("year", year);
    if (cancelled) return;
    if (error) {
      onError?.(error);
      return;
    }
    onChange((data ?? []).map((r: any) => ({ memberName: r.member_name, month: r.month })));
  };

  load();

  const channel = supabase
    .channel(`dues-${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "dues_payments" }, () => load())
    .subscribe();

  return () => {
    cancelled = true;
    supabase.removeChannel(channel);
  };
}

export async function setPaid(memberName: string, year: number, months: number[], paid: boolean) {
  if (months.length === 0) return;
  if (paid) {
    const { error } = await supabase.from("dues_payments").upsert(
      months.map((month) => ({ member_name: memberName, year, month })),
      { onConflict: "member_name,year,month", ignoreDuplicates: true }
    );
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("dues_payments")
      .delete()
      .eq("member_name", memberName)
      .eq("year", year)
      .in("month", months);
    if (error) throw error;
  }
}

// 입금 계좌·금액 (관리자가 수정)
export interface DuesSettings {
  duesBank: string;
  duesAccount: string;
  monthlyFee: number;
  concertBank: string;
  concertAccount: string;
  concertFee: number;
  supportBank: string;
  supportAccount: string;
}

export const DEFAULT_DUES_SETTINGS: DuesSettings = {
  duesBank: "농협",
  duesAccount: "301-3777-4777-11",
  monthlyFee: 20000,
  concertBank: "농협",
  concertAccount: "302-1761-7786-51",
  concertFee: 50000,
  supportBank: "농협",
  supportAccount: "301-0255-9375-51",
};

export function subscribeToDuesSettings(onChange: (s: DuesSettings) => void, onError?: (error: unknown) => void) {
  let cancelled = false;

  const load = async () => {
    const { data, error } = await supabase.from("club_settings").select("value").eq("key", "dues").maybeSingle();
    if (cancelled) return;
    if (error) {
      onError?.(error);
      return;
    }
    onChange({ ...DEFAULT_DUES_SETTINGS, ...((data?.value as Partial<DuesSettings>) ?? {}) });
  };

  load();

  const channel = supabase
    .channel(`club-settings-${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "club_settings" }, () => load())
    .subscribe();

  return () => {
    cancelled = true;
    supabase.removeChannel(channel);
  };
}

export async function saveDuesSettings(s: DuesSettings) {
  const { error } = await supabase
    .from("club_settings")
    .upsert({ key: "dues", value: s, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw error;
}
