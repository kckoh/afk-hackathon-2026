/**
 * 데모 시드 실행 스크립트.
 *   npx tsx prisma/seed.ts        (또는 package.json "db:seed" / prisma.seed 설정)
 *
 * 실제 시드 내용과 리셋 함수(resetDemoData)는 API(`POST /api/demo/reset`)와 공유하기 위해
 * src/db/demo-seed.ts 에 있다.
 */
import { PrismaClient } from "@prisma/client";
import { resetDemoData } from "../src/db/demo-seed";

export { resetDemoData };

async function main() {
  const prisma = new PrismaClient();
  try {
    const result = await resetDemoData(prisma);
    console.log(
      `✅ 데모 시드 완료: 팀원 ${result.members}명, 진행 중 프로젝트 ${result.projects}개, 태스크 ${result.tasks}개`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("❌ 데모 시드 실패:", err);
  process.exit(1);
});
