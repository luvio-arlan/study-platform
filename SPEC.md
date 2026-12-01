# 远程施测平台技术规范（研究二 · 深圳大学心理系硕士研究课题）

## 1. 架构与工程约束
- Next.js 16 (App Router, standalone output) + React 19 + Prisma 6 + PostgreSQL + BoardUI (Tailwind v4 + React Aria + @remixicon/react)。
- 严格遵循 BoardUI 设计规范：仅使用语义 Token（如 `text-text-primary`、`bg-background-primary-default`、`border-border-button-default` 等），禁止 raw palette class（如 `text-gray-500`, `bg-white`）与硬编码 hex/oklch；使用复合排版类（`text-title-2-medium`, `text-headline-medium`, `text-body-regular`, `text-caption-1-medium` 等）；用 `cx()` 合并 class；图标来自 `@remixicon/react`。
- 所有 JSON API 响应均带 `Cache-Control: no-store, no-cache, must-revalidate`。
- 所有时间戳均由服务器生成并存储（UTC 存储，展示与导出统一格式化为 `Asia/Shanghai` 精确到秒 `YYYY-MM-DD HH:mm:ss`，同时保留 ISO8601 `+08:00`）。
- 严格分层：
  - `src/domain/`: 纯领域逻辑（题库常量、计分函数、状态机与顺序锁定规则、时序异常计算、CSV/JSON 导出序列化器），零 Next/Prisma 导入，100% 单元测试覆盖。
  - `src/server/`: Prisma 单例 (`db.ts`)、认证与单活会话锁 (`auth.ts`)、HTTP 工具 (`http.ts`)、配置与仓库 (`study-service.ts`)。
  - `src/app/api/`: Zod 校验的 REST API（全部服务端校验锁定规则，严禁仅靠前端置灰）。
  - `src/components/study/` & `src/components/admin/` & `src/app/`: BoardUI 界面。

## 2. 总体流程与服务端顺序锁定（核心）
被试路径严格线性推进，服务端每次 GET 问卷/干预页 与 POST 提交均校验当前允许的步骤，越权直接返回 `403`：
1. 输入编号进入平台 → 进度页（`/progress`）
2. 基线测量（`BASELINE`，31 题）→ 提交后解锁本批次配置的「第 1 个应做节次」
3. 每个配置节次（由批次决定，预实验为 `[1, 2, 5, 8]`，正式研究为 `[1, 2, 3, 4, 5, 6, 7, 8]`）固定三步：
   - 节前测量（`SESSION_PRE`，26 题）→ 提交后解锁本节干预
   - 干预步骤（`INTERVENTION`）→ 点击「我已完成」后记录时间并解锁本节节后测量
   - 节后测量（`SESSION_POST`，26 题）→ 提交后本节完成，解锁下一配置节次（若为最后一个配置节次，则解锁后测）
4. 后测（`POST_TEST`，31 题，与基线相同）
5. 随访测量（`FOLLOW_UP`，31 题，与基线相同）：预留节点，置于后测之后，仅当后测已完成且当前时间 >= 批次配置的 `followUpOpenAt`（且 `followUpOpenAt` 非空）时解锁。

**作废重填自洽原则**：
- 任何已提交的问卷不可修改；管理端可对任意问卷或干预记录执行「作废」（`isVoided = true`，记录 `voidReason` 与 `voidedAt`，绝不物理删除，导出时完整保留并标明）。
- 服务端状态机始终只基于 **未作废（`isVoided = false`）** 的记录计算当前已完成的步骤与下一步解锁状态，因此作废某步后该步自动重新开放重填。

## 3. 编号规则、单活并发锁与管理端认证
- 编号规则：组别前缀 + 编号（如 `G1-001`、`G2-001`、`G3-001`，预实验如 `G1-P01`、`G2-P01`、`G3-P01`），仅管理端批量开通，不开放自助注册。
- 被试免密登录：凭编号进入，校验 `isActive === true`。
- **单活互斥并发锁**：
  - 数据库 `Participant` 记录 `activeSessionToken` 与 `activeSessionLastSeenAt`。
  - 若已有 `activeSessionToken` 且距 `activeSessionLastSeenAt` <= 30 分钟，且不是当前浏览器 Cookie 持有的 token，则新登录请求返回 `409 Conflict`（「该编号正在其他设备登录使用中，如需切换设备请联系主试在管理端释放会话」）。
  - 每次被试有效请求刷新 `activeSessionLastSeenAt`；主动点击「退出登录」立即清空 `activeSessionToken`；管理端提供一键「释放会话」按钮。
- 管理端认证：独立入口 `/admin/login`，通过 `ADMIN_PASSCODE` 验证，签发独立 HMAC-SHA256 HttpOnly Cookie，与被试 Cookie 隔离。

## 4. 干预步骤、组别配置与时序异常
- 管理端可配置（存入 `PlatformConfig` 表，不写死代码）：
  - `group1Url`: 默认 `https://theraissist.art:6006/#/login`
  - `group2Url`: 默认 `https://qing.echoxai.net/login`
  - `anomalyThresholdMinutes`: 默认 `10`
  - `anomalyMode`: `"TRANSITION_GAPS"`（默认）或 `"LITERAL_DOC"`
  - `group3MinWaitSeconds`: 默认 `0`（方便测试验收；正式实验可设为 `1200` 即 20 分钟）
- 组别呈现：
  - 组 1（`G1`）：跳转按钮上方原文显示提示：
    `请在新打开的页面登录 TherAIssist，按主试指导完成本次绘画与对话。注意：①图形要涂实心，不要只画轮廓；②生成图满意后先点下载保存；③结束后退出登录，再回到本页点『我已完成』。`
    按钮新窗口打开 `group1Url`，需先点击打开外部链接后「我已完成」按钮才可用，点击时弹二次确认框。
  - 组 2（`G2`）：按钮新窗口打开 `group2Url`（倾心平台），需先点击打开外部链接后「我已完成」按钮才可用，点击时弹二次确认框。
  - 组 3（`G3`）：不跳转，平台内等待页，提示「请安静休息约 20 分钟，到时点击『我已完成』」，展示 20 分钟参考计时器；若 `group3MinWaitSeconds > 0` 则需等待满该秒数（服务端同样校验 `enteredAt` 距今 >= `group3MinWaitSeconds`），点击时弹二次确认框。
- 精确时间记录与异常判定：
  - 每份问卷记录服务器端 `openedAt`（首次合法打开该步骤草稿/页面时间）与 `submittedAt`（提交时间）。
  - 每次干预记录服务器端 `enteredAt`（进入干预页时间）、`externalClickedAt`（组 1/2 点击跳转链接时间，可选）、`completedAt`（点击「我已完成」时间）。
  - 计算并导出以下时长（秒）：
    1. `preSubmitToInterventionEnterSec` = `intervention.enteredAt - pre.submittedAt`
    2. `interventionDurationSec` = `intervention.completedAt - intervention.enteredAt`
    3. `preSubmitToInterventionCompleteSec` = `intervention.completedAt - pre.submittedAt`
    4. `interventionCompleteToPostOpenSec` = `post.openedAt - intervention.completedAt`
  - 时序异常标红判定（阈值 `T = anomalyThresholdMinutes * 60`）：
    - `TRANSITION_GAPS`（默认）：`preSubmitToInterventionEnterSec > T` OR `interventionCompleteToPostOpenSec > T`
    - `LITERAL_DOC`：`preSubmitToInterventionCompleteSec > T` OR `interventionCompleteToPostOpenSec > T`

## 5. 正式 8 节主题与批次配置
固定 8 节主题映射：
1. 画云朵
2. 画安全岛
3. 树木画
4. 画情绪景观
5. 爬山图
6. 画出理想的情绪调节方式
7. 桥画／路画
8. 理想的一天

默认预置两个批次（`Batch` 表，管理端可编辑/新增）：
- 预实验批次（code: `PILOT`, name: `预实验批次`, sessionOrder: `[1, 2, 5, 8]`, isDefault: true）
- 正式研究批次（code: `FORMAL`, name: `正式研究批次`, sessionOrder: `[1, 2, 3, 4, 5, 6, 7, 8]`, isDefault: false）

## 6. 测量内容（全部题面与计分，逐字照录，严禁改动一字一标点）

### 6.1 基线 / 后测 / 随访问卷（31 题）

#### 第一部分 · 关于自己的看法（SCC-12）
指导语：`以下句子描述了人们对自己一般的看法。请根据您一般情况下的实际情况，判断每句话与您的符合程度。`
选项：`1＝非常不同意`、`2＝比较不同意`、`3＝不确定`、`4＝比较同意`、`5＝非常同意`
题面：
1. `我对自己的看法常常会矛盾`
2. `我对自己的看法可能今天是一种，明天又是另一种`
3. `我会花很多时间思考自己到底是个怎么样的人`
4. `有时我会觉得自己所表现出来的并不是真的我`
5. `当回想过去时，我不是非常确定自己是什么样的人`
6. `我很少觉得自己的人格面会相互冲突`
7. `有时候我觉得我对别人的了解多于对自己的了解`
8. `我对自己的信念常常都在改变`
9. `如果有人要我描述自己的个性，我可能每次讲的都不一样`
10. `即使我想跟别人讲我是个什么样的人，我觉得自己也很难说清楚`
11. `一般来说我对于自己是个什么样的人有很清楚的认识`
12. `要我决定事情通常很难，因为我不太知道自己究竟想要什么`
计分：第 6、11 题正向计分（`v`），其余 10 题反向计分（`6 - v`）；总分 `sccTotal` 范围 12–60。

#### 第二部分 · 过去一个月的感受（PSS-10）
指导语：`以下问题询问您在过去一个月中的感受和想法。请根据您过去一个月的实际情况，选择每个问题发生的频率。`
统一题干说明：`在过去一个月里，你有多经常……`
选项：`1＝从不`、`2＝偶尔`、`3＝有时`、`4＝经常`、`5＝非常频繁`
题面：
1. `因一些意外发生的事情而感到心烦意乱？`
2. `感到无法控制生活中重要的事情？`
3. `感到紧张或“有压力”？`
4. `对处理个人问题的能力感到自信？`
5. `感到事情正按照你的意愿发展？`
6. `发现自己无法应付所有必须做的事情？`
7. `能够控制生活中的烦恼？`
8. `感到自己掌控着局面？`
9. `因一些无法控制的事情而生气？`
10. `感到困难堆积如山，无法克服？`
计分：原值 1–5 先映射为 0–4（`m = v - 1`）；第 4、5、7、8 题反向计分（`4 - m`），其余正向（`m`）；总分 `pssTotal` 范围 0–40。

#### 第三部分 · 工作中的感受（UWES-9）
指导语：`以下句子描述了人们在工作中的感受。请根据您在工作中的实际感受，选择每种情况发生的频率。`
选项：`1＝从不`、`2＝几乎从不（一年几次或更少）`、`3＝很少（一月几次或更少）`、`4＝有时（一月几次）`、`5＝经常（一周一次）`、`6＝很经常（一周几次）`、`7＝总是（每天）`
题面：
1. `工作时，我感到精力充沛。`
2. `工作中，我感到强壮有力、干劲十足。`
3. `早晨起床时，我想要去上班。`
4. `我对自己的工作充满热情。`
5. `我的工作激励着我。`
6. `我为自己所做的工作感到自豪。`
7. `专注工作时，我感到快乐。`
8. `我沉浸于自己的工作之中。`
9. `工作时我会全神贯注、忘乎所以。`
计分：按 0–6 计分（`v - 1`）；总分 `uwesTotal` 范围 0–54，均分 `uwesMean = Number((uwesTotal / 9).toFixed(4))`。

### 6.2 节前 / 节后问卷（26 题）

#### 第一部分 · 此刻的感受（PANAS-20）
指导语：`请阅读每一个词语，并根据你现在的实际情况选择一个最合适的选项。`
选项：`1＝几乎没有`、`2＝比较少`、`3＝中等程度`、`4＝比较多`、`5＝极其多`
题面：
1. `感兴趣的`
2. `心烦的`
3. `精神活力高的`
4. `心神不宁的`
5. `劲头十足的`
6. `内疚的`
7. `恐惧的`
8. `敌意的`
9. `热情的`
10. `自豪的`
11. `易怒的`
12. `警觉性高的`
13. `害羞的`
14. `备受鼓舞的`
15. `紧张的`
16. `意志坚定的`
17. `注意力集中的`
18. `坐立不安的`
19. `有活力的`
20. `害怕的`
计分：`panasPA` = 第 1, 3, 5, 9, 10, 12, 14, 16, 17, 19 题原值之和（10–50）；`panasNA` = 第 2, 4, 6, 7, 8, 11, 13, 15, 18, 20 题原值之和（10–50）。

#### 第二部分 · 此刻的压力与焦虑（VAS，2 题）
指导语：`请在 0–100 之间给出数字：0 表示完全没有，100 表示极其强烈。`
题面：
1. `您此刻感受到的压力程度`（数字填空，仅接受 0–100 整数，超出范围或小数拦截）
2. `您此刻感受到的焦虑程度`（数字填空，仅接受 0–100 整数，超出范围或小数拦截）
计分：原值记录 `vasStress`、`vasAnxiety`。

#### 第三部分 · 此刻对自己的感受（State SCC-4）
指导语：`下面是一些关于自己的描述。请根据你此时此刻对自己的感受，判断每句话与你现在的符合程度。`
选项：`1＝非常不同意`、`2＝比较不同意`、`3＝不确定`、`4＝比较同意`、`5＝非常同意`
题面：
1. `我对自己的看法常常会矛盾`
2. `有时我会觉得自己所表现出来的并不是真的我`
3. `我对自己的信念常常都在改变`
4. `如果有人要我描述自己的个性，我可能每次讲的都不一样`
计分：4 题均反向计分（`6 - v`）；总分 `stateSccTotal` 范围 4–20。

## 7. 导出字段要求
管理端提供以下导出：
- **汇总 CSV**（UTF-8 BOM，每名被试一行：编号、组别、批次、状态、基线时间与三项得分、各配置节次节前/干预/节后时间与得分及间隔秒数与是否超时标记、后测时间与得分、随访时间与得分）
- **提交明细 CSV**（UTF-8 BOM，每次问卷提交/干预记录一行：含作废记录与 `isVoided`/`voidReason`/`voidedAt`、打开时间、提交时间、完整逐题原始作答列、自动计分列）
- **完整 JSON**（包含平台配置快照、批次、全部被试、全部有效及作废的问卷与干预记录、原始作答、得分与时序计算结果）
