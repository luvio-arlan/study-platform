import { describe, expect, it } from "vitest";
import {
  GROUP1_FALLBACK_HINT,
  GROUP1_GUIDE_DRAWING_REMINDER,
  GROUP1_GUIDE_OPENING,
  GROUP1_OPERATIONAL_NOTES,
  GROUP1_OPERATIONAL_NOTES_TITLE,
  GROUP1_SESSION_PROMPTS,
  getGroup1SessionGuide,
} from "../group1-guide";
import { ALL_SESSION_NUMBERS } from "../scales";

describe("Group 1 verbatim remote intervention guide", () => {
  it("provides all 8 sessions with verbatim opening, prompt, and drawing reminder", () => {
    for (const sn of ALL_SESSION_NUMBERS) {
      const guide = getGroup1SessionGuide(sn);
      expect(guide.sessionNumber).toBe(sn);
      expect(guide.opening).toBe(GROUP1_GUIDE_OPENING);
      expect(guide.prompt).toBe(GROUP1_SESSION_PROMPTS[sn]);
      expect(guide.drawingReminder).toBe(GROUP1_GUIDE_DRAWING_REMINDER);
      expect(guide.prompt.length).toBeGreaterThan(20);
    }

    expect(getGroup1SessionGuide(1).theme).toBe("画云朵");
    expect(getGroup1SessionGuide(5).theme).toBe("爬山图");
    expect(getGroup1SessionGuide(5).prompt).toBe(
      "生活中难免会遇到像爬山一样吃力的事情。请想一想你目前正在面对的一件有压力、需要努力去克服的事，把它画成一座山：你现在爬到哪里了？路上有什么阻碍？山顶是什么样子？请把这幅「爬山图」画出来。",
    );
    expect(getGroup1SessionGuide(8).theme).toBe("理想的一天");
  });

  it("preserves exact operational notes title, 6 bullet points, and fallback hint", () => {
    expect(GROUP1_OPERATIONAL_NOTES_TITLE).toBe("开始前请先看完这几条");
    expect(GROUP1_OPERATIONAL_NOTES).toHaveLength(6);
    expect(GROUP1_OPERATIONAL_NOTES[0]).toContain("请戴好耳机");
    expect(GROUP1_OPERATIONAL_NOTES[5]).toContain("我已完成本节");
    expect(GROUP1_FALLBACK_HINT).toBe("如果绘画系统打不开，请稍后再试，或联系研究团队。");
  });
});
