import type { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";

// 화면 위쪽 남색 머리띠 - 뒤로가기 + 제목 (+ 오른쪽 버튼)
export function PageHeader({
  title,
  sub,
  backTo,
  right,
  children,
}: {
  title: string;
  sub?: string;
  backTo?: string; // 없으면 브라우저 뒤로가기
  right?: ReactNode;
  children?: ReactNode;
}) {
  const navigate = useNavigate();
  const goBack = () => {
    if (backTo) navigate(backTo);
    else if (window.history.length > 1) navigate(-1);
    else navigate("/home");
  };
  return (
    <div className="page-header">
      <div className="page-header-row">
        <button type="button" className="page-back" onClick={goBack} aria-label="뒤로">
          ‹
        </button>
        <div className="page-header-text">
          <h1 className="page-title">{title}</h1>
          {sub && <div className="page-sub">{sub}</div>}
        </div>
        {right}
      </div>
      {children}
    </div>
  );
}

// 아래 메뉴: 홈 / 출석부 / 회비 / 더보기. 달력·멤버 화면은 홈의 "주요 메뉴" 타일로 들어간다.
const NAV_ITEMS = [
  {
    to: "/home",
    label: "홈",
    match: ["/home", "/respond", "/attendance", "/my-attendance", "/calendar", "/schedule", "/members"],
    icon: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  },
  {
    to: "/book",
    label: "출석부",
    match: ["/book"],
    icon: (
      <>
        <rect x="4" y="3.5" width="16" height="17" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </>
    ),
  },
  {
    to: "/dues",
    label: "회비",
    match: ["/dues"],
    icon: (
      <>
        <rect x="3" y="6" width="18" height="13" rx="2" />
        <path d="M3 10h18M7 15h4" />
      </>
    ),
  },
  {
    to: "/more",
    label: "더보기",
    match: ["/more"],
    icon: (
      <>
        <circle cx="5" cy="12" r="1.6" />
        <circle cx="12" cy="12" r="1.6" />
        <circle cx="19" cy="12" r="1.6" />
      </>
    ),
  },
];

export function BottomNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <nav className="bottom-nav">
      {NAV_ITEMS.map((item) => {
        const active = item.match.some((m) => pathname === m || pathname.startsWith(m + "/"));
        return (
          <button
            key={item.to}
            type="button"
            className={"bottom-nav-item" + (active ? " active" : "")}
            onClick={() => navigate(item.to)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              {item.icon}
            </svg>
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
