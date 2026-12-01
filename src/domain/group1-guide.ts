import { ALL_SESSION_NUMBERS, getSessionTheme, type SessionNumber } from "./scales";

export const GROUP1_GUIDE_OPENING =
  "先让自己安静下来，做几次缓慢的深呼吸，把注意力慢慢放到自己身上。接下来请按照下面的引导，先在心里想象，然后再开始画。" as const;

export const GROUP1_GUIDE_DRAWING_REMINDER =
  "画的时候，可以按自己的意向自由选择不同的画笔，每种画笔代表一种事物，不必只用一种画到底。画得像不像不重要，画出你心里想到的样子就可以。" as const;

export const GROUP1_SESSION_PROMPTS: Readonly<Record<SessionNumber, string>> = {
  1: "请想象一下：如果把你最近的心情比作天气，会是什么样的一片天空？是晴朗、多云，还是正飘着雨？请把这片天空画出来——云朵的形状、多少和位置，都按你心里真实的感觉来。",
  2: "每个人心里都有一个能让自己感到安全、放松的地方，它可以是真实存在的地方，也可以是你想象出来的。请把这个属于你的「安全岛」画出来：它在哪里、周围有什么、你在里面做什么，都由你决定。",
  3: "请画一棵树。这棵树可以是你见过的，也可以是你想象的——它的树干、树枝、树叶和根，还有它周围的环境，都请按你心里想到的样子画出来。也可以想一想：这棵树现在处在什么季节，长得怎么样。",
  4: "请回想一下最近一段时间里你经历过的各种情绪——开心、平静、烦躁、低落、焦虑……请把这些情绪画成一片风景：不同的情绪可以是不同的景物或区域，它们之间的距离和大小，按你的真实感受来安排。",
  5: "生活中难免会遇到像爬山一样吃力的事情。请想一想你目前正在面对的一件有压力、需要努力去克服的事，把它画成一座山：你现在爬到哪里了？路上有什么阻碍？山顶是什么样子？请把这幅「爬山图」画出来。",
  6: "当情绪不好的时候，每个人都有让自己慢慢平复下来的办法。请想一想：你最希望拥有的、最适合自己的情绪调节方式是什么样的？请把它画出来——可以是一个场景、一项活动，或者一种状态。",
  7: "请画一座桥，或者一条路。想一想：桥的这一边是哪里，另一边又是哪里？这条路从哪里来、通向哪里？你现在站在什么位置？请按心里的想法把它们画出来。",
  8: "请想象一下：如果有一天完全由你自己安排，从早到晚你最想怎样度过？和谁在一起、做些什么、心情怎么样？请把这「理想的一天」画出来，画下其中你最想留住的画面就可以。",
} as const;

export const GROUP1_OPERATIONAL_NOTES_TITLE = "开始前请先看完这几条" as const;

export const GROUP1_OPERATIONAL_NOTES: readonly string[] = [
  "请戴好耳机：绘画系统里的 AI 回复会自动播放语音。",
  "请使用页面上方显示的账号登录绘画系统，无需密码，这个账号只属于你一个人。",
  "本节中途请不要刷新页面、不要退出登录：退出再登录会开启一幅空白的新画，之前的画会找不回来。如果不小心退出了，请重新登录、重新画这一节，并告诉研究团队。",
  "画图形时请尽量涂成实心的，不要只画外轮廓。",
  "对 AI 生成的图满意时，请先点图片上的「下载」把图存下来再继续：重新生成会直接覆盖上一张图，覆盖后无法恢复。",
  "在绘画系统里完成对话后，点「结束对话」，再回到本页面点「我已完成本节」，然后填写节后问卷。",
] as const;

export const GROUP1_FALLBACK_HINT =
  "如果绘画系统打不开，请稍后再试，或联系研究团队。" as const;

export interface Group1SessionGuide {
  readonly sessionNumber: SessionNumber;
  readonly theme: string;
  readonly opening: string;
  readonly prompt: string;
  readonly drawingReminder: string;
}

export function getGroup1SessionGuide(sessionNumber: number): Group1SessionGuide {
  const sn = (
    ALL_SESSION_NUMBERS.includes(sessionNumber as SessionNumber)
      ? sessionNumber
      : 1
  ) as SessionNumber;
  return {
    sessionNumber: sn,
    theme: getSessionTheme(sn),
    opening: GROUP1_GUIDE_OPENING,
    prompt: GROUP1_SESSION_PROMPTS[sn],
    drawingReminder: GROUP1_GUIDE_DRAWING_REMINDER,
  };
}
