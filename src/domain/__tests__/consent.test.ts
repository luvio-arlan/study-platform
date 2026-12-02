import { describe, expect, it } from "vitest";
import {
  CONSENT_DECLARATION_TEXT,
  CONSENT_DECLARATION_TITLE,
  CONSENT_INSTITUTION_LINES,
  CONSENT_METADATA_ROWS,
  CONSENT_SECTIONS,
  CONSENT_SIGNING_HINT,
  CONSENT_SUBMIT_LABEL,
  CONSENT_TITLE,
  CONSENT_VERSION,
} from "../consent";

describe("Verbatim online informed consent document", () => {
  it("locks the exact version, institution lines, title, declaration, and action labels", () => {
    expect(CONSENT_VERSION).toBe("线上签署版 2026-12-02");
    expect(CONSENT_INSTITUTION_LINES).toEqual([
      "深圳大学心理学院",
      "非临床院系人类研究伦理委员会",
    ]);
    expect(CONSENT_TITLE).toBe("被试知情同意书");
    expect(CONSENT_DECLARATION_TITLE).toBe("被试声明（勾选确认）");
    expect(CONSENT_DECLARATION_TEXT).toBe(
      "我确认已经被告知本研究的目的、过程、可能的风险和副作用以及潜在的获益和费用。我已经详细阅读了本被试知情同意书，志愿参加本研究。如有任何问题，我知道可以联系研究联系人（林佳雨，电话 13903024894）。",
    );
    expect(CONSENT_SUBMIT_LABEL).toBe("确认签署");
    expect(CONSENT_SIGNING_HINT).toBe(
      "勾选后才可点击；点击即视为本人签署，系统记录编号与签署时间。",
    );
  });

  it("locks all 5 metadata rows verbatim", () => {
    expect(CONSENT_METADATA_ROWS).toEqual([
      { label: "课题题目", value: "减压方式研究" },
      { label: "主要研究者", value: "张玮 博士、讲师（深圳大学心理学院）" },
      { label: "被试类型", value: "18-55 岁之间的成年人" },
      { label: "研究联系人", value: "胡益青" },
      { label: "联系电话", value: "13760403200" },
    ]);
  });

  it("locks all 7 body sections and paragraphs verbatim", () => {
    expect(CONSENT_SECTIONS).toEqual([
      {
        title: "研究目的",
        paragraphs: ["本研究旨在探讨人智协作绘画和人智对话的疗愈作用。"],
      },
      {
        title: "实验程序",
        paragraphs: [
          "您需要完成自我概念清晰度、压力感知和工作投入量表，然后在自有电脑上开始与 AI 的交互，可以自由决定实验开始的时间，之后进行自我概念清晰度、压力感知和工作投入的后测。",
        ],
      },
      {
        title: "费用",
        paragraphs: ["本研究不会向您或您的医疗保险收取任何费用。"],
      },
      {
        title: "研究风险和受益",
        paragraphs: [
          "参与该研究，您可能会暴露您的个人信息、情绪状态等，在此郑重承诺，本问卷匿名填写，所收集到的信息仅供本次科学研究所用，对您所填信息绝对保密。",
          "您可以体验 AI 的情感交流技术和绘画技术，了解人工智能领域的最新发展，特别是人机交互的情感化设计方面；您可以体验人智协同绘画，获得疗愈的效果。",
        ],
      },
      {
        title: "被试的权利和义务",
        paragraphs: [
          "（1）权利：实验过程中您若出现因实验导致的身体不适，或其他因实验产生的不良感受，均可以随时通知主试要求退出研究。",
          "（2）义务：实验开始前，您须向主试提供真实可靠的个人身心状况信息，不得欺瞒，如果被发现，主试有权终止本次实验；正式实验期间，您须按照主试指示认真完成各项实验任务，务必根据主试的安排进行实验，不得擅自进行与实验无关的行为和活动。",
        ],
      },
      {
        title: "研究保密性和隐私",
        paragraphs: [
          "本研究将严格保护您的隐私和数据安全。您在本研究中提供的所有信息都将被匿名处理，不会与您的身份或联系方式相关联。您的数据将只有研究团队成员可以访问。您的数据将仅用于本研究目的，不会被用于其他任何目的或与第三方共享。这项研究成果发表时，文章中不会涉及任何被试个人信息。",
        ],
      },
      {
        title: "研究自愿性",
        paragraphs: [
          "参与本研究是完全自愿的。您可以选择接受或拒绝本研究邀请，也可以在任何时候退出本研究，而不会受到任何影响或惩罚。",
        ],
      },
    ]);
  });

  it("excludes internal research notes, experimenter declarations, and PII input fields", () => {
    const allText = [
      CONSENT_VERSION,
      ...CONSENT_INSTITUTION_LINES,
      CONSENT_TITLE,
      ...CONSENT_METADATA_ROWS.flatMap((row) => [row.label, row.value]),
      ...CONSENT_SECTIONS.flatMap((section) => [
        section.title,
        ...section.paragraphs,
      ]),
      CONSENT_DECLARATION_TITLE,
      CONSENT_DECLARATION_TEXT,
      CONSENT_SUBMIT_LABEL,
      CONSENT_SIGNING_HINT,
    ].join("\n");

    expect(allText).not.toContain("一、给技术");
    expect(allText).not.toContain("三、研究方备注");
    expect(allText).not.toContain("主试声明");
  });
});
