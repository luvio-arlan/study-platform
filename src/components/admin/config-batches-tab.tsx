"use client";

import { useState } from "react";
import {
  RiAddLine,
  RiCalendarEventLine,
  RiSave3Line,
  RiSettings3Line,
} from "@remixicon/react";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Divider } from "@/components/base/divider/divider";
import { Input } from "@/components/base/input/input";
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
  isDefault: boolean;
}

interface ConfigBatchesTabProps {
  config: AdminPlatformConfig;
  batches: AdminBatchRecord[];
  onRefresh: () => Promise<void>;
}

export function ConfigBatchesTab({
  config,
  batches,
  onRefresh,
}: ConfigBatchesTabProps) {
  // Platform config form state
  const [group1Url, setGroup1Url] = useState(config.group1Url);
  const [group2Url, setGroup2Url] = useState(config.group2Url);
  const [anomalyThresholdMinutes, setAnomalyThresholdMinutes] = useState(
    String(config.anomalyThresholdMinutes),
  );
  const [anomalyMode, setAnomalyMode] = useState<AnomalyMode>(
    config.anomalyMode,
  );
  const [group3MinWaitSeconds, setGroup3MinWaitSeconds] = useState(
    String(config.group3MinWaitSeconds),
  );
  const [savingConfig, setSavingConfig] = useState(false);

  // Batch edit drafts keyed by batch.id
  const [batchDrafts, setBatchDrafts] = useState<Record<string, BatchDraft>>(
    () => {
      const initial: Record<string, BatchDraft> = {};
      for (const b of batches) {
        initial[b.id] = {
          name: b.name,
          sessionOrder: [...b.sessionOrder],
          followUpLocal: isoToShanghaiDatetimeLocal(b.followUpOpenAt),
          isDefault: b.isDefault,
        };
      }
      return initial;
    },
  );
  const [savingBatchId, setSavingBatchId] = useState<string | null>(null);

  // New batch creation state
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newSessions, setNewSessions] = useState<number[]>([
    1, 2, 3, 4, 5, 6, 7, 8,
  ]);
  const [newFollowUpLocal, setNewFollowUpLocal] = useState("");
  const [creatingBatch, setCreatingBatch] = useState(false);

  const getDraft = (b: AdminBatchRecord): BatchDraft =>
    batchDrafts[b.id] ?? {
      name: b.name,
      sessionOrder: [...b.sessionOrder],
      followUpLocal: isoToShanghaiDatetimeLocal(b.followUpOpenAt),
      isDefault: b.isDefault,
    };

  const updateDraft = (id: string, b: AdminBatchRecord, patch: Partial<BatchDraft>) => {
    setBatchDrafts((prev) => ({
      ...prev,
      [id]: { ...getDraft(b), ...patch },
    }));
  };

  const toggleSessionInList = (current: number[], sessionNum: number): number[] => {
    if (current.includes(sessionNum)) {
      return current.filter((n) => n !== sessionNum);
    }
    return [...current, sessionNum].sort((a, b) => a - b);
  };

  const handleSaveConfig = async () => {
    const threshold = Number(anomalyThresholdMinutes);
    const minWait = Number(group3MinWaitSeconds);

    if (!Number.isFinite(threshold) || threshold <= 0) {
      toast.error("时序异常阈值必须为正数（分钟）");
      return;
    }
    if (!Number.isInteger(minWait) || minWait < 0) {
      toast.error("组 3 最短等待秒数必须为大于等于 0 的整数");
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
          group3MinWaitSeconds: minWait,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error("保存平台配置失败", {
          description: payload.error || "请检查 URL 及参数格式。",
        });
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
          isDefault: draft.isDefault,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error("保存批次配置失败", {
          description: payload.error || "请稍后重试。",
        });
        return;
      }
      toast.success(`已保存批次「${draft.name}」配置`);
      await onRefresh();
    } catch {
      toast.error("网络异常，保存失败");
    } finally {
      setSavingBatchId(null);
    }
  };

  const handleCreateBatch = async () => {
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
          isDefault: false,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error("新增批次失败", {
          description: payload.error || "批次编码可能已存在。",
        });
        return;
      }
      toast.success(`已创建新批次「${newName.trim()}」`);
      setNewCode("");
      setNewName("");
      setNewFollowUpLocal("");
      await onRefresh();
    } catch {
      toast.error("网络异常，创建失败");
    } finally {
      setCreatingBatch(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Global Platform Config */}
      <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-2xl border border-border-button-default bg-background-secondary-default text-text-primary">
            <RiSettings3Line className="size-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-title-3-semibold text-text-primary">
              平台全局参数配置
            </h2>
            <p className="text-caption-1-regular text-text-secondary">
              修改后立即对所有被试生效，导出 JSON 中会记录当时配置快照。
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="组 1 外部干预地址（TherAIssist）"
            value={group1Url}
            onChange={setGroup1Url}
            type="url"
            placeholder="https://theraissist.art:6006/#/login"
          />
          <Input
            label="组 2 外部干预地址（倾心平台）"
            value={group2Url}
            onChange={setGroup2Url}
            type="url"
            placeholder="https://qing.echoxai.net/login"
          />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Input
            label="时序异常判定阈值（分钟）"
            value={anomalyThresholdMinutes}
            onChange={setAnomalyThresholdMinutes}
            inputMode="numeric"
            hint="默认 10 分钟（600 秒）"
          />

          <Select
            label="时序异常判定模式"
            selectedKey={anomalyMode}
            onSelectionChange={(key) => setAnomalyMode(key as AnomalyMode)}
          >
            <SelectItem
              id="TRANSITION_GAPS"
              textValue="衔接间隔（TRANSITION_GAPS）"
            >
              衔接间隔（TRANSITION_GAPS · 推荐）
            </SelectItem>
            <SelectItem id="LITERAL_DOC" textValue="含干预总时长（LITERAL_DOC）">
              含干预总时长（LITERAL_DOC）
            </SelectItem>
          </Select>

          <Input
            label="组 3 最短等待时长（秒）"
            value={group3MinWaitSeconds}
            onChange={setGroup3MinWaitSeconds}
            inputMode="numeric"
            hint="测试期可设 0；正式实验可设 1200（20 分钟）"
          />
        </div>

        <div className="mt-5 flex justify-end">
          <Button
            variant="primary"
            leadingIcon={RiSave3Line}
            disabled={savingConfig}
            onClick={() => void handleSaveConfig()}
          >
            {savingConfig ? "正在保存…" : "保存全局配置"}
          </Button>
        </div>
      </section>

      {/* Existing Batches Management */}
      <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-2xl border border-border-button-default bg-background-secondary-default text-text-primary">
            <RiCalendarEventLine className="size-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-title-3-semibold text-text-primary">
              批次节次与随访开放时间配置
            </h2>
            <p className="text-caption-1-regular text-text-secondary">
              可灵活配置每个批次包含的干预节次顺序（如预实验 1/2/5/8 节、正式研究 1–8 节）及随访开放时间（北京时间）。
            </p>
          </div>
        </div>

        <div className="space-y-5">
          {batches.map((batch) => {
            const draft = getDraft(batch);
            const isSaving = savingBatchId === batch.id;

            return (
              <div
                key={batch.id}
                className="rounded-2xl border border-separator-border bg-background-secondary-default/45 p-5"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Chip variant="subtle" color="blue">
                      {batch.code}
                    </Chip>
                    <h3 className="text-headline-semibold text-text-primary">
                      {batch.name}
                    </h3>
                    {batch.isDefault ? (
                      <Chip variant="caption" color="lime">
                        默认批次
                      </Chip>
                    ) : null}
                  </div>
                  <span className="text-caption-1-medium text-text-secondary tabular-nums">
                    当前包含 {draft.sessionOrder.length} 个节次：[
                    {draft.sessionOrder.join(", ")}]
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="批次名称"
                    size="small"
                    value={draft.name}
                    onChange={(val) =>
                      updateDraft(batch.id, batch, { name: val })
                    }
                  />

                  <div className="flex flex-col gap-1">
                    <label
                      htmlFor={`followup-${batch.id}`}
                      className="text-body-medium text-text-primary"
                    >
                      随访开放时间（北京时间，留空表示暂不开放）
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id={`followup-${batch.id}`}
                        type="datetime-local"
                        value={draft.followUpLocal}
                        onChange={(e) =>
                          updateDraft(batch.id, batch, {
                            followUpLocal: e.target.value,
                          })
                        }
                        className={cx(
                          "h-9 flex-1 rounded-xl border border-border-button-default bg-background-primary-default px-3 text-body-regular text-text-primary outline-none transition-colors",
                          "focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10",
                        )}
                      />
                      {draft.followUpLocal ? (
                        <Button
                          variant="secondary"
                          size="small"
                          onClick={() =>
                            updateDraft(batch.id, batch, { followUpLocal: "" })
                          }
                        >
                          清空
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="mt-4">
                  <p className="mb-2 text-body-medium text-text-primary">
                    本批次包含的节次（按勾选序号递增执行）
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {ALL_SESSION_NUMBERS.map((sn) => {
                      const checked = draft.sessionOrder.includes(sn);
                      return (
                        <div
                          key={sn}
                          className={cx(
                            "rounded-xl border px-3 py-2 transition-colors",
                            checked
                              ? "border-accent-400 bg-background-primary-default"
                              : "border-separator-border bg-background-secondary-default/60",
                          )}
                        >
                          <Checkbox
                            size="sm"
                            isSelected={checked}
                            onChange={() =>
                              updateDraft(batch.id, batch, {
                                sessionOrder: toggleSessionInList(
                                  draft.sessionOrder,
                                  sn,
                                ),
                              })
                            }
                          >
                            第 {sn} 节 · {SESSION_THEMES[sn]}
                          </Checkbox>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <Checkbox
                    size="sm"
                    isSelected={draft.isDefault}
                    onChange={(selected) =>
                      updateDraft(batch.id, batch, { isDefault: selected })
                    }
                  >
                    设为默认新建批次
                  </Checkbox>

                  <Button
                    variant="primary"
                    size="small"
                    leadingIcon={RiSave3Line}
                    disabled={isSaving}
                    onClick={() => void handleSaveBatch(batch)}
                  >
                    {isSaving ? "保存中…" : "保存本批次"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        <Divider className="my-6" />

        {/* Create New Batch */}
        <div className="space-y-4">
          <h3 className="text-headline-semibold text-text-primary">
            新增研究批次
          </h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="批次编码（唯一英文大写）"
              placeholder="例如：COHORT_2026B"
              value={newCode}
              onChange={setNewCode}
              size="small"
            />
            <Input
              label="批次名称"
              placeholder="例如：2026秋季补测批次"
              value={newName}
              onChange={setNewName}
              size="small"
            />
            <div className="flex flex-col gap-1">
              <label
                htmlFor="new-batch-followup"
                className="text-body-medium text-text-primary"
              >
                随访开放时间（可选）
              </label>
              <input
                id="new-batch-followup"
                type="datetime-local"
                value={newFollowUpLocal}
                onChange={(e) => setNewFollowUpLocal(e.target.value)}
                className="h-9 rounded-xl border border-border-button-default bg-background-primary-default px-3 text-body-regular text-text-primary outline-none focus:border-accent-500 focus:ring-4 focus:ring-accent-500/10"
              />
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {ALL_SESSION_NUMBERS.map((sn) => (
              <div
                key={sn}
                className="rounded-xl border border-separator-border bg-background-primary-default px-3 py-2"
              >
                <Checkbox
                  size="sm"
                  isSelected={newSessions.includes(sn)}
                  onChange={() =>
                    setNewSessions((prev) => toggleSessionInList(prev, sn))
                  }
                >
                  第 {sn} 节 · {SESSION_THEMES[sn]}
                </Checkbox>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <Button
              variant="secondary"
              leadingIcon={RiAddLine}
              disabled={creatingBatch}
              onClick={() => void handleCreateBatch()}
            >
              {creatingBatch ? "创建中…" : "创建新批次"}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
