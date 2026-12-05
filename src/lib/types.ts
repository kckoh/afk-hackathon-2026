export type MemberRole = "PM" | "DESIGN" | "FRONTEND" | "BACKEND" | "FULLSTACK" | "QA" | "DEVOPS";
export type AppRole = "LEAD" | "MEMBER";
export type ProjectStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";
export type GenerationMode = "GEMINI" | "FALLBACK";
export type PlanningMode = "balanced" | "speed";
export type Priority = "URGENT" | "HIGH" | "MEDIUM" | "LOW";
export type TaskStatus = "DRAFT" | "BACKLOG" | "IN_PROGRESS" | "IN_REVIEW" | "DONE";

export interface MemberDTO {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  appRole: AppRole;
  skills: string[];
  weeklyCapacityHours: number;
  avatarColor: string;
}

export interface TaskDTO {
  id: string;
  projectId: string;
  epicId: string | null;
  milestoneTitle?: string;
  title: string;
  description: string;
  requiredRole: MemberRole;
  requiredSkills: string[];
  estimatedHours: number;
  priority: Priority;
  status: TaskStatus;
  assigneeId: string | null;
  matchScore: number | null;
  assignmentReason: string;
  locked: boolean;
  startDate: string; // ISO YYYY-MM-DD
  dueDate: string;   // ISO YYYY-MM-DD
  isDraft: boolean;
  predecessorIds: string[];
}

export interface ProjectWarning {
  id: string;
  level: "INFO" | "WARNING" | "OVERLOAD" | "DEPENDENCY_CONFLICT" | "DEADLINE_EXCEEDED";
  message: string;
  taskId?: string;
  memberId?: string;
}

export interface RebalanceProposal {
  id: string;
  type: "REASSIGN" | "RESCHEDULE";
  taskId: string;
  taskTitle: string;
  fromAssigneeId: string | null;
  toAssigneeId: string | null;
  fromStartDate: string;
  toStartDate: string;
  fromDueDate: string;
  toDueDate: string;
  reason: string;
}

export interface RebalancePreview {
  proposals: RebalanceProposal[];
  beforePeakUtilization: number;
  afterPeakUtilization: number;
  memberMetrics: {
    memberId: string;
    beforeHours: number;
    afterHours: number;
    capacityHours: number;
  }[];
}

export interface PlannedMilestone {
  tempId: string;
  title: string;
  targetOffsetDays: number;
}

export interface PlannedEpic {
  tempId: string;
  milestoneTempId: string;
  title: string;
  description: string;
  priority: Priority;
}

export interface PlannedTask {
  tempId: string;
  epicTempId: string;
  title: string;
  description: string;
  requiredRole: MemberRole;
  requiredSkills: string[];
  estimatedHours: number;
  priority: Priority;
  dependsOnTempIds: string[];
  locked?: boolean;
  assigneeId?: string | null;
}

export interface GeneratedPlan {
  milestones: PlannedMilestone[];
  epics: PlannedEpic[];
  tasks: PlannedTask[];
}

export interface ScheduledTask {
  tempId: string;
  assigneeId: string | null;
  matchScore: number | null;
  assignmentReason: string;
  startDate: string; // ISO YYYY-MM-DD
  dueDate: string;   // ISO YYYY-MM-DD
}
