"use client";

import { useState } from "react";
import {
  RiAlertFill,
  RiCheckboxCircleFill,
  RiDeleteBin6Line,
  RiLogoutCircleRLine,
  RiRefreshLine,
  RiTimeLine,
} from "@remixicon/react";
import { Chip } from "@/components/base/badges/chip";
import { StatusDot } from "@/components/base/badges/status-dot";
import { Button } from "@/components/base/buttons/button";
import { Divider } from "@/components/base/divider/divider";
import { Input } from "@/components/base/input/input";
import { AlertDialog, Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { toast } from "@/components/base/toast/toast";
import {
  OVERALL_STATUS_DOT_COLOR,
  canDeleteParticipant,
  formatSecondsShort,
  normalizeSessionTiming,
  parseAdminScores,
  type AdminInterventionRecord,
  type AdminParticipantRow,
  type AdminSubmissionRecord,
} from "@/components/admin/types";
import { GroupBadge } from "@/components/study/group-badge";
import { OVERALL_STATUS_META } from "@/components/study/types";
import { getSessionTheme } from "@/domain/scales";
import { formatShanghaiTime, getStepLabel } from "@/domain/state-machine";
import { cx } from "@/utils/cx";

interface VoidTarget {
  targetType: "QUESTIONNAIRE" | "INTERVENTION";
  recordId: string;
  label: string;
}

const SCORE_LABELS: Record<string, string> = {
  sccTotal: "SCC-12",
  pssTotal: "PSS-10",
  uwesTotal: "UWES-9总",
  uwesMean: "UWES-9均",
  panasPA: "PANAS-PA",
  panasNA: "PANAS-NA",
  vasStress: "压力VAS",
  vasAnxiety: "焦虑VAS",
  stateSccTotal: "State SCC-4",
};

function formatScoreEntries(
  scores: Record<string, number> | null | undefined,
  scoresJson: string | Record<string, number> | null | undefined,
) {
  const parsed = parseAdminScores(scores, scoresJson);
  if (!parsed) return [];
  return Object.entries(parsed)
    .filter(([, val]) => typeof val === "number")
    .map(([key, value]) => ({ key, label: SCORE_LABELS[key] ?? key, value }));
}

function resolveTime(shanghai: string | null | undefined, raw: string | null | undefined): string {
  return shanghai || (raw ? formatShanghaiTime(raw) : "—");
}

export function ParticipantDetailModal({
  participant,
  isOpen,
  onOpenChange,
  onReleaseSession,
  onVoidSuccess,
  onDeleteParticipant,
  onUnauthorized,
}: {
  participant: AdminParticipantRow | null;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onReleaseSession: (participantId: string, code: string) => Promise<void>;
  onVoidSuccess: () => Promise<void>;
  onDeleteParticipant?: (participantId: string, code: string) => Promise<boolean>;
  onUnauthorized: () => void;
}) {
  const [voidTarget, setVoidTarget] = useState<VoidTarget | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [releasing, setReleasing] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const handleConfirmVoid = async () => {
    if (!voidTarget) return;
    const trimmed = voidReason.trim();
    if (!trimmed) {
      toast.error("请填写作废原因", { description: "作废记录需保留审计原因，以便后续数据复核。" });
      throw new Error("missing reason");
    }
    const res = await fetch("/api/admin/void", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ targetType: voidTarget.targetType, recordId: voidTarget.recordId, reason: trimmed }),
    });
    const payload = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.status === 401) {
      toast.error("登录会话已过期", { description: "请重新登录主试管理端。" });
      onUnauthorized();
      throw new Error("unauthorized");
    }
    if (!res.ok) {
      toast.error("作废失败", { description: payload.error || "请稍后重试。" });
      throw new Error(payload.error || "void failed");
    }
    toast.success("已作废并重新开放该步骤", { description: `${voidTarget.label}已标记为作废，历史记录已保留。` });
    setVoidTarget(null);
    setVoidReason("");
    await onVoidSuccess();
  };

  if (!participant) return null;

  const statusMeta = OVERALL_STATUS_META[participant.progress.overallStatus];
  const statusDotColor = OVERALL_STATUS_DOT_COLOR[participant.progress.overallStatus];
  const canDelete = canDeleteParticipant(participant) && Boolean(onDeleteParticipant);
  const isGroup3 = participant.group === "G3";

  const sortedSubmissions: AdminSubmissionRecord[] = [...participant.submissions].sort(
    (a, b) => new Date(b.openedAt).getTime() - new Date(a.openedAt).getTime(),
  );
  const sortedInterventions: AdminInterventionRecord[] = [...participant.interventions].sort(
    (a, b) => new Date(b.enteredAt).getTime() - new Date(a.enteredAt).getTime(),
  );

  return (
    <>
      <Modal size="xl" isOpen={isOpen} onOpenChange={onOpenChange} className="max-h-[90vh]">
        {({ close }) => (
          <>
            <ModalHeader
              title={
                <span className="flex flex-wrap items-center gap-2 text-title-3-semibold text-text-primary">
                  <span className="tabular-nums">{participant.code}</span>
                  <GroupBadge group={participant.group} size="sm" />
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-separator-border bg-background-secondary-default px-2.5 py-0.5 text-caption-1-medium text-text-primary">
                    <StatusDot color={statusDotColor} />
                    {statusMeta.label}
                  </span>
                  {!participant.isActive ? <Chip variant="caption" color="rose">已停用</Chip> : null}
                </span>
              }
              description={
                isGroup3
                  ? `${participant.batchName}（${participant.batchCode}） · 仅前后测与随访（${participant.progress.completedTotalSteps}/${participant.progress.totalSteps} 份问卷）`
                  : `${participant.batchName}（${participant.batchCode}） · 主流程 ${participant.progress.completedCoreSteps}/${participant.progress.totalCoreSteps} 步`
              }
              closeLabel="关闭详情"
            />

            <ModalBody className="space-y-5 py-2">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-separator-border bg-background-secondary-default px-4 py-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-body-medium font-semibold text-text-primary">
                    <StatusDot color={participant.hasActiveSession ? "green" : "neutral"} />
                    <span>{participant.hasActiveSession ? "当前会话活跃在线" : "当前无活跃会话"}</span>
                  </div>
                  <p className="text-caption-1-regular text-text-secondary tabular-nums">
                    最近心跳：{participant.activeSessionLastSeenShanghai || resolveTime(null, participant.activeSessionLastSeenAt)}
                  </p>
                </div>
                {participant.hasActiveSession ? (
                  <Button
                    variant="secondary"
                    size="small"
                    leadingIcon={RiLogoutCircleRLine}
                    disabled={releasing}
                    onClick={async () => {
                      setReleasing(true);
                      try { await onReleaseSession(participant.id, participant.code); }
                      finally { setReleasing(false); }
                    }}
                  >
                    {releasing ? "释放中…" : "释放会话"}
                  </Button>
                ) : null}
              </div>

              {isGroup3 ? (
                <div className="rounded-2xl border border-separator-border bg-background-secondary-default/55 px-4 py-3.5 text-body-2-regular leading-relaxed text-text-secondary">
                  组 3 为前后测对照组，仅完成基线、后测（结束问卷）与随访问卷，不含节次干预与节次时序记录，无节次记录属正常情况。
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-headline-semibold text-text-primary">节次时序核查</h3>
                    <span className="text-caption-1-medium text-text-secondary tabular-nums">{participant.sessionTimings.length} 节</span>
                  </div>
                  {participant.sessionTimings.length === 0 ? (
                    <p className="rounded-2xl border border-separator-border bg-background-secondary-default/50 px-4 py-3 text-body-regular text-text-secondary">
                      当前批次尚无节次时序记录。
                    </p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {participant.sessionTimings.map((entry) => {
                        const t = normalizeSessionTiming(entry);
                        const theme = entry.theme ?? getSessionTheme(t.sessionNumber);
                        return (
                          <div
                            key={t.sessionNumber}
                            className={cx(
                              "rounded-2xl border p-4",
                              t.isAnomaly
                                ? "border-border-error-default bg-background-tertiary-error/45"
                                : "border-separator-border bg-background-primary-default",
                            )}
                          >
                            <div className="mb-2.5 flex items-center justify-between gap-2">
                              <p className="text-body-medium font-semibold text-text-primary">第 {t.sessionNumber} 节 · {theme}</p>
                              {t.isAnomaly ? (
                                <Chip variant="caption" color="rose" className="gap-1">
                                  <RiAlertFill className="size-3" aria-hidden />时序异常
                                </Chip>
                              ) : (
                                <span className="text-caption-1-regular text-text-tertiary">正常</span>
                              )}
                            </div>
                            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-caption-1-regular">
                              <div>
                                <dt className="text-text-tertiary">节前提交→进干预</dt>
                                <dd className={cx("tabular-nums", t.isPreToInterventionAnomaly ? "text-caption-1-semibold text-text-error-primary" : "text-text-primary")}>
                                  {formatSecondsShort(t.preSubmitToInterventionEnterSec)}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-text-tertiary">干预持续</dt>
                                <dd className="text-text-primary tabular-nums">{formatSecondsShort(t.interventionDurationSec)}</dd>
                              </div>
                              <div>
                                <dt className="text-text-tertiary">节前提交→干预完</dt>
                                <dd className="text-text-primary tabular-nums">{formatSecondsShort(t.preSubmitToInterventionCompleteSec)}</dd>
                              </div>
                              <div>
                                <dt className="text-text-tertiary">干预完→节后打开</dt>
                                <dd className={cx("tabular-nums", t.isInterventionToPostAnomaly ? "text-caption-1-semibold text-text-error-primary" : "text-text-primary")}>
                                  {formatSecondsShort(t.interventionCompleteToPostOpenSec)}
                                </dd>
                              </div>
                            </dl>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <Divider />

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-headline-semibold text-text-primary">问卷记录（含已作废）</h3>
                  <span className="text-caption-1-medium text-text-secondary tabular-nums">共 {sortedSubmissions.length} 条</span>
                </div>
                {sortedSubmissions.length === 0 ? (
                  <p className="rounded-2xl border border-separator-border bg-background-secondary-default/50 px-4 py-3 text-body-regular text-text-secondary">
                    暂无问卷记录。
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {sortedSubmissions.map((sub) => {
                      const label = getStepLabel(sub.stepType, sub.sessionNumber);
                      const scoreEntries = formatScoreEntries(sub.scores, sub.scoresJson);
                      return (
                        <div key={sub.id} className={cx("rounded-2xl border border-separator-border p-4", sub.isVoided ? "bg-background-secondary-default/65 opacity-80" : "bg-background-primary-default")}>
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-body-medium font-semibold text-text-primary">{label}</p>
                                {sub.isVoided ? (
                                  <Chip variant="caption" color="rose">已作废</Chip>
                                ) : sub.submittedAt ? (
                                  <Chip variant="caption" color="lime" className="gap-1">
                                    <RiCheckboxCircleFill className="size-3" aria-hidden />已提交
                                  </Chip>
                                ) : (
                                  <Chip variant="caption" color="soft">已打开未提交</Chip>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption-1-regular text-text-secondary tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <RiTimeLine className="size-3.5" aria-hidden />
                                  打开：{resolveTime(sub.openedAtShanghai, sub.openedAt)}
                                </span>
                                <span>提交：{resolveTime(sub.submittedAtShanghai, sub.submittedAt)}</span>
                              </div>
                              {scoreEntries.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                  {scoreEntries.map((item) => (
                                    <span key={item.key} className="inline-flex items-center rounded-md border border-separator-border bg-background-secondary-default px-2 py-0.5 text-caption-1-medium text-text-primary tabular-nums">
                                      {item.label}: {item.value}
                                    </span>
                                  ))}
                                </div>
                              ) : null}
                              {sub.isVoided ? (
                                <p className="text-caption-1-medium text-text-error-primary">
                                  作废原因：{sub.voidReason || "—"}（{resolveTime(sub.voidedAtShanghai, sub.voidedAt)}）
                                </p>
                              ) : null}
                            </div>
                            {!sub.isVoided ? (
                              <Button variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={() => { setVoidTarget({ targetType: "QUESTIONNAIRE", recordId: sub.id, label }); setVoidReason(""); }}>
                                作废重填
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {!isGroup3 || sortedInterventions.length > 0 ? (
                <>
                  <Divider />

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-headline-semibold text-text-primary">
                        {isGroup3 ? "历史干预记录（存档）" : "干预记录（含已作废）"}
                      </h3>
                      <span className="text-caption-1-medium text-text-secondary tabular-nums">共 {sortedInterventions.length} 条</span>
                    </div>
                    {sortedInterventions.length === 0 ? (
                      <p className="rounded-2xl border border-separator-border bg-background-secondary-default/50 px-4 py-3 text-body-regular text-text-secondary">
                        暂无干预环节记录。
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {sortedInterventions.map((item) => {
                          const label = getStepLabel("INTERVENTION", item.sessionNumber);
                          return (
                            <div key={item.id} className={cx("rounded-2xl border border-separator-border p-4", item.isVoided ? "bg-background-secondary-default/65 opacity-80" : "bg-background-primary-default")}>
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-body-medium font-semibold text-text-primary">{label}</p>
                                    {item.isVoided ? (
                                      <Chip variant="caption" color="rose">已作废</Chip>
                                    ) : item.completedAt ? (
                                      <Chip variant="caption" color="lime">已完成</Chip>
                                    ) : (
                                      <Chip variant="caption" color="soft">进行中</Chip>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption-1-regular text-text-secondary tabular-nums">
                                    <span>进入：{resolveTime(item.enteredAtShanghai, item.enteredAt)}</span>
                                    <span>外链点击：{resolveTime(item.externalClickedAtShanghai, item.externalClickedAt)}</span>
                                    <span>完成：{resolveTime(item.completedAtShanghai, item.completedAt)}</span>
                                  </div>
                                  {item.isVoided ? (
                                    <p className="text-caption-1-medium text-text-error-primary">
                                      作废原因：{item.voidReason || "—"}（{resolveTime(item.voidedAtShanghai, item.voidedAt)}）
                                    </p>
                                  ) : null}
                                </div>
                                {!item.isVoided ? (
                                  <Button variant="secondary" size="small" leadingIcon={RiRefreshLine} onClick={() => { setVoidTarget({ targetType: "INTERVENTION", recordId: item.id, label }); setVoidReason(""); }}>
                                    作废重填
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </ModalBody>

            <ModalFooter>
              {canDelete ? (
                <Button variant="danger" leadingIcon={RiDeleteBin6Line} onClick={() => setDeleteDialogOpen(true)} className="sm:me-auto">
                  删除该编号
                </Button>
              ) : null}
              <Button variant="secondary" onClick={close}>关闭窗口</Button>
            </ModalFooter>
          </>
        )}
      </Modal>

      <AlertDialog
        isOpen={Boolean(voidTarget)}
        onOpenChange={(open) => { if (!open) { setVoidTarget(null); setVoidReason(""); } }}
        variant="danger"
        title={`作废并重开「${voidTarget?.label ?? ""}」？`}
        description="作废记录不会被物理删除，将在导出数据中保留并标注作废原因，同时被试端自动重新开放该步骤。"
        cancelLabel="取消"
        confirmLabel="确认作废"
        pendingLabel="处理中…"
        isConfirmDisabled={voidReason.trim().length === 0}
        onConfirm={handleConfirmVoid}
      >
        <div className="pt-2">
          <Input label="作废原因（必填）" size="small" placeholder="例如：误触提前提交、网络异常需重填…" value={voidReason} onChange={setVoidReason} isRequired autoFocus />
        </div>
      </AlertDialog>

      <AlertDialog
        isOpen={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        variant="danger"
        title={`删除未使用编号「${participant.code}」？`}
        description="该编号尚无任何施测或干预记录，删除后将从系统中彻底移除，此操作不可撤销。"
        cancelLabel="取消"
        confirmLabel="确认删除"
        pendingLabel="删除中…"
        onConfirm={async () => {
          if (!onDeleteParticipant) return;
          const ok = await onDeleteParticipant(participant.id, participant.code);
          if (!ok) throw new Error("delete failed");
          setDeleteDialogOpen(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
