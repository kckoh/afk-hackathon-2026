import type {
  GeneratedPlan,
  GenerationMode,
  MemberRole,
  PlannedEpic,
  PlannedMilestone,
  PlannedTask,
  PlanningMode,
  Priority,
} from "./types";

export interface GeneratePlanInput {
  prdText: string;
  startDate: string;
  targetEndDate: string;
  planningMode: PlanningMode;
  availableRoles: MemberRole[];
  apiKey?: string;
}

export interface GeneratePlanResult {
  mode: GenerationMode;
  plan: GeneratedPlan;
  notes: string[];
}

const VALID_ROLES: MemberRole[] = ["PM", "DESIGN", "FRONTEND", "BACKEND", "FULLSTACK", "QA", "DEVOPS"];
const VALID_PRIORITIES: Priority[] = ["URGENT", "HIGH", "MEDIUM", "LOW"];

const GEMINI_MODEL = "gemini-2.0-flash";
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

/**
 * 선후 의존성 그래프에서 자기 자신 참조 및 순환(Cycle)을 탐지해 제거한다.
 */
export function removeDependencyCycles<T extends { id: string; predecessorIds: string[] }>(tasks: T[]): T[] {
  const knownIds = new Set(tasks.map((t) => t.id));
  const predMap = new Map<string, string[]>();
  for (const t of tasks) {
    const unique = Array.from(new Set(t.predecessorIds.filter((pid) => pid !== t.id && knownIds.has(pid))));
    predMap.set(t.id, unique);
  }

  // 0 = unvisited, 1 = visiting (on current DFS stack), 2 = visited
  const state = new Map<string, number>();

  function dfs(nodeId: string) {
    state.set(nodeId, 1);
    const preds = predMap.get(nodeId) ?? [];
    const safePreds: string[] = [];
    for (const pid of preds) {
      const pState = state.get(pid) ?? 0;
      if (pState === 1) {
        // Cycle edge detected: drop this predecessor
        continue;
      }
      safePreds.push(pid);
      if (pState === 0) {
        dfs(pid);
      }
    }
    predMap.set(nodeId, safePreds);
    state.set(nodeId, 2);
  }

  for (const t of tasks) {
    if ((state.get(t.id) ?? 0) === 0) {
      dfs(t.id);
    }
  }

  return tasks.map((t) => ({
    ...t,
    predecessorIds: predMap.get(t.id) ?? [],
  }));
}

function diffDaysInclusive(startIso: string, endIso: string): number {
  const s = new Date(`${startIso}T00:00:00Z`).getTime();
  const e = new Date(`${endIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return 14;
  return Math.max(3, Math.round((e - s) / 86400000) + 1);
}

function sanitizeRole(raw: unknown, availableRoles: MemberRole[]): MemberRole {
  if (typeof raw === "string") {
    const upper = raw.toUpperCase() as MemberRole;
    if (VALID_ROLES.includes(upper)) {
      if (availableRoles.length === 0 || availableRoles.includes(upper)) return upper;
      if ((upper === "FRONTEND" || upper === "BACKEND") && availableRoles.includes("FULLSTACK")) {
        return "FULLSTACK";
      }
      return upper;
    }
  }
  return availableRoles[0] ?? "FULLSTACK";
}

function sanitizePriority(raw: unknown, fallback: Priority = "MEDIUM"): Priority {
  if (typeof raw === "string") {
    const upper = raw.toUpperCase() as Priority;
    if (VALID_PRIORITIES.includes(upper)) return upper;
  }
  return fallback;
}

function clampHours(raw: unknown, fallback = 8): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(40, Math.max(2, Math.round(n)));
}

function normalizeGeneratedPlan(
  raw: unknown,
  totalDays: number,
  availableRoles: MemberRole[],
): GeneratedPlan | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const rawMilestones = Array.isArray(obj.milestones) ? obj.milestones : [];
  const rawEpics = Array.isArray(obj.epics) ? obj.epics : [];
  const rawTasks = Array.isArray(obj.tasks) ? obj.tasks : [];

  if (rawTasks.length === 0) return null;

  const milestones: PlannedMilestone[] =
    rawMilestones.length > 0
      ? rawMilestones.map((m, idx) => {
          const item = (m ?? {}) as Record<string, unknown>;
          const offsetRaw = Number(item.targetOffsetDays);
          const defaultOffset = Math.max(1, Math.round(((idx + 1) / Math.max(1, rawMilestones.length)) * (totalDays - 1)));
          return {
            tempId: typeof item.tempId === "string" && item.tempId.trim() ? item.tempId.trim() : `ms_${idx + 1}`,
            title: typeof item.title === "string" && item.title.trim() ? item.title.trim() : `M${idx + 1}`,
            targetOffsetDays: Number.isFinite(offsetRaw) ? Math.max(0, Math.round(offsetRaw)) : defaultOffset,
          };
        })
      : buildDefaultMilestones(totalDays);

  const milestoneIds = new Set(milestones.map((m) => m.tempId));
  const epics: PlannedEpic[] =
    rawEpics.length > 0
      ? rawEpics.map((e, idx) => {
          const item = (e ?? {}) as Record<string, unknown>;
          const msRef = typeof item.milestoneTempId === "string" && milestoneIds.has(item.milestoneTempId)
            ? item.milestoneTempId
            : milestones[Math.min(idx, milestones.length - 1)].tempId;
          return {
            tempId: typeof item.tempId === "string" && item.tempId.trim() ? item.tempId.trim() : `ep_${idx + 1}`,
            milestoneTempId: msRef,
            title: typeof item.title === "string" && item.title.trim() ? item.title.trim() : `에픽 ${idx + 1}`,
            description: typeof item.description === "string" ? item.description.trim() : "",
            priority: sanitizePriority(item.priority),
          };
        })
      : [
          {
            tempId: "ep_1",
            milestoneTempId: milestones[0].tempId,
            title: "핵심 기능 구현",
            description: "PRD 기반 주요 기능",
            priority: "HIGH",
          },
        ];

  const epicIds = new Set(epics.map((e) => e.tempId));
  const preliminaryTasks: PlannedTask[] = rawTasks.map((t, idx) => {
    const item = (t ?? {}) as Record<string, unknown>;
    const tempId = typeof item.tempId === "string" && item.tempId.trim() ? item.tempId.trim() : `t_${idx + 1}`;
    const epicTempId =
      typeof item.epicTempId === "string" && epicIds.has(item.epicTempId) ? item.epicTempId : epics[0].tempId;
    const skills = Array.isArray(item.requiredSkills)
      ? item.requiredSkills.filter((s): s is string => typeof s === "string" && s.trim().length > 0).map((s) => s.trim())
      : [];
    const deps = Array.isArray(item.dependsOnTempIds)
      ? item.dependsOnTempIds.filter((d): d is string => typeof d === "string" && d.trim().length > 0)
      : [];
    return {
      tempId,
      epicTempId,
      title: typeof item.title === "string" && item.title.trim() ? item.title.trim() : `태스크 ${idx + 1}`,
      description: typeof item.description === "string" ? item.description.trim() : "",
      requiredRole: sanitizeRole(item.requiredRole, availableRoles),
      requiredSkills: skills,
      estimatedHours: clampHours(item.estimatedHours, 8),
      priority: sanitizePriority(item.priority),
      dependsOnTempIds: deps,
    };
  });

  const cycleCleaned = removeDependencyCycles(
    preliminaryTasks.map((t) => ({ ...t, id: t.tempId, predecessorIds: t.dependsOnTempIds })),
  );

  const tasks: PlannedTask[] = cycleCleaned.map(({ id: _id, predecessorIds, ...rest }) => ({
    ...rest,
    dependsOnTempIds: predecessorIds,
  }));

  return { milestones, epics, tasks };
}

function buildDefaultMilestones(totalDays: number): PlannedMilestone[] {
  const m1 = Math.max(1, Math.round(totalDays * 0.25));
  const m2 = Math.max(m1 + 1, Math.round(totalDays * 0.75));
  const m3 = Math.max(m2 + 1, totalDays - 1);
  return [
    { tempId: "ms_1", title: "M1 설계·기반", targetOffsetDays: m1 },
    { tempId: "ms_2", title: "M2 핵심 구현", targetOffsetDays: m2 },
    { tempId: "ms_3", title: "M3 검증·배포", targetOffsetDays: m3 },
  ];
}

async function callGeminiPlanner(input: GeneratePlanInput, totalDays: number): Promise<GeneratedPlan | null> {
  if (!input.apiKey) return null;

  const prompt = [
    "당신은 IT 프로덕트 개발팀의 시니어 PM이자 WBS 설계 AI입니다.",
    "아래 PRD(기획서)를 마일스톤 -> 에픽 -> 직무별 태스크로 분해하여 순수 JSON만 반환하세요.",
    "모든 title, description은 반드시 자연스러운 한국어로 작성하세요.",
    `기간: ${input.startDate} ~ ${input.targetEndDate} (총 ${totalDays}일)`,
    `계획 기조: ${input.planningMode === "speed" ? "최단 일정 우선(병렬화 강화)" : "균형 배정 우선"}`,
    `가용 직무: ${input.availableRoles.join(", ")}`,
    "허용 requiredRole 값: PM, DESIGN, FRONTEND, BACKEND, FULLSTACK, QA, DEVOPS",
    "허용 priority 값: URGENT, HIGH, MEDIUM, LOW",
    'JSON 스키마: {"milestones":[{"tempId":"ms_1","title":"M1 설계·기반","targetOffsetDays":3}],"epics":[{"tempId":"ep_1","milestoneTempId":"ms_1","title":"...","description":"...","priority":"HIGH"}],"tasks":[{"tempId":"t_1","epicTempId":"ep_1","title":"...","description":"...","requiredRole":"BACKEND","requiredSkills":["TypeScript","SQL"],"estimatedHours":8,"priority":"HIGH","dependsOnTempIds":[]}]}',
    "--- PRD ---",
    input.prdText.slice(0, 12000),
  ].join("\n");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(input.apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const parsed = JSON.parse(text);
    return normalizeGeneratedPlan(parsed, totalDays, input.availableRoles);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface ParsedSection {
  title: string;
  items: string[];
}

function parsePrdSections(prdText: string): ParsedSection[] {
  const lines = prdText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const sections: ParsedSection[] = [];
  let current: ParsedSection | null = null;

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,3}\s+(.+)$/) ?? line.match(/^\d+\.\s+(.+)$/);
    if (headingMatch) {
      const title = headingMatch[1].replace(/[*`]/g, "").trim();
      if (title.length > 0 && !/^(개요|목적|배경|overview|summary)$/i.test(title)) {
        current = { title, items: [] };
        sections.push(current);
      } else if (!current) {
        current = { title: "요구사항 정의 및 설계", items: [] };
        sections.push(current);
      }
      continue;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    const cleanLine = (bulletMatch ? bulletMatch[1] : line).replace(/[*`]/g, "").trim();
    if (cleanLine.length < 3) continue;

    if (!current) {
      current = { title: "핵심 기능 구현", items: [] };
      sections.push(current);
    }
    current.items.push(cleanLine);
  }

  const nonEmpty = sections.filter((s) => s.items.length > 0 || sections.length <= 2);
  if (nonEmpty.length === 0) {
    const sentences = prdText
      .split(/[.!?\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 4)
      .slice(0, 6);
    return [
      {
        title: "핵심 기능 구현",
        items: sentences.length > 0 ? sentences : ["요구사항 분석 및 핵심 기능 구현"],
      },
    ];
  }

  return nonEmpty.slice(0, 5).map((s) => ({
    title: s.title,
    items: s.items.length > 0 ? s.items.slice(0, 4) : [s.title],
  }));
}

function estimateHoursFromText(text: string): number {
  const complexityKeywords = ["연동", "인증", "로그인", "실시간", "차트", "알림", "결제", "동기화", "대시보드", "AI", "검색"];
  let hits = 0;
  for (const kw of complexityKeywords) {
    if (text.toLowerCase().includes(kw.toLowerCase())) hits += 1;
  }
  return Math.min(16, 6 + hits * 2);
}

function pickRole(preferred: MemberRole, availableRoles: MemberRole[]): MemberRole {
  if (availableRoles.length === 0 || availableRoles.includes(preferred)) return preferred;
  if ((preferred === "FRONTEND" || preferred === "BACKEND") && availableRoles.includes("FULLSTACK")) {
    return "FULLSTACK";
  }
  if (preferred === "DESIGN" && availableRoles.includes("FRONTEND")) return "FRONTEND";
  if (preferred === "QA" && availableRoles.includes("PM")) return "PM";
  return availableRoles[0];
}

function buildFallbackPlan(input: GeneratePlanInput, totalDays: number): GeneratedPlan {
  const milestones = buildDefaultMilestones(totalDays);
  const sections = parsePrdSections(input.prdText);

  const epics: PlannedEpic[] = [];
  const tasks: PlannedTask[] = [];
  let taskSeq = 1;

  // M1: 초기 설계 태스크 1개
  const initEpicId = "ep_init";
  epics.push({
    tempId: initEpicId,
    milestoneTempId: milestones[0].tempId,
    title: "프로젝트 설계 및 기반 구축",
    description: "요구사항 확정, 데이터 스키마 및 기본 아키텍처 수립",
    priority: "HIGH",
  });

  const pmTaskId = `t_${taskSeq++}`;
  tasks.push({
    tempId: pmTaskId,
    epicTempId: initEpicId,
    title: "요구사항 명세 및 마일스톤 확정",
    description: "PRD 기준 핵심 유저 플로우와 완료 기준 정의",
    requiredRole: pickRole("PM", input.availableRoles),
    requiredSkills: ["PRD", "WBS"],
    estimatedHours: 6,
    priority: "HIGH",
    dependsOnTempIds: [],
  });

  const featureTailIds: string[] = [];

  sections.forEach((sec, secIdx) => {
    const epicId = `ep_${secIdx + 1}`;
    const priority: Priority = secIdx === 0 ? "HIGH" : secIdx === sections.length - 1 ? "MEDIUM" : "HIGH";
    epics.push({
      tempId: epicId,
      milestoneTempId: milestones[1].tempId,
      title: sec.title.slice(0, 48),
      description: `${sec.title} 관련 기능 구현`,
      priority,
    });

    for (const item of sec.items) {
      const lower = item.toLowerCase();
      const needsDesign = /ui|화면|대시보드|폼|컴포넌트|반응형|페이지|디자인|모달/.test(lower);
      const needsBackend = /api|db|인증|로그인|저장|스키마|배치|서버|권한|알림|결제|검색/.test(lower);
      const needsFrontend = /ui|화면|대시보드|폼|컴포넌트|페이지|차트|목록|필터|드래그|조회/.test(lower) || !needsBackend;
      const baseHours = estimateHoursFromText(item);
      const shortLabel = item.length > 28 ? `${item.slice(0, 28)}...` : item;

      let prevId = pmTaskId;

      if (needsDesign) {
        const designId = `t_${taskSeq++}`;
        tasks.push({
          tempId: designId,
          epicTempId: epicId,
          title: `[디자인] ${shortLabel}`,
          description: `${item} 화면 와이어프레임 및 UI 시안 작성`,
          requiredRole: pickRole("DESIGN", input.availableRoles),
          requiredSkills: ["Figma", "UI/UX"],
          estimatedHours: Math.max(4, Math.round(baseHours * 0.6)),
          priority,
          dependsOnTempIds: [pmTaskId],
        });
        prevId = designId;
      }

      if (needsBackend) {
        const beId = `t_${taskSeq++}`;
        tasks.push({
          tempId: beId,
          epicTempId: epicId,
          title: `[백엔드] ${shortLabel}`,
          description: `${item} 데이터 모델 및 REST API 구현`,
          requiredRole: pickRole("BACKEND", input.availableRoles),
          requiredSkills: ["TypeScript", "SQL", "API"],
          estimatedHours: baseHours,
          priority,
          dependsOnTempIds: [pmTaskId],
        });
        prevId = beId;
      }

      if (needsFrontend) {
        const feId = `t_${taskSeq++}`;
        tasks.push({
          tempId: feId,
          epicTempId: epicId,
          title: `[프론트] ${shortLabel}`,
          description: `${item} UI 컴포넌트 및 API 연동 구현`,
          requiredRole: pickRole("FRONTEND", input.availableRoles),
          requiredSkills: ["React", "TypeScript", "Tailwind"],
          estimatedHours: baseHours,
          priority,
          dependsOnTempIds: prevId ? [prevId] : [pmTaskId],
        });
        prevId = feId;
      }

      featureTailIds.push(prevId);
    }
  });

  // M3: QA & 배포
  const qaEpicId = "ep_qa";
  epics.push({
    tempId: qaEpicId,
    milestoneTempId: milestones[2].tempId,
    title: "통합 검증 및 배포",
    description: "핵심 시나리오 E2E 검증 및 프로덕션 배포 준비",
    priority: "HIGH",
  });

  const qaTaskId = `t_${taskSeq++}`;
  tasks.push({
    tempId: qaTaskId,
    epicTempId: qaEpicId,
    title: "핵심 유저 플로우 통합 QA",
    description: "주요 기능 회귀 테스트 및 예외 케이스 검증",
    requiredRole: pickRole("QA", input.availableRoles),
    requiredSkills: ["QA", "E2E"],
    estimatedHours: 8,
    priority: "HIGH",
    dependsOnTempIds: featureTailIds.slice(-3),
  });

  tasks.push({
    tempId: `t_${taskSeq++}`,
    epicTempId: qaEpicId,
    title: "배포 파이프라인 점검 및 릴리즈",
    description: "빌드 검증, 환경변수 확인 및 서비스 배포",
    requiredRole: pickRole("DEVOPS", input.availableRoles),
    requiredSkills: ["Docker", "CI/CD"],
    estimatedHours: 6,
    priority: "MEDIUM",
    dependsOnTempIds: [qaTaskId],
  });

  const cycleCleaned = removeDependencyCycles(
    tasks.map((t) => ({ ...t, id: t.tempId, predecessorIds: t.dependsOnTempIds })),
  );

  return {
    milestones,
    epics,
    tasks: cycleCleaned.map(({ id: _id, predecessorIds, ...rest }) => ({
      ...rest,
      dependsOnTempIds: predecessorIds,
    })),
  };
}

/**
 * PRD 텍스트를 마일스톤 -> 에픽 -> 직무별 태스크로 분해한다.
 * GEMINI_API_KEY가 없거나 호출에 실패하면 로컬 규칙 기반 폴백 엔진을 사용한다.
 */
export async function generatePlanFromPrd(input: GeneratePlanInput): Promise<GeneratePlanResult> {
  const totalDays = diffDaysInclusive(input.startDate, input.targetEndDate);

  if (input.apiKey && input.apiKey.trim().length > 0) {
    const geminiPlan = await callGeminiPlanner(input, totalDays);
    if (geminiPlan) {
      return {
        mode: "GEMINI",
        plan: geminiPlan,
        notes: ["Gemini AI 모델을 사용하여 PRD 기반 WBS 및 의존성을 생성했습니다."],
      };
    }
    return {
      mode: "FALLBACK",
      plan: buildFallbackPlan(input, totalDays),
      notes: ["Gemini API 호출에 실패하여 로컬 규칙 기반 폴백 엔진으로 WBS를 생성했습니다."],
    };
  }

  return {
    mode: "FALLBACK",
    plan: buildFallbackPlan(input, totalDays),
    notes: ["GEMINI_API_KEY가 설정되지 않아 로컬 규칙 기반 폴백 엔진으로 WBS를 생성했습니다."],
  };
}
