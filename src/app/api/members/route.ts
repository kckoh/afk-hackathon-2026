import { prisma } from "../../../db/client";
import { APP_ROLES, MEMBER_ROLES, toMemberDTO } from "../../../db/mappers";
import { getExistingActiveHours, loadAllMembers } from "../../../db/queries";
import {
  badRequest,
  conflict,
  handle,
  json,
  optionalEnum,
  optionalNumber,
  optionalString,
  optionalStringArray,
  readJsonObject,
  requireString,
} from "../_lib/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const DEFAULT_COLORS = ["#3B82F6", "#10B981", "#F59E0B", "#EC4899", "#8B5CF6", "#06B6D4", "#EF4444", "#64748B"];

/** GET /api/members → { members, existingActiveHours } */
export const GET = handle(async () => {
  const [members, existingActiveHours] = await Promise.all([loadAllMembers(), getExistingActiveHours()]);
  return json({ members, existingActiveHours });
});

/** POST /api/members → 201 { member } */
export const POST = handle(async (req: Request) => {
  const body = await readJsonObject(req);
  const name = requireString(body, "name", "이름", 50);
  const email = requireString(body, "email", "이메일", 200).toLowerCase();
  if (!EMAIL_RE.test(email)) throw badRequest("이메일 형식이 올바르지 않습니다.");
  const role = optionalEnum(body, "role", "직무", MEMBER_ROLES);
  if (!role) throw badRequest("직무를 선택해 주세요.");
  const appRole = optionalEnum(body, "appRole", "앱 권한", APP_ROLES) ?? "MEMBER";
  const skills = optionalStringArray(body, "skills", "보유 스킬") ?? [];
  const weeklyCapacityHours = optionalNumber(body, "weeklyCapacityHours", "주당 가용 시간", { min: 1, max: 80 }) ?? 32;
  const avatarColorInput = optionalString(body, "avatarColor", "아바타 색상", 7);
  if (avatarColorInput && !COLOR_RE.test(avatarColorInput)) {
    throw badRequest("아바타 색상은 #RRGGBB 형식이어야 합니다.");
  }

  if (await prisma.member.findUnique({ where: { email } })) throw conflict("이미 등록된 이메일입니다.");

  const count = await prisma.member.count();
  const member = await prisma.member.create({
    data: {
      name,
      email,
      role,
      appRole,
      skillsJson: JSON.stringify(skills),
      weeklyCapacityHours,
      avatarColor: avatarColorInput || DEFAULT_COLORS[count % DEFAULT_COLORS.length],
    },
  });
  return json({ member: toMemberDTO(member) }, 201);
});
