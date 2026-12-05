"use client";

import React from "react";
import type { AppRole } from "../lib/types";
import { useRole } from "./RoleContext";

/** 현재 역할이 다른 화면에 들어왔을 때 안내하고 전환 버튼을 보여준다. */
export function RoleGate({ role, children }: { role: AppRole; children: React.ReactNode }) {
  const { currentRole, setCurrentRole } = useRole();
  if (currentRole === role) return <>{children}</>;

  const label = role === "LEAD" ? "팀장(LEAD)" : "팀원(MEMBER)";
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
      <p className="text-sm font-semibold text-amber-900">{label} 전용 화면입니다.</p>
      <p className="mt-1 text-xs text-amber-800">상단에서 역할을 바꾸거나 아래 버튼을 눌러 전환하세요.</p>
      <button
        type="button"
        onClick={() => setCurrentRole(role)}
        className="mt-4 rounded-lg bg-amber-600 px-4 py-2 text-sm font-bold text-white hover:bg-amber-700"
      >
        {label}로 전환
      </button>
    </div>
  );
}
