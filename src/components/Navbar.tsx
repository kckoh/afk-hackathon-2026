"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { AppRole } from "../lib/types";
import { MEMBER_ROLE_LABELS, useRole } from "./RoleContext";

/** 역할별 홈 화면 */
export const ROLE_HOME: Record<AppRole, string> = {
  LEAD: "/projects",
  MEMBER: "/team/me",
};

interface NavItem {
  href: string;
  label: string;
  match: (pathname: string) => boolean;
}

const NAV_ITEMS: Record<AppRole, NavItem[]> = {
  LEAD: [
    {
      href: "/projects",
      label: "프로젝트",
      match: (p) => p === "/projects" || /^\/projects\/(?!new)[^/]+/.test(p),
    },
    {
      href: "/projects/new",
      label: "+ 새 기획 분석",
      match: (p) => p === "/projects/new",
    },
  ],
  MEMBER: [
    {
      href: "/team/me",
      label: "내 업무",
      match: (p) => p === "/team/me",
    },
  ],
};

export function Navbar() {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const {
    members,
    currentMember,
    currentRole,
    geminiConfigured,
    setCurrentMemberId,
    setCurrentRole,
  } = useRole();

  const switchRole = (role: AppRole) => {
    if (role === currentRole) return;
    setCurrentRole(role);
    if (pathname !== "/") router.push(ROLE_HOME[role]);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2 font-bold text-slate-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-extrabold text-white">
            PF
          </span>
          <span className="hidden text-lg sm:inline">PlanFlow</span>
        </Link>

        {/* LEAD / MEMBER 역할 전환기 */}
        <div
          role="group"
          aria-label="역할 전환"
          className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-bold"
        >
          {(["LEAD", "MEMBER"] as AppRole[]).map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => switchRole(role)}
              className={`rounded-md px-2.5 py-1.5 transition-colors ${
                currentRole === role
                  ? role === "LEAD"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-teal-600 text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {role === "LEAD" ? "팀장" : "팀원"}
              <span className="ml-1 hidden font-medium opacity-80 sm:inline">{role}</span>
            </button>
          ))}
        </div>

        {/* 현재 사용자 선택 */}
        <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1">
          {currentMember && (
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: currentMember.avatarColor || "#4f46e5" }}
            />
          )}
          <select
            aria-label="현재 사용자 전환"
            value={currentMember?.id ?? ""}
            onChange={(e) => {
              setCurrentMemberId(e.target.value);
              const next = members.find((m) => m.id === e.target.value);
              if (next && pathname !== "/") router.push(ROLE_HOME[next.appRole]);
            }}
            disabled={members.length === 0}
            className="w-24 min-w-0 truncate bg-transparent text-xs font-medium text-slate-800 outline-none disabled:text-slate-400 sm:w-auto sm:max-w-[200px]"
          >
            {members.length === 0 ? (
              <option value="">팀원 불러오는 중</option>
            ) : (
              members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name} ({MEMBER_ROLE_LABELS[member.role]})
                </option>
              ))
            )}
          </select>
        </div>
      </div>

      {/* 역할별 메뉴 */}
      <nav
        aria-label="주 메뉴"
        className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-4 pb-2 sm:px-6"
      >
        {NAV_ITEMS[currentRole].map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? currentRole === "LEAD"
                    ? "bg-indigo-50 text-indigo-700"
                    : "bg-teal-50 text-teal-700"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
        <span
          title={
            geminiConfigured
              ? "GEMINI_API_KEY가 연결되어 Gemini AI 모드로 동작합니다."
              : "GEMINI_API_KEY가 없어 로컬 규칙 기반 폴백 모드로 동작합니다."
          }
          className={`ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
            geminiConfigured
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${geminiConfigured ? "bg-emerald-500" : "bg-amber-500"}`}
          />
          {geminiConfigured ? "Gemini AI" : "로컬 AI 폴백"}
        </span>
      </nav>
    </header>
  );
}
