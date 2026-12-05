"use client";

import { useMemo, useState } from "react";
import { RiAddLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import {
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
} from "@/components/base/modal/modal";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@/components/base/segmented-control/segmented-control";
import { Select, SelectItem } from "@/components/base/select/select";
import { Textarea } from "@/components/base/textarea/textarea";
import { toast } from "@/components/base/toast/toast";
import type { AdminBatchRecord } from "@/components/admin/types";
import type { StudyGroup } from "@/domain/scales";

export interface BatchCreateModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  batches: AdminBatchRecord[];
  existingCodes: Set<string>;
  onCreated: () => Promise<void>;
  onUnauthorized: () => void;
}

export function BatchCreateModal({
  isOpen,
  onOpenChange,
  batches,
  existingCodes,
  onCreated,
  onUnauthorized,
}: BatchCreateModalProps) {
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
  const [theraissistPrefix, setTheraissistPrefix] = useState("37IE_user_");
  const [theraissistStartNum, setTheraissistStartNum] = useState("");
  const [creating, setCreating] = useState(false);

  const effectiveBatchId = batchId || defaultBatchId;

  const { previewCodes, truncatedCount } = useMemo(() => {
    if (mode === "lines") {
      const seen = new Set<string>();
      const out: string[] = [];
      let truncated = 0;
      for (const raw of linesText.split(/[\n,，;；\s]+/)) {
        const normalized = raw.trim().toUpperCase();
        if (normalized && !seen.has(normalized)) {
          seen.add(normalized);
          if (out.length < 500) {
            out.push(normalized);
          } else {
            truncated += 1;
          }
        }
      }
      return { previewCodes: out, truncatedCount: truncated };
    }

    const start = Number(startNum);
    const end = Number(endNum);
    const pad = Math.min(6, Math.max(1, Number(padLength) || 3));
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      end < start ||
      end - start >= 500
    ) {
      return { previewCodes: [] as string[], truncatedCount: 0 };
    }
    const result: string[] = [];
    for (let i = start; i <= end; i += 1) {
      result.push(
        `${prefix.trim().toUpperCase()}${String(i).padStart(pad, "0")}`,
      );
    }
    return { previewCodes: result, truncatedCount: 0 };
  }, [mode, linesText, prefix, startNum, endNum, padLength]);

  const { newCodes, duplicateCount } = useMemo(() => {
    const fresh: string[] = [];
    let dupes = 0;
    for (const code of previewCodes) {
      if (existingCodes.has(code)) {
        dupes += 1;
      } else {
        fresh.push(code);
      }
    }
    return { newCodes: fresh, duplicateCount: dupes };
  }, [previewCodes, existingCodes]);

  const newCount = newCodes.length;

  const handleGroupChange = (nextGroup: StudyGroup) => {
    setGroup(nextGroup);
    if (prefix === "G1-" || prefix === "G2-" || prefix === "G3-") {
      setPrefix(`${nextGroup}-`);
    }
  };

  const handleCreate = async (close: () => void) => {
    if (!effectiveBatchId) {
      toast.error("请先选择所属批次");
      return;
    }
    if (newCount === 0) {
      toast.error("没有可新增的有效编号", {
        description: "请检查区间参数或粘贴内容，或避免全部与现有编号重复。",
      });
      return;
    }

    const trimmedAccountStart = theraissistStartNum.trim();
    if (
      group === "G1" &&
      theraissistPrefix.trim() &&
      trimmedAccountStart &&
      !/^\d+$/.test(trimmedAccountStart)
    ) {
      toast.error("绘画系统账号起始序号必须为纯数字", {
        description: "请填写正整数起始序号，或留空稍后手动分配账号。",
      });
      return;
    }

    setCreating(true);
    try {
      const trimmedNotes = notes.trim();
      const trimmedAccountPrefix = theraissistPrefix.trim();
      const parsedAccountStart =
        group === "G1" && trimmedAccountPrefix && /^\d+$/.test(trimmedAccountStart)
          ? Number(trimmedAccountStart)
          : null;
      const items = newCodes.map((code, idx) => ({
        code,
        group,
        ...(parsedAccountStart !== null
          ? { theraissistAccount: `${trimmedAccountPrefix}${parsedAccountStart + idx}` }
          : {}),
        ...(trimmedNotes ? { notes: trimmedNotes } : {}),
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

      if (res.status === 401) {
        toast.error("登录会话已过期", { description: "请重新登录主试管理端。" });
        onUnauthorized();
        return;
      }

      if (!res.ok) {
        toast.error("批量创建编号失败", {
          description: payload.error || "请确认编号前缀与组别一致后重试。",
        });
        return;
      }

      const skipped = payload.skippedCodes ?? [];
      toast.success(`成功创建 ${payload.createdCount ?? 0} 个被试编号`, {
        description:
          skipped.length > 0
            ? `已自动跳过重复编号 ${skipped.length} 个。`
            : duplicateCount > 0
              ? `已自动跳过 ${duplicateCount} 个已存在编号，新编号立即生效。`
              : "新编号已立即生效。",
      });

      if (mode === "lines") {
        setLinesText("");
      }
      setNotes("");
      await onCreated();
      close();
    } catch {
      toast.error("网络异常，创建失败");
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal
      size="lg"
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      className="max-h-[90vh]"
    >
      {({ close }) => (
        <>
          <ModalHeader
            title="批量开通编号"
            description="重复编号将自动跳过，编号前缀须与分配组别一致（如 G1-001），单次最多 500 个。"
            closeLabel="关闭弹窗"
          />

          <ModalBody className="space-y-4 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-body-2-medium text-text-secondary">
                生成方式
              </span>
              <SegmentedControl
                aria-label="编号生成方式"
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

            <div className="grid gap-3.5 sm:grid-cols-3">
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
                onSelectionChange={(key) =>
                  handleGroupChange(key as StudyGroup)
                }
              >
                <SelectItem id="G1" textValue="组 1 · TherAIssist">
                  组 1 · TherAIssist
                </SelectItem>
                <SelectItem id="G2" textValue="组 2 · 倾心平台">
                  组 2 · 倾心平台
                </SelectItem>
                <SelectItem id="G3" textValue="组 3 · 前后测对照">
                  组 3 · 前后测对照
                </SelectItem>
              </Select>

              <Input
                label="备注（可选）"
                size="small"
                placeholder="例如：第一批招募"
                value={notes}
                onChange={setNotes}
              />
            </div>

            {mode === "range" ? (
              <div className="grid gap-3.5 sm:grid-cols-4">
                <Input
                  label="编号前缀"
                  size="small"
                  value={prefix}
                  onChange={setPrefix}
                  placeholder="G1-"
                />
                <Input
                  label="起始序号"
                  size="small"
                  value={startNum}
                  onChange={setStartNum}
                  inputMode="numeric"
                />
                <Input
                  label="结束序号"
                  size="small"
                  value={endNum}
                  onChange={setEndNum}
                  inputMode="numeric"
                />
                <Input
                  label="补零位数"
                  size="small"
                  value={padLength}
                  onChange={setPadLength}
                  inputMode="numeric"
                  placeholder="3"
                />
              </div>
            ) : (
              <Textarea
                label="编号列表（支持换行、逗号或空格分隔）"
                placeholder={"G1-P01\nG1-P02\nG1-P03"}
                value={linesText}
                onChange={setLinesText}
                rows={4}
              />
            )}

            {group === "G1" ? (
              <div className="grid gap-3.5 rounded-2xl border border-separator-border bg-background-secondary-default/55 p-3.5 sm:grid-cols-2">
                <Input
                  label="TherAIssist 账号前缀（组 1 专属）"
                  size="small"
                  value={theraissistPrefix}
                  onChange={setTheraissistPrefix}
                  placeholder="37IE_user_"
                />
                <Input
                  label="账号起始序号（可选，留空则稍后手动填）"
                  size="small"
                  value={theraissistStartNum}
                  onChange={setTheraissistStartNum}
                  inputMode="numeric"
                  placeholder="例如：1（将按序生成 37IE_user_1…）"
                />
              </div>
            ) : null}

            {/* Live Collision Check & Sample Preview */}
            <div className="space-y-2.5 rounded-2xl border border-separator-border bg-background-secondary-default px-4 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-caption-1-semibold text-text-primary tabular-nums">
                  {previewCodes.length > 0
                    ? `共 ${previewCodes.length} 个（新增 ${newCount} 个，已存在跳过 ${duplicateCount} 个）`
                    : "请完善区间参数或粘贴至少一个有效编号"}
                </p>
                {previewCodes.length > 0 && newCount === 0 ? (
                  <span className="text-caption-1-medium text-text-secondary">
                    当前列表已全部存在
                  </span>
                ) : null}
              </div>

              {truncatedCount > 0 ? (
                <p className="text-caption-1-medium text-text-error-primary">
                  粘贴内容超过 500 个唯一编号上限，已截断，未纳入 {truncatedCount} 个编号。
                </p>
              ) : null}

              {newCodes.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {newCodes.slice(0, 6).map((code) => (
                    <span
                      key={code}
                      className="rounded-lg border border-separator-border bg-background-primary-default px-2 py-0.5 text-caption-1-medium text-text-primary tabular-nums"
                    >
                      {code}
                    </span>
                  ))}
                  {newCodes.length > 6 ? (
                    <span className="text-caption-1-medium text-text-secondary tabular-nums">
                      … {newCodes[newCodes.length - 1]}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          </ModalBody>

          <ModalFooter>
            <Button
              variant="secondary"
              disabled={creating}
              onClick={close}
            >
              取消
            </Button>
            <Button
              variant="primary"
              leadingIcon={creating ? undefined : RiAddLine}
              disabled={creating || newCount === 0}
              onClick={() => void handleCreate(close)}
            >
              {creating ? "正在创建…" : `创建 ${newCount} 个编号`}
            </Button>
          </ModalFooter>
        </>
      )}
    </Modal>
  );
}
