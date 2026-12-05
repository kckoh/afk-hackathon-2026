import { PrismaClient } from "@prisma/client";

/**
 * PrismaClient 싱글톤.
 * Next.js 개발 모드의 HMR로 모듈이 다시 로드될 때마다 새 커넥션이 생기지 않도록
 * globalThis에 인스턴스를 캐시한다.
 */
const globalForPrisma = globalThis as unknown as { __planflowPrisma?: PrismaClient };

export const prisma: PrismaClient =
  globalForPrisma.__planflowPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__planflowPrisma = prisma;
}

export default prisma;
