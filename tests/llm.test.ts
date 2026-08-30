import { describe, it, expect } from "vitest";
import { parseYesNo, buildUserPrompt, SYSTEM_YES_NO } from "@/lib/llm/yesNo";

describe("parseYesNo", () => {
  it("parses YES variations", () => {
    expect(parseYesNo("YES")).toBe("YES");
    expect(parseYesNo("yes")).toBe("YES");
    expect(parseYesNo(" Yes. ")).toBe("YES");
    expect(parseYesNo('"YES"')).toBe("YES");
    expect(parseYesNo("YES\n")).toBe("YES");
    expect(parseYesNo("Answer: YES")).toBe("YES");
    expect(parseYesNo("YES - because")).toBe("YES");
  });
  it("parses NO variations", () => {
    expect(parseYesNo("NO")).toBe("NO");
    expect(parseYesNo("no")).toBe("NO");
    expect(parseYesNo("NO.")).toBe("NO");
    expect(parseYesNo("'NO'")).toBe("NO");
    expect(parseYesNo("Answer: NO")).toBe("NO");
  });
  it("parses JSON tool arguments", () => {
    expect(parseYesNo('{"answer":"YES"}')).toBe("YES");
    expect(parseYesNo('{"answer":"NO"}')).toBe("NO");
    expect(parseYesNo('{"answer": "yes"}')).toBe("YES");
  });
  it("parses JSON string", () => {
    expect(parseYesNo('"YES"')).toBe("YES");
  });
  it("returns null on ambiguous", () => {
    expect(parseYesNo("MAYBE")).toBeNull();
    expect(parseYesNo("")).toBeNull();
    expect(parseYesNo(null)).toBeNull();
    expect(parseYesNo(undefined)).toBeNull();
  });
  it("extracts first YES/NO when embedded", () => {
    expect(parseYesNo("I think YES, because support")).toBe("YES");
    expect(parseYesNo("NO because sales")).toBe("NO");
  });
});

describe("buildUserPrompt", () => {
  it("wraps prompt and input", () => {
    const p = buildUserPrompt("Is this a support request?", "Hello support");
    expect(p).toContain("Is this a support request?");
    expect(p).toContain("Hello support");
    expect(p).toContain("YES or NO");
  });
});

describe("SYSTEM_YES_NO", () => {
  it("is strict binary", () => {
    expect(SYSTEM_YES_NO).toMatch(/YES or NO/);
    expect(SYSTEM_YES_NO).toMatch(/strict binary/);
  });
});
