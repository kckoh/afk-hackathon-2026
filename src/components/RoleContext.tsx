"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { AppRole, MemberDTO, MemberRole } from "../lib/types";

export const MEMBER_ROLE_LABELS: Record<MemberRole, string> = {
  PM: "PM",
  DESIGN: "디자인",
  FRONTEND: "프론트엔드",
  BACKEND: "백엔드",
  FULLSTACK: "풀스택",
  QA: "QA",
  DEVOPS: "데브옵스",
};

export const APP_ROLE_LABELS: Record<AppRole, string> = {
  LEAD: "리드 (LEAD)",
  MEMBER: "팀원 (MEMBER)",
};

interface RoleContextValue {
  members: MemberDTO[];
  currentMember: MemberDTO | null;
  currentRole: AppRole;
  existingActiveHours: Record<string, number>;
  geminiConfigured: boolean;
  aiModel: string;
  loading: boolean;
  setCurrentMemberId: (memberId: string) => void;
  setCurrentRole: (role: AppRole) => void;
  toggleRole: () => void;
  refreshContext: () => Promise<void>;
}

const STORAGE_MEMBER_KEY = "planflow_current_member_id";
const STORAGE_ROLE_KEY = "planflow_current_app_role";

const RoleContext = createContext<RoleContextValue | undefined>(undefined);

function pickDefaultMember(members: MemberDTO[]): MemberDTO | null {
  if (members.length === 0) return null;
  return members.find((m) => m.appRole === "LEAD") ?? members[0];
}

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [members, setMembers] = useState<MemberDTO[]>([]);
  const [currentMemberId, setCurrentMemberIdState] = useState<string | null>(
    null,
  );
  const [roleOverride, setRoleOverride] = useState<AppRole | null>(null);
  const [existingActiveHours, setExistingActiveHours] = useState<
    Record<string, number>
  >({});
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(false);
  const [aiModel, setAiModel] = useState<string>("로컬 규칙 폴백");
  const [loading, setLoading] = useState<boolean>(true);

  const refreshContext = useCallback(async () => {
    setLoading(true);
    try {
      const [membersRes, statusRes] = await Promise.allSettled([
        fetch("/api/members", { cache: "no-store" }),
        fetch("/api/status", { cache: "no-store" }),
      ]);

      if (membersRes.status === "fulfilled" && membersRes.value.ok) {
        const data = (await membersRes.value.json()) as {
          members?: MemberDTO[];
          existingActiveHours?: Record<string, number>;
        };
        const fetchedMembers = Array.isArray(data.members) ? data.members : [];
        setMembers(fetchedMembers);
        setExistingActiveHours(data.existingActiveHours ?? {});

        setCurrentMemberIdState((prev) => {
          const savedId =
            prev ??
            (typeof window !== "undefined"
              ? window.localStorage.getItem(STORAGE_MEMBER_KEY)
              : null);
          if (savedId && fetchedMembers.some((m) => m.id === savedId)) {
            return savedId;
          }
          return pickDefaultMember(fetchedMembers)?.id ?? null;
        });
      }

      if (statusRes.status === "fulfilled" && statusRes.value.ok) {
        const statusData = (await statusRes.value.json()) as {
          geminiConfigured?: boolean;
          model?: string;
        };
        setGeminiConfigured(Boolean(statusData.geminiConfigured));
        if (statusData.model) {
          setAiModel(statusData.model);
        }
      }
    } catch {
      // Backend API가 아직 준비되지 않았거나 네트워크 오류 시 기본 상태를 유지합니다.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedRole = window.localStorage.getItem(STORAGE_ROLE_KEY);
      if (savedRole === "LEAD" || savedRole === "MEMBER") {
        setRoleOverride(savedRole);
      }
    }
    void refreshContext();
  }, [refreshContext]);

  const currentMember = useMemo(() => {
    if (members.length === 0) return null;
    if (currentMemberId) {
      const found = members.find((m) => m.id === currentMemberId);
      if (found) return found;
    }
    return pickDefaultMember(members);
  }, [members, currentMemberId]);

  const currentRole: AppRole = useMemo(() => {
    if (roleOverride) return roleOverride;
    return currentMember?.appRole ?? "LEAD";
  }, [roleOverride, currentMember]);

  const setCurrentMemberId = useCallback(
    (memberId: string) => {
      setCurrentMemberIdState(memberId);
      const selected = members.find((m) => m.id === memberId);
      const nextRole: AppRole = selected?.appRole ?? "MEMBER";
      setRoleOverride(nextRole);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_MEMBER_KEY, memberId);
        window.localStorage.setItem(STORAGE_ROLE_KEY, nextRole);
        document.cookie = `planflow_member_id=${encodeURIComponent(memberId)}; path=/; max-age=2592000`;
      }
    },
    [members],
  );

  const setCurrentRole = useCallback(
    (role: AppRole) => {
      setRoleOverride(role);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_ROLE_KEY, role);
      }
      // 현재 멤버의 역할과 다르다면 해당 역할을 가진 대표 팀원으로 자동 전환해 시점을 맞춥니다.
      if (currentMember && currentMember.appRole !== role) {
        const matchingMember = members.find((m) => m.appRole === role);
        if (matchingMember) {
          setCurrentMemberIdState(matchingMember.id);
          if (typeof window !== "undefined") {
            window.localStorage.setItem(STORAGE_MEMBER_KEY, matchingMember.id);
            document.cookie = `planflow_member_id=${encodeURIComponent(matchingMember.id)}; path=/; max-age=2592000`;
          }
        }
      }
    },
    [currentMember, members],
  );

  const toggleRole = useCallback(() => {
    setCurrentRole(currentRole === "LEAD" ? "MEMBER" : "LEAD");
  }, [currentRole, setCurrentRole]);

  const value = useMemo<RoleContextValue>(
    () => ({
      members,
      currentMember,
      currentRole,
      existingActiveHours,
      geminiConfigured,
      aiModel,
      loading,
      setCurrentMemberId,
      setCurrentRole,
      toggleRole,
      refreshContext,
    }),
    [
      members,
      currentMember,
      currentRole,
      existingActiveHours,
      geminiConfigured,
      aiModel,
      loading,
      setCurrentMemberId,
      setCurrentRole,
      toggleRole,
      refreshContext,
    ],
  );

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole(): RoleContextValue {
  const ctx = useContext(RoleContext);
  if (!ctx) {
    throw new Error("useRole은 RoleProvider 내부에서만 사용할 수 있습니다.");
  }
  return ctx;
}
