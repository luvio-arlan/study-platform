import { describe, expect, it } from "vitest";
import {
  DEFAULT_FORMAL_SESSION_ORDER,
  DEFAULT_PILOT_SESSION_ORDER,
  GROUP1_INSTRUCTION,
  GROUP3_INSTRUCTION,
  LONG_QUESTIONNAIRE,
  PANAS20_SECTION,
  PSS10_SECTION,
  SCC12_SECTION,
  SESSION_THEMES,
  SHORT_QUESTIONNAIRE,
  STATE_SCC4_SECTION,
  UWES9_SECTION,
  VAS2_SECTION,
} from "../scales";

describe("scales verbatim integrity", () => {
  it("matches all 8 session themes verbatim", () => {
    expect(SESSION_THEMES).toEqual({
      1: "画云朵",
      2: "画安全岛",
      3: "树木画",
      4: "画情绪景观",
      5: "爬山图",
      6: "画出理想的情绪调节方式",
      7: "桥画／路画",
      8: "理想的一天",
    });
    expect(DEFAULT_PILOT_SESSION_ORDER).toEqual([1, 2, 5, 8]);
    expect(DEFAULT_FORMAL_SESSION_ORDER).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("matches Group 1 and Group 3 verbatim instructions", () => {
    expect(GROUP1_INSTRUCTION).toBe(
      "请在新打开的页面登录 TherAIssist，按主试指导完成本次绘画与对话。注意：①图形要涂实心，不要只画轮廓；②生成图满意后先点下载保存；③结束后退出登录，再回到本页点『我已完成』。",
    );
    expect(GROUP3_INSTRUCTION).toBe(
      "请安静休息约 20 分钟，到时点击『我已完成』",
    );
  });

  it("has exact item counts and verbatim wording for Long (31-item) questionnaire", () => {
    expect(LONG_QUESTIONNAIRE.totalItems).toBe(31);
    expect(LONG_QUESTIONNAIRE.itemIds).toHaveLength(31);

    expect(SCC12_SECTION.instruction).toBe(
      "以下句子描述了人们对自己一般的看法。请根据您一般情况下的实际情况，判断每句话与您的符合程度。",
    );
    expect(SCC12_SECTION.options.map((o) => o.verbatim)).toEqual([
      "1＝非常不同意",
      "2＝比较不同意",
      "3＝不确定",
      "4＝比较同意",
      "5＝非常同意",
    ]);
    expect(SCC12_SECTION.items.map((i) => i.text)).toEqual([
      "我对自己的看法常常会矛盾",
      "我对自己的看法可能今天是一种，明天又是另一种",
      "我会花很多时间思考自己到底是个怎么样的人",
      "有时我会觉得自己所表现出来的并不是真的我",
      "当回想过去时，我不是非常确定自己是什么样的人",
      "我很少觉得自己的人格面会相互冲突",
      "有时候我觉得我对别人的了解多于对自己的了解",
      "我对自己的信念常常都在改变",
      "如果有人要我描述自己的个性，我可能每次讲的都不一样",
      "即使我想跟别人讲我是个什么样的人，我觉得自己也很难说清楚",
      "一般来说我对于自己是个什么样的人有很清楚的认识",
      "要我决定事情通常很难，因为我不太知道自己究竟想要什么",
    ]);

    expect(PSS10_SECTION.instruction).toBe(
      "以下问题询问您在过去一个月中的感受和想法。请根据您过去一个月的实际情况，选择每个问题发生的频率。",
    );
    expect(PSS10_SECTION.stem).toBe("在过去一个月里，你有多经常……");
    expect(PSS10_SECTION.options.map((o) => o.verbatim)).toEqual([
      "1＝从不",
      "2＝偶尔",
      "3＝有时",
      "4＝经常",
      "5＝非常频繁",
    ]);
    expect(PSS10_SECTION.items.map((i) => i.text)).toEqual([
      "因一些意外发生的事情而感到心烦意乱？",
      "感到无法控制生活中重要的事情？",
      "感到紧张或“有压力”？",
      "对处理个人问题的能力感到自信？",
      "感到事情正按照你的意愿发展？",
      "发现自己无法应付所有必须做的事情？",
      "能够控制生活中的烦恼？",
      "感到自己掌控着局面？",
      "因一些无法控制的事情而生气？",
      "感到困难堆积如山，无法克服？",
    ]);

    expect(UWES9_SECTION.instruction).toBe(
      "以下句子描述了人们在工作中的感受。请根据您在工作中的实际感受，选择每种情况发生的频率。",
    );
    expect(UWES9_SECTION.options.map((o) => o.verbatim)).toEqual([
      "1＝从不",
      "2＝几乎从不（一年几次或更少）",
      "3＝很少（一月几次或更少）",
      "4＝有时（一月几次）",
      "5＝经常（一周一次）",
      "6＝很经常（一周几次）",
      "7＝总是（每天）",
    ]);
    expect(UWES9_SECTION.items.map((i) => i.text)).toEqual([
      "工作时，我感到精力充沛。",
      "工作中，我感到强壮有力、干劲十足。",
      "早晨起床时，我想要去上班。",
      "我对自己的工作充满热情。",
      "我的工作激励着我。",
      "我为自己所做的工作感到自豪。",
      "专注工作时，我感到快乐。",
      "我沉浸于自己的工作之中。",
      "工作时我会全神贯注、忘乎所以。",
    ]);
  });

  it("has exact item counts and verbatim wording for Short (26-item) questionnaire", () => {
    expect(SHORT_QUESTIONNAIRE.totalItems).toBe(26);
    expect(SHORT_QUESTIONNAIRE.itemIds).toHaveLength(26);

    expect(PANAS20_SECTION.instruction).toBe(
      "请阅读每一个词语，并根据你现在的实际情况选择一个最合适的选项。",
    );
    expect(PANAS20_SECTION.options.map((o) => o.verbatim)).toEqual([
      "1＝几乎没有",
      "2＝比较少",
      "3＝中等程度",
      "4＝比较多",
      "5＝极其多",
    ]);
    expect(PANAS20_SECTION.items.map((i) => i.text)).toEqual([
      "感兴趣的",
      "心烦的",
      "精神活力高的",
      "心神不宁的",
      "劲头十足的",
      "内疚的",
      "恐惧的",
      "敌意的",
      "热情的",
      "自豪的",
      "易怒的",
      "警觉性高的",
      "害羞的",
      "备受鼓舞的",
      "紧张的",
      "意志坚定的",
      "注意力集中的",
      "坐立不安的",
      "有活力的",
      "害怕的",
    ]);

    expect(VAS2_SECTION.instruction).toBe(
      "请在 0–100 之间给出数字：0 表示完全没有，100 表示极其强烈。",
    );
    expect(VAS2_SECTION.items.map((i) => i.text)).toEqual([
      "您此刻感受到的压力程度",
      "您此刻感受到的焦虑程度",
    ]);

    expect(STATE_SCC4_SECTION.instruction).toBe(
      "下面是一些关于自己的描述。请根据你此时此刻对自己的感受，判断每句话与你现在的符合程度。",
    );
    expect(STATE_SCC4_SECTION.options.map((o) => o.verbatim)).toEqual([
      "1＝非常不同意",
      "2＝比较不同意",
      "3＝不确定",
      "4＝比较同意",
      "5＝非常同意",
    ]);
    expect(STATE_SCC4_SECTION.items.map((i) => i.text)).toEqual([
      "我对自己的看法常常会矛盾",
      "有时我会觉得自己所表现出来的并不是真的我",
      "我对自己的信念常常都在改变",
      "如果有人要我描述自己的个性，我可能每次讲的都不一样",
    ]);
  });
});
