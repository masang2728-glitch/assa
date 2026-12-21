import { supabase } from "../supabaseClient";

// 출석부: 관리자가 실제로 참석을 확인한 사람. 행이 있으면 출석이다.
// 단원이 직접 하는 참석 투표(attendance 표)와는 따로 저장한다.

export interface AttendanceCheck {
  scheduleId: string;
  memberName: string;
}

export function subscribeToChecks(onChange: (checks: AttendanceCheck[]) => void, onError?: (error: unknown) => void) {
  let cancelled = false;

  const load = async () => {
    const { data, error } = await supabase.from("attendance_checks").select("schedule_id, member_name");
    if (cancelled) return;
    if (error) {
      onError?.(error);
      return;
    }
    onChange((data ?? []).map((r: any) => ({ scheduleId: r.schedule_id, memberName: r.member_name })));
  };

  load();

  const channel = supabase
    .channel(`attendance-checks-${Math.random().toString(36).slice(2)}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "attendance_checks" }, () => load())
    .subscribe();

  return () => {
    cancelled = true;
    supabase.removeChannel(channel);
  };
}

export async function setCheck(scheduleId: string, memberName: string, present: boolean, checkedBy: string) {
  if (present) {
    const { error } = await supabase
      .from("attendance_checks")
      .upsert({ schedule_id: scheduleId, member_name: memberName, checked_by: checkedBy }, { onConflict: "schedule_id,member_name" });
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("attendance_checks")
      .delete()
      .eq("schedule_id", scheduleId)
      .eq("member_name", memberName);
    if (error) throw error;
  }
}

// "투표 참석자로 먼저 채우기" - 여러 명을 한 번에 출석 처리 (이미 체크된 사람은 그대로)
export async function addChecks(scheduleId: string, memberNames: string[], checkedBy: string) {
  if (memberNames.length === 0) return;
  const { error } = await supabase.from("attendance_checks").upsert(
    memberNames.map((n) => ({ schedule_id: scheduleId, member_name: n, checked_by: checkedBy })),
    { onConflict: "schedule_id,member_name", ignoreDuplicates: true }
  );
  if (error) throw error;
}
