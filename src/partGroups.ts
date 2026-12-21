import type { Member } from "./types";

// 출석부·회비 표에서 단원을 종이 표와 같은 순서로 묶는다: 강사(지휘자·반주자) → 소프라노 → 알토 → 테너 → 베이스
export const BOOK_GROUPS: { label: string; parts: string[] }[] = [
  { label: "강사", parts: ["지휘자", "반주자"] },
  { label: "소프라노", parts: ["소프라노"] },
  { label: "알토", parts: ["알토"] },
  { label: "테너", parts: ["테너"] },
  { label: "베이스", parts: ["베이스"] },
];

export function groupMembers(members: Member[]): { label: string; members: Member[] }[] {
  return BOOK_GROUPS.map((g) => ({
    label: g.label,
    members: members
      .filter((m) => g.parts.includes(m.part))
      .sort((a, b) => g.parts.indexOf(a.part) - g.parts.indexOf(b.part) || a.name.localeCompare(b.name, "ko")),
  })).filter((g) => g.members.length > 0);
}
