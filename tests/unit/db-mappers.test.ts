import { describe, expect, it } from "vitest";
import {
  addDays,
  parseConstraints,
  parseISODate,
  parseStringArray,
  toISODate,
  toStringArrayJson,
} from "../../src/db/mappers";

/** src/db/mappers.ts — DB 레코드 ↔ API DTO 변환 유틸 (DB 없이 실행 가능) */
describe("날짜 변환", () => {
  it("YYYY-MM-DD 를 UTC 자정으로 파싱하고 다시 같은 문자열로 돌려준다", () => {
    const d = parseISODate("2026-12-07");
    expect(d?.toISOString()).toBe("2026-12-07T00:00:00.000Z");
    expect(toISODate(d!)).toBe("2026-12-07");
  });

  it("잘못된 형식이나 존재하지 않는 날짜는 null", () => {
    expect(parseISODate("2026/12/07")).toBeNull();
    expect(parseISODate("2026-02-30")).toBeNull();
    expect(parseISODate(20261207)).toBeNull();
  });

  it("addDays 는 월 경계를 넘어도 정확하다", () => {
    expect(toISODate(addDays(parseISODate("2026-12-30")!, 3))).toBe("2027-01-02");
  });
});

describe("JSON 배열 컬럼", () => {
  it("깨진 JSON 이나 문자열이 아닌 원소는 무시한다", () => {
    expect(parseStringArray("not json")).toEqual([]);
    expect(parseStringArray('["React", 1, "SQL"]')).toEqual(["React", "SQL"]);
  });

  it("저장 시 공백 제거·중복 제거한다", () => {
    expect(toStringArrayJson([" React", "React", "", "SQL"])).toBe('["React","SQL"]');
  });
});

describe("프로젝트 제약 조건", () => {
  it("값이 없거나 잘못되면 balanced / 빈 팀원 목록", () => {
    expect(parseConstraints("{}")).toEqual({ memberIds: [], planningMode: "balanced" });
    expect(parseConstraints('{"planningMode":"fast"}').planningMode).toBe("balanced");
    expect(parseConstraints('{"memberIds":["m_pm"],"planningMode":"speed"}')).toEqual({
      memberIds: ["m_pm"],
      planningMode: "speed",
    });
  });
});
