import { prisma } from "../../../../db/client";
import { APP_ROLES, MEMBER_ROLES, toMemberDTO } from "../../../../db/mappers";
import {
  type IdParams,
  badRequest,
  conflict,
  handle,
  json,
  notFound,
  optionalEnum,
  optionalNumber,
  optionalString,
  optionalStringArray,
  readJsonObject,
} from "../../_lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

/** PATCH /api/members/[id] → { member } */
export const PATCH = handle<IdParams>(async (req, { params }) => {
  const { id } = await params;
  const existing = await prisma.member.findUnique({ where: { id } });
  if (!existing) throw notFound("팀원을 찾을 수 없습니다.");

  const body = await readJsonObject(req);
  const name = optionalString(body, "name", "이름", 50);
  if (name !== undefined && !name) throw badRequest("이름을 입력해 주세요.");
  const emailRaw = optionalString(body, "email", "이메일", 200);
  const email = emailRaw?.toLowerCase();
  if (email !== undefined && !EMAIL_RE.test(email)) throw badRequest("이메일 형식이 올바르지 않습니다.");
  const role = optionalEnum(body, "role", "직무", MEMBER_ROLES);
  const appRole = optionalEnum(body, "appRole", "앱 권한", APP_ROLES);
  const skills = optionalStringArray(body, "skills", "보유 스킬");
  const weeklyCapacityHours = optionalNumber(body, "weeklyCapacityHours", "주당 가용 시간", { min: 1, max: 80 });
  const avatarColor = optionalString(body, "avatarColor", "아바타 색상", 7);
  if (avatarColor !== undefined && !COLOR_RE.test(avatarColor)) {
    throw badRequest("아바타 색상은 #RRGGBB 형식이어야 합니다.");
  }

  if (email && email !== existing.email) {
    const dup = await prisma.member.findUnique({ where: { email } });
    if (dup) throw conflict("이미 등록된 이메일입니다.");
  }

  const member = await prisma.member.update({
    where: { id },
    data: {
      ...(name !== undefined && { name }),
      ...(email !== undefined && { email }),
      ...(role !== undefined && { role }),
      ...(appRole !== undefined && { appRole }),
      ...(skills !== undefined && { skillsJson: JSON.stringify(skills) }),
      ...(weeklyCapacityHours !== undefined && { weeklyCapacityHours }),
      ...(avatarColor !== undefined && { avatarColor }),
    },
  });
  return json({ member: toMemberDTO(member) });
});

/**
 * DELETE /api/members/[id] → { deleted: true, unassignedTaskCount }
 * 담당 태스크는 삭제되지 않고 미배정(assigneeId = null)으로 바뀐다.
 */
export const DELETE = handle<IdParams>(async (_req, { params }) => {
  const { id } = await params;
  const existing = await prisma.member.findUnique({ where: { id } });
  if (!existing) throw notFound("팀원을 찾을 수 없습니다.");

  const [unassigned] = await prisma.$transaction([
    prisma.task.updateMany({
      where: { assigneeId: id },
      data: { assigneeId: null, matchScore: null, assignmentReason: "", locked: false },
    }),
    prisma.member.delete({ where: { id } }),
  ]);
  return json({ deleted: true, unassignedTaskCount: unassigned.count });
});
