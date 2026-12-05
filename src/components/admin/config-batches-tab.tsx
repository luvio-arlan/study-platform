"use client";

import { useEffect, useRef, useState } from "react";
import {
  RiAddLine,
  RiCalendarEventLine,
  RiCheckLine,
  RiSave3Line,
  RiSettings3Line,
} from "@remixicon/react";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { Modal, ModalBody, ModalFooter, ModalHeader } from "@/components/base/modal/modal";
import { Select, SelectItem } from "@/components/base/select/select";
import { toast } from "@/components/base/toast/toast";
import {
  isoToShanghaiDatetimeLocal,
  shanghaiDatetimeLocalToIso,
  type AdminBatchRecord,
  type AdminPlatformConfig,
} from "@/components/admin/types";
import { ALL_SESSION_NUMBERS, SESSION_THEMES } from "@/domain/scales";
import type { AnomalyMode } from "@/domain/state-machine";
import { cx } from "@/utils/cx";

interface BatchDraft {
  name: string;
  sessionOrder: number[];
  followUpLocal: string;
  group3PostTestLocal: string;
  isDefault: boolean;
  requireOnlineConsent: boolean;
  dailyUnlockEnabled: boolean;
}

interface ConfigBatchesTabProps {
  config: AdminPlatformConfig;
  batches: AdminBatchRecord[];
  onRefresh: () => Promise<void>;
  onUnauthorized: () => void;
}

const DATETIME_INPUT_CLASS = cx(
  "h-9 flex-1 rounded-2lg border border-border-button-default bg-background-primary-default px-3 text-body-regular text-text-primary shadow-2xs outline-none transition-[border-color,box-shadow] duration-150",
  "hover:border-border-button-hover focus:border-border-button-active focus:ring-2 focus:ring-border-focus-ring/15",
);

function sameNumberList(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function toggleSessionInList(current: number[], sessionNum: number): number[] {
  return current.includes(sessionNum)
    ? current.filter((n) => n !== sessionNum)
    : [...current, sessionNum].sort((a, b) => a - b);
}

function buildDraft(b: AdminBatchRecord): BatchDraft {
  return {
    name: b.name,
    sessionOrder: [...b.sessionOrder],
    followUpLocal: isoToShanghaiDatetimeLocal(b.followUpOpenAt),
    group3PostTestLocal: isoToShanghaiDatetimeLocal(b.group3PostTestOpenAt),
    isDefault: b.isDefault,
    requireOnlineConsent: b.requireOnlineConsent,
    dailyUnlockEnabled: b.dailyUnlockEnabled,
  };
}

function isDraftDirty(draft: BatchDraft, b: AdminBatchRecord): boolean {
  return (
    draft.name.trim() !== b.name ||
    !sameNumberList(draft.sessionOrder, b.sessionOrder) ||
    draft.followUpLocal !== isoToShanghaiDatetimeLocal(b.followUpOpenAt) ||
    draft.group3PostTestLocal !== isoToShanghaiDatetimeLocal(b.group3PostTestOpenAt) ||
    draft.isDefault !== b.isDefault ||
    draft.requireOnlineConsent !== b.requireOnlineConsent ||
    draft.dailyUnlockEnabled !== b.dailyUnlockEnabled
  );
}

function SessionToggleGrid({
  selected,
  onToggle,
}: {
  selected: number[];
  onToggle: (sessionNumber: number) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {ALL_SESSION_NUMBERS.map((sn) => {
        const active = selected.includes(sn);
        return (
          <button
            key={sn}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(sn)}
            className={cx(
              "flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
              active
                ? "border-accent-border-strong bg-accent-surface text-text-primary"
                : "border-separator-border bg-background-primary-default text-text-secondary hover:bg-background-secondary-hover",
            )}
          >
            <div className="min-w-0">
              <p className={cx("text-caption-1-semibold tabular-nums", active ? "text-accent-text" : "text-text-tertiary")}>
                第 {sn} 节
              </p>
              <p className="truncate text-body-2-medium text-text-primary">{SESSION_THEMES[sn]}</p>
            </div>
            <span
              aria-hidden
              className={cx(
                "flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                active
                  ? "border-accent-text bg-accent-text text-accent-foreground"
                  : "border-border-button-default bg-background-primary-default text-transparent",
              )}
            >
              <RiCheckLine className="size-3.5" />
            </span>
          </button>
        );
      })}
    </div>
  );
}

function getGroup3PostTestStatus(localValue: string): {
  label: string;
  color: "lime" | "blue" | "neutral";
} {
  const iso = shanghaiDatetimeLocalToIso(localValue);
  if (!iso) return { label: "未开放", color: "neutral" };
  return new Date(iso).getTime() <= Date.now()
    ? { label: "已开放", color: "lime" }
    : { label: "定时开放", color: "blue" };
}

export function ConfigBatchesTab({ config, batches, onRefresh, onUnauthorized }: ConfigBatchesTabProps) {
  const [group1Url, setGroup1Url] = useState(config.group1Url);
  const [group2Url, setGroup2Url] = useState(config.group2Url);
  const [anomalyThresholdMinutes, setAnomalyThresholdMinutes] = useState(String(config.anomalyThresholdMinutes));
  const [anomalyMode, setAnomalyMode] = useState<AnomalyMode>(config.anomalyMode);
  const [savingConfig, setSavingConfig] = useState(false);

  const [batchDrafts, setBatchDrafts] = useState<Record<string, BatchDraft>>(() =>
    Object.fromEntries(batches.map((b) => [b.id, buildDraft(b)])),
  );
  const [savingBatchId, setSavingBatchId] = useState<string | null>(null);

  const configBaselineRef = useRef<AdminPlatformConfig>(config);
  const batchBaselineRef = useRef<Record<string, AdminBatchRecord>>(
    Object.fromEntries(batches.map((b) => [b.id, b])),
  );

  // Adopt refreshed server values for fields the user has not edited, so saving
  // one batch/config never wipes unsaved drafts elsewhere.
  useEffect(() => {
    const prev = configBaselineRef.current;
    configBaselineRef.current = config;
    setGroup1Url((cur) => (cur.trim() === prev.group1Url ? config.group1Url : cur));
    setGroup2Url((cur) => (cur.trim() === prev.group2Url ? config.group2Url : cur));
    setAnomalyThresholdMinutes((cur) =>
      cur.trim() === String(prev.anomalyThresholdMinutes)
        ? String(config.anomalyThresholdMinutes)
        : cur,
    );
    setAnomalyMode((cur) => (cur === prev.anomalyMode ? config.anomalyMode : cur));
  }, [config]);

  useEffect(() => {
    const prevByBatch = batchBaselineRef.current;
    batchBaselineRef.current = Object.fromEntries(batches.map((b) => [b.id, b]));
    setBatchDrafts((cur) => {
      const next: Record<string, BatchDraft> = {};
      for (const b of batches) {
        const draft = cur[b.id];
        const prev = prevByBatch[b.id];
        if (!draft || (prev && !isDraftDirty(draft, prev))) {
          next[b.id] = buildDraft(b);
        } else {
          next[b.id] = draft;
        }
      }
      return next;
    });
  }, [batches]);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newSessions, setNewSessions] = useState<number[]>([1, 2, 3, 4, 5, 6, 7, 8]);
  const [newFollowUpLocal, setNewFollowUpLocal] = useState("");
  const [newGroup3PostTestLocal, setNewGroup3PostTestLocal] = useState("");
  const [newRequireOnlineConsent, setNewRequireOnlineConsent] = useState(true);
  const [newDailyUnlockEnabled, setNewDailyUnlockEnabled] = useState(true);
  const [creatingBatch, setCreatingBatch] = useState(false);

  const isConfigDirty =
    group1Url.trim() !== config.group1Url ||
    group2Url.trim() !== config.group2Url ||
    anomalyThresholdMinutes.trim() !== String(config.anomalyThresholdMinutes) ||
    anomalyMode !== config.anomalyMode;

  const resetConfig = () => {
    setGroup1Url(config.group1Url);
    setGroup2Url(config.group2Url);
    setAnomalyThresholdMinutes(String(config.anomalyThresholdMinutes));
    setAnomalyMode(config.anomalyMode);
  };

  const getDraft = (b: AdminBatchRecord) => batchDrafts[b.id] ?? buildDraft(b);

  const updateDraft = (id: string, b: AdminBatchRecord, patch: Partial<BatchDraft>) => {
    setBatchDrafts((prev) => ({ ...prev, [id]: { ...getDraft(b), ...patch } }));
  };

  const handleSaveConfig = async () => {
    const threshold = Number(anomalyThresholdMinutes);
    if (!Number.isFinite(threshold) || threshold <= 0) {
      toast.error("时序异常阈值必须为正数（分钟）");
      return;
    }
    setSavingConfig(true);
    try {
      const res = await fetch("/api/admin/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          group1Url: group1Url.trim(),
          group2Url: group2Url.trim(),
          anomalyThresholdMinutes: threshold,
          anomalyMode,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.status === 401) {
        toast.error("登录会话已过期", { description: "请重新登录主试管理端。" });
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        toast.error("保存平台配置失败", { description: payload.error || "请检查 URL 及参数格式。" });
        return;
      }
      toast.success("平台全局配置已更新");
      await onRefresh();
    } catch {
      toast.error("网络异常，保存失败");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSaveBatch = async (batch: AdminBatchRecord) => {
    const draft = getDraft(batch);
    if (!draft.name.trim()) {
      toast.error("批次名称不能为空");
      return;
    }
    if (draft.sessionOrder.length === 0) {
      toast.error("至少需要选择一个干预节次");
      return;
    }
    setSavingBatchId(batch.id);
    try {
      const res = await fetch(`/api/admin/batches/${batch.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          name: draft.name.trim(),
          sessionOrder: draft.sessionOrder,
          followUpOpenAt: shanghaiDatetimeLocalToIso(draft.followUpLocal),
          group3PostTestOpenAt: shanghaiDatetimeLocalToIso(draft.group3PostTestLocal),
          isDefault: draft.isDefault,
          requireOnlineConsent: draft.requireOnlineConsent,
          dailyUnlockEnabled: draft.dailyUnlockEnabled,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.status === 401) {
        toast.error("登录会话已过期", { description: "请重新登录主试管理端。" });
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        toast.error("保存批次配置失败", { description: payload.error || "请稍后重试。" });
        return;
      }
      toast.success(`已保存批次「${draft.name.trim()}」配置`);
      await onRefresh();
    } catch {
      toast.error("网络异常，保存失败");
    } finally {
      setSavingBatchId(null);
    }
  };

  const handleCreateBatch = async (close: () => void) => {
    if (!newCode.trim() || !newName.trim()) {
      toast.error("请填写新批次的编码与名称");
      return;
    }
    if (newSessions.length === 0) {
      toast.error("新批次至少需要选择一个干预节次");
      return;
    }
    setCreatingBatch(true);
    try {
      const res = await fetch("/api/admin/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          code: newCode.trim().toUpperCase(),
          name: newName.trim(),
          sessionOrder: newSessions,
          followUpOpenAt: shanghaiDatetimeLocalToIso(newFollowUpLocal),
          group3PostTestOpenAt: shanghaiDatetimeLocalToIso(newGroup3PostTestLocal),
          isDefault: false,
          requireOnlineConsent: newRequireOnlineConsent,
          dailyUnlockEnabled: newDailyUnlockEnabled,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.status === 401) {
        toast.error("登录会话已过期", { description: "请重新登录主试管理端。" });
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        toast.error("新增批次失败", { description: payload.error || "批次编码可能已存在或格式有误。" });
        return;
      }
      toast.success(`已创建新批次「${newName.trim()}」`);
      setNewCode("");
      setNewName("");
      setNewSessions([1, 2, 3, 4, 5, 6, 7, 8]);
      setNewFollowUpLocal("");
      setNewGroup3PostTestLocal("");
      setNewRequireOnlineConsent(true);
      setNewDailyUnlockEnabled(true);
      await onRefresh();
      close();
    } catch {
      toast.error("网络异常，创建失败");
    } finally {
      setCreatingBatch(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-2xl border border-separator-border bg-background-primary-default shadow-2xs">
        <div className="flex items-center gap-3 border-b border-separator-border px-6 py-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-separator-border bg-background-secondary-default text-foreground-icon-primary">
            <RiSettings3Line className="size-4" aria-hidden />
          </span>
          <div>
            <h2 className="text-title-3-semibold text-text-primary">平台全局参数</h2>
            <p className="text-body-2-medium text-text-secondary">修改后立即生效，导出数据将同步记录配置快照。</p>
          </div>
        </div>

        <div className="space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="组 1 干预地址（TherAIssist）" size="small" value={group1Url} onChange={setGroup1Url} type="url" placeholder="https://theraissist.art:6006/#/login" />
            <Input label="组 2 干预地址（倾心平台）" size="small" value={group2Url} onChange={setGroup2Url} type="url" placeholder="https://qing.echoxai.net/study" hint="建议使用被试快捷入口 https://qing.echoxai.net/study" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="时序异常阈值（分钟）" size="small" value={anomalyThresholdMinutes} onChange={setAnomalyThresholdMinutes} inputMode="numeric" hint="默认 10 分钟" />
            <Select label="异常判定模式" size="sm" selectedKey={anomalyMode} onSelectionChange={(key) => setAnomalyMode(key as AnomalyMode)}>
              <SelectItem id="TRANSITION_GAPS" textValue="衔接间隔（TRANSITION_GAPS）">衔接间隔（TRANSITION_GAPS）</SelectItem>
              <SelectItem id="LITERAL_DOC" textValue="含干预总时长（LITERAL_DOC）">含干预总时长（LITERAL_DOC）</SelectItem>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-separator-border bg-background-secondary-default/40 px-6 py-3.5">
          <span className="text-caption-1-medium text-text-secondary">{isConfigDirty ? "有未保存修改" : "已同步最新配置"}</span>
          <div className="flex items-center gap-2">
            {isConfigDirty ? (
              <Button variant="secondary" size="small" disabled={savingConfig} onClick={resetConfig}>重置</Button>
            ) : null}
            <Button variant="primary" size="small" leadingIcon={RiSave3Line} disabled={!isConfigDirty || savingConfig} onClick={() => void handleSaveConfig()}>
              {savingConfig ? "保存中…" : "保存全局配置"}
            </Button>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-separator-border bg-background-primary-default shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-separator-border px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-separator-border bg-background-secondary-default text-foreground-icon-primary">
              <RiCalendarEventLine className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="text-title-3-semibold text-text-primary">批次节次与随访时间</h2>
              <p className="text-body-2-medium text-text-secondary">
                按北京时间配置每个批次的干预节次（1–8 节，适用于组 1、组 2）、组 3 后测开放时间及随访开放节点。
              </p>
            </div>
          </div>
          <Button variant="secondary" size="small" leadingIcon={RiAddLine} onClick={() => setCreateModalOpen(true)}>
            新增研究批次
          </Button>
        </div>

        <div className="space-y-4 p-6">
          {batches.map((batch) => {
            const draft = getDraft(batch);
            const dirty = isDraftDirty(draft, batch);
            const isSaving = savingBatchId === batch.id;
            const g3PostTestStatus = getGroup3PostTestStatus(draft.group3PostTestLocal);
            return (
              <div key={batch.id} className="overflow-hidden rounded-2xl border border-separator-border bg-background-primary-default">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-separator-border bg-background-secondary-default/40 px-5 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md border border-separator-border bg-background-primary-default px-2 py-0.5 font-mono text-caption-1-semibold text-text-primary">
                      {batch.code}
                    </span>
                    <h3 className="text-headline-semibold text-text-primary">{batch.name}</h3>
                    {batch.isDefault ? <Chip variant="caption" color="lime">默认批次</Chip> : null}
                  </div>
                  <span className="text-caption-1-medium text-text-secondary tabular-nums">
                    已选 {draft.sessionOrder.length} 节：{draft.sessionOrder.join(" / ") || "无"}
                  </span>
                </div>

                <div className="space-y-4 p-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input label="批次名称" size="small" value={draft.name} onChange={(val) => updateDraft(batch.id, batch, { name: val })} />
                    <div className="flex flex-col gap-1">
                      <label htmlFor={`followup-${batch.id}`} className="text-body-medium text-text-primary">
                        随访开放时间（北京时间，留空不开放）
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id={`followup-${batch.id}`}
                          type="datetime-local"
                          value={draft.followUpLocal}
                          onChange={(e) => updateDraft(batch.id, batch, { followUpLocal: e.target.value })}
                          className={DATETIME_INPUT_CLASS}
                        />
                        {draft.followUpLocal ? (
                          <Button variant="secondary" size="medium" onClick={() => updateDraft(batch.id, batch, { followUpLocal: "" })}>清空</Button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="rounded-xl border border-separator-border bg-background-secondary-default/40 p-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor={`g3-posttest-${batch.id}`} className="text-body-medium text-text-primary">
                        组 3 后测（结束问卷）开放时间（北京时间，留空不开放）
                      </label>
                      <Chip variant="caption" color={g3PostTestStatus.color}>
                        {g3PostTestStatus.label}
                      </Chip>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id={`g3-posttest-${batch.id}`}
                        type="datetime-local"
                        value={draft.group3PostTestLocal}
                        onChange={(e) => updateDraft(batch.id, batch, { group3PostTestLocal: e.target.value })}
                        className={DATETIME_INPUT_CLASS}
                      />
                      <Button
                        variant="secondary"
                        size="medium"
                        onClick={() =>
                          updateDraft(batch.id, batch, {
                            group3PostTestLocal: isoToShanghaiDatetimeLocal(new Date().toISOString()),
                          })
                        }
                      >
                        立即开放
                      </Button>
                      {draft.group3PostTestLocal ? (
                        <Button
                          variant="secondary"
                          size="medium"
                          onClick={() => updateDraft(batch.id, batch, { group3PostTestLocal: "" })}
                        >
                          清空
                        </Button>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-caption-1-regular text-text-secondary">
                      仅影响组 3（前后测对照组）：完成基线后，需达到此处设定的北京时间才解锁后测；组 1、组 2 仍按完成全部节次后立即解锁后测。
                    </p>
                  </div>
                  <div>
                    <p className="mb-2 text-body-2-medium text-text-secondary">包含节次（仅适用于组 1、组 2）</p>
                    <SessionToggleGrid
                      selected={draft.sessionOrder}
                      onToggle={(sn) => updateDraft(batch.id, batch, { sessionOrder: toggleSessionInList(draft.sessionOrder, sn) })}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-separator-border bg-background-secondary-default/40 px-4 py-3">
                      <Checkbox
                        size="sm"
                        isSelected={draft.requireOnlineConsent}
                        onChange={(selected) => updateDraft(batch.id, batch, { requireOnlineConsent: selected })}
                      >
                        要求线上签署知情同意书
                      </Checkbox>
                      <p className="mt-1 pl-5 text-caption-1-regular text-text-secondary">
                        开启后，该批次被试登录后须先签署线上知情同意书才可进入基线；使用纸质同意书的预实验批次可关闭。
                      </p>
                    </div>
                    <div className="rounded-xl border border-separator-border bg-background-secondary-default/40 px-4 py-3">
                      <Checkbox
                        size="sm"
                        isSelected={draft.dailyUnlockEnabled}
                        onChange={(selected) => updateDraft(batch.id, batch, { dailyUnlockEnabled: selected })}
                      >
                        每日限解锁一节（按北京时间自然日）
                      </Checkbox>
                      <p className="mt-1 pl-5 text-caption-1-regular text-text-secondary">
                        仅适用于组 1、组 2：开启后，完成一节的节后测量须等待次日 00:00 才解锁下一节，防止同日连续刷完多章。
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-separator-border bg-background-secondary-default/40 px-5 py-3">
                  <Checkbox size="sm" isSelected={draft.isDefault} onChange={(selected) => updateDraft(batch.id, batch, { isDefault: selected })}>
                    设为默认新建批次
                  </Checkbox>
                  <div className="flex items-center gap-2">
                    {dirty ? (
                      <Button variant="secondary" size="small" disabled={isSaving} onClick={() => setBatchDrafts((prev) => ({ ...prev, [batch.id]: buildDraft(batch) }))}>
                        重置
                      </Button>
                    ) : null}
                    <Button variant="primary" size="small" leadingIcon={RiSave3Line} disabled={!dirty || isSaving} onClick={() => void handleSaveBatch(batch)}>
                      {isSaving ? "保存中…" : "保存本批次"}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <Modal size="lg" isOpen={createModalOpen} onOpenChange={setCreateModalOpen} className="max-h-[90vh]">
        {({ close }) => (
          <>
            <ModalHeader
              title="新增研究批次"
              description="批次编码须由大写字母、数字、下划线或短横线组成，创建后可随时调整随访时间。"
              closeLabel="关闭弹窗"
            />
            <ModalBody className="space-y-4 py-2">
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Input label="批次编码" size="small" placeholder="例如：COHORT_2026B" value={newCode} onChange={setNewCode} />
                <Input label="批次名称" size="small" placeholder="例如：2026 秋季补测批次" value={newName} onChange={setNewName} />
              </div>
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <label htmlFor="new-batch-g3-posttest" className="text-body-medium text-text-primary">
                    组 3 后测开放时间（北京时间，可选）
                  </label>
                  <input id="new-batch-g3-posttest" type="datetime-local" value={newGroup3PostTestLocal} onChange={(e) => setNewGroup3PostTestLocal(e.target.value)} className={DATETIME_INPUT_CLASS} />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="new-batch-followup" className="text-body-medium text-text-primary">
                    随访开放时间（北京时间，可选）
                  </label>
                  <input id="new-batch-followup" type="datetime-local" value={newFollowUpLocal} onChange={(e) => setNewFollowUpLocal(e.target.value)} className={DATETIME_INPUT_CLASS} />
                </div>
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-body-2-medium text-text-secondary">包含节次（仅适用于组 1、组 2）</span>
                  <span className="text-caption-1-medium text-text-secondary tabular-nums">已选 {newSessions.length} 节</span>
                </div>
                <SessionToggleGrid selected={newSessions} onToggle={(sn) => setNewSessions((prev) => toggleSessionInList(prev, sn))} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-separator-border bg-background-secondary-default/40 px-4 py-3">
                  <Checkbox
                    size="sm"
                    isSelected={newRequireOnlineConsent}
                    onChange={setNewRequireOnlineConsent}
                  >
                    要求线上签署知情同意书
                  </Checkbox>
                  <p className="mt-1 pl-5 text-caption-1-regular text-text-secondary">
                    开启后，该批次被试登录后须先签署线上知情同意书才可进入基线；使用纸质同意书的预实验批次可关闭。
                  </p>
                </div>
                <div className="rounded-xl border border-separator-border bg-background-secondary-default/40 px-4 py-3">
                  <Checkbox
                    size="sm"
                    isSelected={newDailyUnlockEnabled}
                    onChange={setNewDailyUnlockEnabled}
                  >
                    每日限解锁一节（按北京时间自然日）
                  </Checkbox>
                  <p className="mt-1 pl-5 text-caption-1-regular text-text-secondary">
                    仅适用于组 1、组 2：开启后，完成一节须待次日 00:00 才解锁下一节。
                  </p>
                </div>
              </div>
            </ModalBody>
            <ModalFooter>
              <Button variant="secondary" disabled={creatingBatch} onClick={close}>取消</Button>
              <Button
                variant="primary"
                leadingIcon={creatingBatch ? undefined : RiAddLine}
                disabled={creatingBatch || !newCode.trim() || !newName.trim() || newSessions.length === 0}
                onClick={() => void handleCreateBatch(close)}
              >
                {creatingBatch ? "创建中…" : "创建新批次"}
              </Button>
            </ModalFooter>
          </>
        )}
      </Modal>
    </div>
  );
}
