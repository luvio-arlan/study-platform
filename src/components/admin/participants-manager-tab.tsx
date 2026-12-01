"use client";

import { useMemo, useState } from "react";
import {
  RiAddLine,
  RiCheckLine,
  RiLogoutCircleRLine,
  RiUserAddLine,
} from "@remixicon/react";
import { Chip } from "@/components/base/badges/chip";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/components/base/segmented-control/segmented-control";
import { Select, SelectItem } from "@/components/base/select/select";
import { Switch } from "@/components/base/switch/switch";
import { Textarea } from "@/components/base/textarea/textarea";
import { toast } from "@/components/base/toast/toast";
import type {
  AdminBatchRecord,
  AdminParticipantRow,
} from "@/components/admin/types";
import {
  GROUP_CHIP_COLORS,
  GROUP_SHORT_NAMES,
} from "@/components/study/types";
import type { StudyGroup } from "@/domain/scales";

interface ParticipantsManagerTabProps {
  batches: AdminBatchRecord[];
  participants: AdminParticipantRow[];
  onRefresh: () => Promise<void>;
  onReleaseSession: (participantId: string, code: string) => Promise<void>;
}

export function ParticipantsManagerTab({
  batches,
  participants,
  onRefresh,
  onReleaseSession,
}: ParticipantsManagerTabProps) {
  const defaultBatchId =
    batches.find((b) => b.isDefault)?.id ?? batches[0]?.id ?? "";

  const [mode, setMode] = useState<"range" | "lines">("range");
  const [batchId, setBatchId] = useState<string>(defaultBatchId);
  const [group, setGroup] = useState<StudyGroup>("G1");

  // Range mode inputs
  const [prefix, setPrefix] = useState("G1-");
  const [startNum, setStartNum] = useState("1");
  const [endNum, setEndNum] = useState("33");
  const [padLength, setPadLength] = useState("3");

  // Lines mode input
  const [linesText, setLinesText] = useState("");
  const [notes, setNotes] = useState("");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const effectiveBatchId = batchId || defaultBatchId;

  const previewCodes = useMemo(() => {
    if (mode === "lines") {
      return linesText
        .split(/[\n,，;；\s]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
    }
    const start = Number(startNum);
    const end = Number(endNum);
    const pad = Math.min(6, Math.max(1, Number(padLength) || 3));
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      end < start ||
      end - start > 500
    ) {
      return [];
    }
    const result: string[] = [];
    for (let i = start; i <= end; i += 1) {
      result.push(
        `${prefix.trim().toUpperCase()}${String(i).padStart(pad, "0")}`,
      );
    }
    return result;
  }, [mode, linesText, prefix, startNum, endNum, padLength]);

  const handleGroupChange = (nextGroup: StudyGroup) => {
    setGroup(nextGroup);
    if (prefix === "G1-" || prefix === "G2-" || prefix === "G3-") {
      setPrefix(`${nextGroup}-`);
    }
  };

  const handleCreateBatch = async () => {
    if (!effectiveBatchId) {
      toast.error("请先选择批次");
      return;
    }
    if (previewCodes.length === 0) {
      toast.error("没有可生成的有效编号", {
        description: "请检查区间参数或粘贴内容（单次最多 500 个）。",
      });
      return;
    }

    setCreating(true);
    try {
      const items = previewCodes.map((code) => ({
        code,
        group,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      }));

      const res = await fetch("/api/admin/participants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          batchId: effectiveBatchId,
          items,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        createdCount?: number;
        skippedCodes?: string[];
        error?: string;
      };

      if (!res.ok) {
        toast.error("批量创建编号失败", {
          description: payload.error || "请检查输入后重试。",
        });
        return;
      }

      const skipped = payload.skippedCodes ?? [];
      toast.success(`成功创建 ${payload.createdCount ?? 0} 个被试编号`, {
        description:
          skipped.length > 0
            ? `已自动跳过重复编号 ${skipped.length} 个（${skipped.slice(0, 5).join("、")}${skipped.length > 5 ? "…" : ""}）。`
            : "新编号已立即生效。",
      });

      if (mode === "lines") {
        setLinesText("");
      }
      await onRefresh();
    } catch {
      toast.error("网络异常，创建失败");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (row: AdminParticipantRow, next: boolean) => {
    setBusyId(row.id);
    try {
      const res = await fetch(`/api/admin/participants/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ isActive: next }),
      });
      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error("更新状态失败", {
          description: payload.error || "请稍后重试。",
        });
        return;
      }
      toast.success(next ? `已启用 ${row.code}` : `已停用 ${row.code}`);
      await onRefresh();
    } catch {
      toast.error("网络异常，操作失败");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Batch Create Card */}
      <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-brand-szu-border bg-brand-szu-surface text-brand-szu">
              <RiUserAddLine className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="text-title-3-semibold text-text-primary">
                批量开通编号
              </h2>
              <p className="text-body-2-regular text-text-secondary">
                重复编号自动跳过，单次最多生成 500 个。
              </p>
            </div>
          </div>

          <SegmentedControl
            aria-label="创建方式"
            selectedKeys={new Set([mode])}
            onSelectionChange={(keys) => {
              const selected = [...keys][0];
              if (selected === "range" || selected === "lines") {
                setMode(selected);
              }
            }}
          >
            <SegmentedControlItem id="range">区间生成</SegmentedControlItem>
            <SegmentedControlItem id="lines">逐行粘贴</SegmentedControlItem>
          </SegmentedControl>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Select
            label="所属批次"
            size="sm"
            selectedKey={effectiveBatchId}
            onSelectionChange={(key) => setBatchId(String(key))}
          >
            {batches.map((b) => (
              <SelectItem key={b.id} id={b.id} textValue={b.name}>
                {b.name}（{b.code}）
              </SelectItem>
            ))}
          </Select>

          <Select
            label="分配组别"
            size="sm"
            selectedKey={group}
            onSelectionChange={(key) => handleGroupChange(key as StudyGroup)}
          >
            <SelectItem id="G1" textValue="组 1（TherAIssist）">
              组 1（TherAIssist）
            </SelectItem>
            <SelectItem id="G2" textValue="组 2（倾心平台）">
              组 2（倾心平台）
            </SelectItem>
            <SelectItem id="G3" textValue="组 3（安静休息）">
              组 3（安静休息）
            </SelectItem>
          </Select>

          <Input
            label="备注（可选）"
            placeholder="例如：第一批招募"
            value={notes}
            onChange={setNotes}
            size="small"
          />
        </div>

        {mode === "range" ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <Input
              label="编号前缀"
              value={prefix}
              onChange={setPrefix}
              placeholder="G1-"
              size="small"
            />
            <Input
              label="起始序号"
              value={startNum}
              onChange={setStartNum}
              inputMode="numeric"
              size="small"
            />
            <Input
              label="结束序号"
              value={endNum}
              onChange={setEndNum}
              inputMode="numeric"
              size="small"
            />
            <Input
              label="补零位数"
              value={padLength}
              onChange={setPadLength}
              inputMode="numeric"
              placeholder="3"
              size="small"
            />
          </div>
        ) : (
          <div className="mt-4">
            <Textarea
              label="编号列表（支持换行、逗号或空格分隔）"
              placeholder={"G1-P01\nG1-P02\nG1-P03"}
              value={linesText}
              onChange={setLinesText}
              rows={4}
            />
          </div>
        )}

        {/* Preview Pill Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-separator-border bg-background-secondary-default px-4 py-3.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Chip variant="subtle" color="blue" className="tabular-nums">
              共 {previewCodes.length} 个
            </Chip>
            {previewCodes.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {previewCodes.slice(0, 5).map((code) => (
                  <span
                    key={code}
                    className="rounded-lg border border-separator-border bg-background-primary-default px-2 py-0.5 text-caption-1-medium text-text-primary tabular-nums"
                  >
                    {code}
                  </span>
                ))}
                {previewCodes.length > 5 ? (
                  <span className="text-caption-1-medium text-text-secondary tabular-nums">
                    … {previewCodes[previewCodes.length - 1]}
                  </span>
                ) : null}
              </div>
            ) : (
              <span className="text-caption-1-regular text-text-tertiary">
                请完善区间参数或粘贴至少一个编号
              </span>
            )}
          </div>

          <Button
            variant="primary"
            leadingIcon={creating ? undefined : RiAddLine}
            disabled={creating || previewCodes.length === 0}
            onClick={() => void handleCreateBatch()}
            className="rounded-xl"
          >
            {creating ? "正在创建…" : "批量创建编号"}
          </Button>
        </div>
      </section>

      {/* Participant Access Control List */}
      <section className="rounded-3xl border border-separator-border bg-background-primary-default p-6 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2 className="text-title-3-semibold text-text-primary">
              已开通编号
            </h2>
            <Chip variant="caption" color="soft" className="tabular-nums">
              {participants.length}
            </Chip>
          </div>
          <span className="text-caption-1-regular text-text-secondary">
            停用仅禁止登录，历史数据完整保留
          </span>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-separator-border">
          <table className="bui-table">
            <thead>
              <tr>
                <th>被试编号</th>
                <th>组别</th>
                <th>批次</th>
                <th>启用状态</th>
                <th>并发会话</th>
                <th>备注</th>
                <th className="text-end">操作</th>
              </tr>
            </thead>
            <tbody>
              {participants.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-body-regular text-text-secondary"
                  >
                    当前筛选条件下暂无被试编号。
                  </td>
                </tr>
              ) : (
                participants.map((row) => (
                  <tr key={row.id}>
                    <td className="text-body-semibold text-text-primary tabular-nums">
                      {row.code}
                    </td>
                    <td>
                      <Chip
                        variant="caption"
                        color={GROUP_CHIP_COLORS[row.group]}
                      >
                        {GROUP_SHORT_NAMES[row.group]}
                      </Chip>
                    </td>
                    <td className="text-body-2-regular text-text-secondary">
                      {row.batchName}
                    </td>
                    <td>
                      <Switch
                        size="sm"
                        isSelected={row.isActive}
                        isDisabled={busyId === row.id}
                        onChange={(next) => void handleToggleActive(row, next)}
                      >
                        <span className="text-caption-1-medium text-text-secondary">
                          {row.isActive ? "启用" : "停用"}
                        </span>
                      </Switch>
                    </td>
                    <td>
                      {row.hasActiveSession ? (
                        <Chip variant="caption" color="lime" className="gap-1">
                          <RiCheckLine className="size-3" aria-hidden />
                          在线
                        </Chip>
                      ) : (
                        <span className="text-caption-1-regular text-text-tertiary">
                          空闲
                        </span>
                      )}
                    </td>
                    <td className="text-caption-1-regular text-text-secondary">
                      {row.notes || "—"}
                    </td>
                    <td className="text-end">
                      {row.hasActiveSession ? (
                        <Button
                          variant="secondary"
                          size="xs"
                          leadingIcon={RiLogoutCircleRLine}
                          onClick={() =>
                            void onReleaseSession(row.id, row.code)
                          }
                        >
                          释放会话
                        </Button>
                      ) : (
                        <span className="text-caption-1-regular text-text-tertiary">
                          —
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
