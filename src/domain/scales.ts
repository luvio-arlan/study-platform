export type StudyGroup = "G1" | "G2" | "G3";

export type SessionNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export const ALL_SESSION_NUMBERS: readonly SessionNumber[] = [
  1, 2, 3, 4, 5, 6, 7, 8,
] as const;

export const DEFAULT_PILOT_SESSION_ORDER: readonly SessionNumber[] = [
  1, 2, 5, 8,
] as const;

export const DEFAULT_FORMAL_SESSION_ORDER: readonly SessionNumber[] = [
  1, 2, 3, 4, 5, 6, 7, 8,
] as const;

export const SESSION_THEMES: Readonly<Record<SessionNumber, string>> = {
  1: "画云朵",
  2: "画安全岛",
  3: "树木画",
  4: "画情绪景观",
  5: "爬山图",
  6: "画出理想的情绪调节方式",
  7: "桥画／路画",
  8: "理想的一天",
} as const;

export interface SessionThemeItem {
  readonly sessionNumber: SessionNumber;
  readonly theme: string;
}

export const SESSION_THEME_LIST: readonly SessionThemeItem[] =
  ALL_SESSION_NUMBERS.map((sessionNumber) => ({
    sessionNumber,
    theme: SESSION_THEMES[sessionNumber],
  }));

export function getSessionTheme(sessionNumber: number): string {
  if (sessionNumber in SESSION_THEMES) {
    return SESSION_THEMES[sessionNumber as SessionNumber];
  }
  return `第 ${sessionNumber} 节`;
}

export const GROUP_LABELS: Readonly<Record<StudyGroup, string>> = {
  G1: "组 1（TherAIssist）",
  G2: "组 2（倾心平台）",
  G3: "组 3（安静休息）",
} as const;

export const GROUP1_INSTRUCTION =
  "请在新打开的页面登录 TherAIssist，按主试指导完成本次绘画与对话。注意：①图形要涂实心，不要只画轮廓；②生成图满意后先点下载保存；③结束后退出登录，再回到本页点『我已完成』。" as const;

export const GROUP3_INSTRUCTION =
  "请安静休息约 20 分钟，到时点击『我已完成』" as const;

export const DEFAULT_PLATFORM_CONFIG = {
  group1Url: "https://theraissist.art:6006/#/login",
  group2Url: "https://qing.echoxai.net/login",
  anomalyThresholdMinutes: 10,
  anomalyMode: "TRANSITION_GAPS" as const,
  group3MinWaitSeconds: 0,
} as const;

export interface ScaleOption {
  readonly value: number;
  readonly label: string;
  readonly verbatim: string;
}

export interface LikertItem {
  readonly id: string;
  readonly index: number;
  readonly text: string;
  readonly reverseScored?: boolean;
  readonly subscale?: "PA" | "NA";
}

export interface NumericItem {
  readonly id: string;
  readonly index: number;
  readonly text: string;
  readonly min: number;
  readonly max: number;
  readonly integerOnly: true;
}

export interface LikertSection {
  readonly id: string;
  readonly code: "SCC12" | "PSS10" | "UWES9" | "PANAS20" | "STATE_SCC4";
  readonly title: string;
  readonly instruction: string;
  readonly stem?: string;
  readonly type: "likert";
  readonly min: number;
  readonly max: number;
  readonly options: readonly ScaleOption[];
  readonly items: readonly LikertItem[];
}

export interface NumericSection {
  readonly id: string;
  readonly code: "VAS2";
  readonly title: string;
  readonly instruction: string;
  readonly type: "numeric";
  readonly min: number;
  readonly max: number;
  readonly items: readonly NumericItem[];
}

export type QuestionnaireSection = LikertSection | NumericSection;

export const SCC_OPTIONS: readonly ScaleOption[] = [
  { value: 1, label: "非常不同意", verbatim: "1＝非常不同意" },
  { value: 2, label: "比较不同意", verbatim: "2＝比较不同意" },
  { value: 3, label: "不确定", verbatim: "3＝不确定" },
  { value: 4, label: "比较同意", verbatim: "4＝比较同意" },
  { value: 5, label: "非常同意", verbatim: "5＝非常同意" },
] as const;

export const PSS_OPTIONS: readonly ScaleOption[] = [
  { value: 1, label: "从不", verbatim: "1＝从不" },
  { value: 2, label: "偶尔", verbatim: "2＝偶尔" },
  { value: 3, label: "有时", verbatim: "3＝有时" },
  { value: 4, label: "经常", verbatim: "4＝经常" },
  { value: 5, label: "非常频繁", verbatim: "5＝非常频繁" },
] as const;

export const UWES_OPTIONS: readonly ScaleOption[] = [
  { value: 1, label: "从不", verbatim: "1＝从不" },
  {
    value: 2,
    label: "几乎从不（一年几次或更少）",
    verbatim: "2＝几乎从不（一年几次或更少）",
  },
  {
    value: 3,
    label: "很少（一月几次或更少）",
    verbatim: "3＝很少（一月几次或更少）",
  },
  { value: 4, label: "有时（一月几次）", verbatim: "4＝有时（一月几次）" },
  { value: 5, label: "经常（一周一次）", verbatim: "5＝经常（一周一次）" },
  { value: 6, label: "很经常（一周几次）", verbatim: "6＝很经常（一周几次）" },
  { value: 7, label: "总是（每天）", verbatim: "7＝总是（每天）" },
] as const;

export const PANAS_OPTIONS: readonly ScaleOption[] = [
  { value: 1, label: "几乎没有", verbatim: "1＝几乎没有" },
  { value: 2, label: "比较少", verbatim: "2＝比较少" },
  { value: 3, label: "中等程度", verbatim: "3＝中等程度" },
  { value: 4, label: "比较多", verbatim: "4＝比较多" },
  { value: 5, label: "极其多", verbatim: "5＝极其多" },
] as const;

export const SCC12_SECTION: LikertSection = {
  id: "scc12",
  code: "SCC12",
  title: "第一部分 · 关于自己的看法",
  instruction:
    "以下句子描述了人们对自己一般的看法。请根据您一般情况下的实际情况，判断每句话与您的符合程度。",
  type: "likert",
  min: 1,
  max: 5,
  options: SCC_OPTIONS,
  items: [
    {
      id: "scc_1",
      index: 1,
      text: "我对自己的看法常常会矛盾",
      reverseScored: true,
    },
    {
      id: "scc_2",
      index: 2,
      text: "我对自己的看法可能今天是一种，明天又是另一种",
      reverseScored: true,
    },
    {
      id: "scc_3",
      index: 3,
      text: "我会花很多时间思考自己到底是个怎么样的人",
      reverseScored: true,
    },
    {
      id: "scc_4",
      index: 4,
      text: "有时我会觉得自己所表现出来的并不是真的我",
      reverseScored: true,
    },
    {
      id: "scc_5",
      index: 5,
      text: "当回想过去时，我不是非常确定自己是什么样的人",
      reverseScored: true,
    },
    {
      id: "scc_6",
      index: 6,
      text: "我很少觉得自己的人格面会相互冲突",
      reverseScored: false,
    },
    {
      id: "scc_7",
      index: 7,
      text: "有时候我觉得我对别人的了解多于对自己的了解",
      reverseScored: true,
    },
    {
      id: "scc_8",
      index: 8,
      text: "我对自己的信念常常都在改变",
      reverseScored: true,
    },
    {
      id: "scc_9",
      index: 9,
      text: "如果有人要我描述自己的个性，我可能每次讲的都不一样",
      reverseScored: true,
    },
    {
      id: "scc_10",
      index: 10,
      text: "即使我想跟别人讲我是个什么样的人，我觉得自己也很难说清楚",
      reverseScored: true,
    },
    {
      id: "scc_11",
      index: 11,
      text: "一般来说我对于自己是个什么样的人有很清楚的认识",
      reverseScored: false,
    },
    {
      id: "scc_12",
      index: 12,
      text: "要我决定事情通常很难，因为我不太知道自己究竟想要什么",
      reverseScored: true,
    },
  ],
} as const;

export const PSS10_SECTION: LikertSection = {
  id: "pss10",
  code: "PSS10",
  title: "第二部分 · 过去一个月的感受",
  instruction:
    "以下问题询问您在过去一个月中的感受和想法。请根据您过去一个月的实际情况，选择每个问题发生的频率。",
  stem: "在过去一个月里，你有多经常……",
  type: "likert",
  min: 1,
  max: 5,
  options: PSS_OPTIONS,
  items: [
    {
      id: "pss_1",
      index: 1,
      text: "因一些意外发生的事情而感到心烦意乱？",
      reverseScored: false,
    },
    {
      id: "pss_2",
      index: 2,
      text: "感到无法控制生活中重要的事情？",
      reverseScored: false,
    },
    {
      id: "pss_3",
      index: 3,
      text: "感到紧张或“有压力”？",
      reverseScored: false,
    },
    {
      id: "pss_4",
      index: 4,
      text: "对处理个人问题的能力感到自信？",
      reverseScored: true,
    },
    {
      id: "pss_5",
      index: 5,
      text: "感到事情正按照你的意愿发展？",
      reverseScored: true,
    },
    {
      id: "pss_6",
      index: 6,
      text: "发现自己无法应付所有必须做的事情？",
      reverseScored: false,
    },
    {
      id: "pss_7",
      index: 7,
      text: "能够控制生活中的烦恼？",
      reverseScored: true,
    },
    {
      id: "pss_8",
      index: 8,
      text: "感到自己掌控着局面？",
      reverseScored: true,
    },
    {
      id: "pss_9",
      index: 9,
      text: "因一些无法控制的事情而生气？",
      reverseScored: false,
    },
    {
      id: "pss_10",
      index: 10,
      text: "感到困难堆积如山，无法克服？",
      reverseScored: false,
    },
  ],
} as const;

export const UWES9_SECTION: LikertSection = {
  id: "uwes9",
  code: "UWES9",
  title: "第三部分 · 工作中的感受",
  instruction:
    "以下句子描述了人们在工作中的感受。请根据您在工作中的实际感受，选择每种情况发生的频率。",
  type: "likert",
  min: 1,
  max: 7,
  options: UWES_OPTIONS,
  items: [
    { id: "uwes_1", index: 1, text: "工作时，我感到精力充沛。" },
    { id: "uwes_2", index: 2, text: "工作中，我感到强壮有力、干劲十足。" },
    { id: "uwes_3", index: 3, text: "早晨起床时，我想要去上班。" },
    { id: "uwes_4", index: 4, text: "我对自己的工作充满热情。" },
    { id: "uwes_5", index: 5, text: "我的工作激励着我。" },
    { id: "uwes_6", index: 6, text: "我为自己所做的工作感到自豪。" },
    { id: "uwes_7", index: 7, text: "专注工作时，我感到快乐。" },
    { id: "uwes_8", index: 8, text: "我沉浸于自己的工作之中。" },
    { id: "uwes_9", index: 9, text: "工作时我会全神贯注、忘乎所以。" },
  ],
} as const;

export const PANAS20_SECTION: LikertSection = {
  id: "panas20",
  code: "PANAS20",
  title: "第一部分 · 此刻的感受",
  instruction:
    "请阅读每一个词语，并根据你现在的实际情况选择一个最合适的选项。",
  type: "likert",
  min: 1,
  max: 5,
  options: PANAS_OPTIONS,
  items: [
    { id: "panas_1", index: 1, text: "感兴趣的", subscale: "PA" },
    { id: "panas_2", index: 2, text: "心烦的", subscale: "NA" },
    { id: "panas_3", index: 3, text: "精神活力高的", subscale: "PA" },
    { id: "panas_4", index: 4, text: "心神不宁的", subscale: "NA" },
    { id: "panas_5", index: 5, text: "劲头十足的", subscale: "PA" },
    { id: "panas_6", index: 6, text: "内疚的", subscale: "NA" },
    { id: "panas_7", index: 7, text: "恐惧的", subscale: "NA" },
    { id: "panas_8", index: 8, text: "敌意的", subscale: "NA" },
    { id: "panas_9", index: 9, text: "热情的", subscale: "PA" },
    { id: "panas_10", index: 10, text: "自豪的", subscale: "PA" },
    { id: "panas_11", index: 11, text: "易怒的", subscale: "NA" },
    { id: "panas_12", index: 12, text: "警觉性高的", subscale: "PA" },
    { id: "panas_13", index: 13, text: "害羞的", subscale: "NA" },
    { id: "panas_14", index: 14, text: "备受鼓舞的", subscale: "PA" },
    { id: "panas_15", index: 15, text: "紧张的", subscale: "NA" },
    { id: "panas_16", index: 16, text: "意志坚定的", subscale: "PA" },
    { id: "panas_17", index: 17, text: "注意力集中的", subscale: "PA" },
    { id: "panas_18", index: 18, text: "坐立不安的", subscale: "NA" },
    { id: "panas_19", index: 19, text: "有活力的", subscale: "PA" },
    { id: "panas_20", index: 20, text: "害怕的", subscale: "NA" },
  ],
} as const;

export const VAS2_SECTION: NumericSection = {
  id: "vas2",
  code: "VAS2",
  title: "第二部分 · 此刻的压力与焦虑",
  instruction:
    "请在 0–100 之间给出数字：0 表示完全没有，100 表示极其强烈。",
  type: "numeric",
  min: 0,
  max: 100,
  items: [
    {
      id: "vas_stress",
      index: 1,
      text: "您此刻感受到的压力程度",
      min: 0,
      max: 100,
      integerOnly: true,
    },
    {
      id: "vas_anxiety",
      index: 2,
      text: "您此刻感受到的焦虑程度",
      min: 0,
      max: 100,
      integerOnly: true,
    },
  ],
} as const;

export const STATE_SCC4_SECTION: LikertSection = {
  id: "stateScc4",
  code: "STATE_SCC4",
  title: "第三部分 · 此刻对自己的感受",
  instruction:
    "下面是一些关于自己的描述。请根据你此时此刻对自己的感受，判断每句话与你现在的符合程度。",
  type: "likert",
  min: 1,
  max: 5,
  options: SCC_OPTIONS,
  items: [
    {
      id: "state_scc_1",
      index: 1,
      text: "我对自己的看法常常会矛盾",
      reverseScored: true,
    },
    {
      id: "state_scc_2",
      index: 2,
      text: "有时我会觉得自己所表现出来的并不是真的我",
      reverseScored: true,
    },
    {
      id: "state_scc_3",
      index: 3,
      text: "我对自己的信念常常都在改变",
      reverseScored: true,
    },
    {
      id: "state_scc_4",
      index: 4,
      text: "如果有人要我描述自己的个性，我可能每次讲的都不一样",
      reverseScored: true,
    },
  ],
} as const;

export const SCC12_ITEM_IDS = [
  "scc_1",
  "scc_2",
  "scc_3",
  "scc_4",
  "scc_5",
  "scc_6",
  "scc_7",
  "scc_8",
  "scc_9",
  "scc_10",
  "scc_11",
  "scc_12",
] as const;

export const PSS10_ITEM_IDS = [
  "pss_1",
  "pss_2",
  "pss_3",
  "pss_4",
  "pss_5",
  "pss_6",
  "pss_7",
  "pss_8",
  "pss_9",
  "pss_10",
] as const;

export const UWES9_ITEM_IDS = [
  "uwes_1",
  "uwes_2",
  "uwes_3",
  "uwes_4",
  "uwes_5",
  "uwes_6",
  "uwes_7",
  "uwes_8",
  "uwes_9",
] as const;

export const PANAS20_ITEM_IDS = [
  "panas_1",
  "panas_2",
  "panas_3",
  "panas_4",
  "panas_5",
  "panas_6",
  "panas_7",
  "panas_8",
  "panas_9",
  "panas_10",
  "panas_11",
  "panas_12",
  "panas_13",
  "panas_14",
  "panas_15",
  "panas_16",
  "panas_17",
  "panas_18",
  "panas_19",
  "panas_20",
] as const;

export const VAS2_ITEM_IDS = ["vas_stress", "vas_anxiety"] as const;

export const STATE_SCC4_ITEM_IDS = [
  "state_scc_1",
  "state_scc_2",
  "state_scc_3",
  "state_scc_4",
] as const;

export const LONG_ITEM_IDS = [
  ...SCC12_ITEM_IDS,
  ...PSS10_ITEM_IDS,
  ...UWES9_ITEM_IDS,
] as const;

export const SHORT_ITEM_IDS = [
  ...PANAS20_ITEM_IDS,
  ...VAS2_ITEM_IDS,
  ...STATE_SCC4_ITEM_IDS,
] as const;

export type LongItemId = (typeof LONG_ITEM_IDS)[number];
export type ShortItemId = (typeof SHORT_ITEM_IDS)[number];
export type QuestionnaireItemId = LongItemId | ShortItemId;

export const SCC12_FORWARD_INDICES: readonly number[] = [6, 11] as const;
export const PSS10_REVERSE_INDICES: readonly number[] = [4, 5, 7, 8] as const;
export const PANAS_PA_INDICES: readonly number[] = [
  1, 3, 5, 9, 10, 12, 14, 16, 17, 19,
] as const;
export const PANAS_NA_INDICES: readonly number[] = [
  2, 4, 6, 7, 8, 11, 13, 15, 18, 20,
] as const;

export interface QuestionnaireDefinition {
  readonly kind: "LONG" | "SHORT";
  readonly totalItems: number;
  readonly sections: readonly QuestionnaireSection[];
  readonly itemIds: readonly string[];
}

export const LONG_QUESTIONNAIRE: QuestionnaireDefinition = {
  kind: "LONG",
  totalItems: 31,
  sections: [SCC12_SECTION, PSS10_SECTION, UWES9_SECTION],
  itemIds: LONG_ITEM_IDS,
} as const;

export const SHORT_QUESTIONNAIRE: QuestionnaireDefinition = {
  kind: "SHORT",
  totalItems: 26,
  sections: [PANAS20_SECTION, VAS2_SECTION, STATE_SCC4_SECTION],
  itemIds: SHORT_ITEM_IDS,
} as const;

export interface FlatItemDescriptor {
  readonly id: string;
  readonly sectionCode: QuestionnaireSection["code"];
  readonly index: number;
  readonly text: string;
}

export const LONG_ITEMS_FLAT: readonly FlatItemDescriptor[] =
  LONG_QUESTIONNAIRE.sections.flatMap((section) =>
    section.items.map((item) => ({
      id: item.id,
      sectionCode: section.code,
      index: item.index,
      text: item.text,
    })),
  );

export const SHORT_ITEMS_FLAT: readonly FlatItemDescriptor[] =
  SHORT_QUESTIONNAIRE.sections.flatMap((section) =>
    section.items.map((item) => ({
      id: item.id,
      sectionCode: section.code,
      index: item.index,
      text: item.text,
    })),
  );
