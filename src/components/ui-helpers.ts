import type { MemberRole, Priority, ProjectStatus, TaskStatus } from "../lib/types";

/** 공용 UI 라벨 · 스타일 · API 호출 헬퍼 (화면 전용, 비즈니스 로직 없음) */

export const ROLE_LABELS: Record<MemberRole, string> = {
  PM: "PM",
  DESIGN: "디자인",
  FRONTEND: "프론트엔드",
  BACKEND: "백엔드",
  FULLSTACK: "풀스택",
  QA: "QA",
  DEVOPS: "데브옵스",
};

export const ROLE_OPTIONS: MemberRole[] = [
  "PM",
  "DESIGN",
  "FRONTEND",
  "BACKEND",
  "FULLSTACK",
  "QA",
  "DEVOPS",
];

export const PRIORITY_LABELS: Record<Priority, string> = {
  URGENT: "긴급",
  HIGH: "높음",
  MEDIUM: "보통",
  LOW: "낮음",
};

export const PRIORITY_OPTIONS: Priority[] = ["URGENT", "HIGH", "MEDIUM", "LOW"];

export const PRIORITY_STYLES: Record<Priority, string> = {
  URGENT: "bg-rose-100 text-rose-700",
  HIGH: "bg-orange-100 text-orange-700",
  MEDIUM: "bg-sky-100 text-sky-700",
  LOW: "bg-slate-100 text-slate-600",
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  DRAFT: "초안",
  BACKLOG: "할 일",
  IN_PROGRESS: "진행 중",
  IN_REVIEW: "검토 중",
  DONE: "완료",
};

export const STATUS_STYLES: Record<TaskStatus, string> = {
  DRAFT: "bg-amber-100 text-amber-800",
  BACKLOG: "bg-slate-100 text-slate-700",
  IN_PROGRESS: "bg-indigo-100 text-indigo-700",
  IN_REVIEW: "bg-violet-100 text-violet-700",
  DONE: "bg-emerald-100 text-emerald-700",
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  DRAFT: "초안 검토 중",
  ACTIVE: "진행 중",
  ARCHIVED: "보관됨",
};

/** 화면 표시용 날짜: 2026-12-07 → 12.07 */
export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  const [, m, d] = iso.slice(0, 10).split("-");
  return m && d ? `${m}.${d}` : iso;
}

/** 오늘 날짜(로컬) YYYY-MM-DD */
export function todayISO(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** 오늘 기준 남은 일수 (음수면 지남) */
export function daysUntil(iso: string): number {
  const target = new Date(`${iso.slice(0, 10)}T00:00:00`);
  const now = new Date(`${todayISO()}T00:00:00`);
  return Math.round((target.getTime() - now.getTime()) / 86_400_000);
}

/**
 * JSON API 호출. 실패 시 서버의 한국어 { error } 메시지를 담은 Error를 던진다.
 */
export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      cache: "no-store",
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new Error("서버에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.");
  }
  const data = (await res.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!res.ok) {
    throw new Error(
      data?.error ??
        `요청을 처리하지 못했습니다. (HTTP ${res.status}) 서버 엔진이 아직 준비되지 않았을 수 있습니다.`,
    );
  }
  return data as T;
}
