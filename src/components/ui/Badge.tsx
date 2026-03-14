import React from "react";
import { cn } from "../../lib/utils";

type BadgeVariant =
  | "default"
  | "publish"
  | "draft"
  | "scheduled"
  | "pending"
  | "private"
  | "trash"
  | "processing"
  | "completed"
  | "cancelled"
  | "refunded"
  | "on-hold"
  | "failed"
  | "green"
  | "red"
  | "amber"
  | "blue"
  | "purple";

const variantStyles: Record<BadgeVariant, string> = {
  default: "bg-[var(--bg-tertiary)] text-[var(--text-secondary)] border-[var(--border-default)]",
  publish: "bg-[var(--status-green-bg)] text-[var(--status-green)] border-[var(--status-green)] border-opacity-20",
  draft: "bg-[var(--bg-tertiary)] text-[var(--text-muted)] border-[var(--border-default)]",
  scheduled: "bg-[var(--status-blue-bg)] text-[var(--status-blue)] border-[var(--status-blue)] border-opacity-20",
  pending: "bg-[var(--status-amber-bg)] text-[var(--status-amber)] border-[var(--status-amber)] border-opacity-20",
  private: "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-strong)]",
  trash: "bg-[var(--status-red-bg)] text-[var(--status-red)] border-[var(--status-red)] border-opacity-20",
  processing: "bg-[var(--status-blue-bg)] text-[var(--status-blue)] border-[var(--status-blue)] border-opacity-20",
  completed: "bg-[var(--status-green-bg)] text-[var(--status-green)] border-[var(--status-green)] border-opacity-20",
  cancelled: "bg-[var(--status-red-bg)] text-[var(--status-red)] border-[var(--status-red)] border-opacity-20",
  refunded: "bg-[var(--status-purple-bg)] text-[var(--status-purple)] border-[var(--status-purple)] border-opacity-20",
  "on-hold": "bg-[var(--status-amber-bg)] text-[var(--status-amber)] border-[var(--status-amber)] border-opacity-20",
  failed: "bg-[var(--status-red-bg)] text-[var(--status-red)] border-[var(--status-red)] border-opacity-20",
  green: "bg-[var(--status-green-bg)] text-[var(--status-green)] border-[var(--status-green)] border-opacity-20",
  red: "bg-[var(--status-red-bg)] text-[var(--status-red)] border-[var(--status-red)] border-opacity-20",
  amber: "bg-[var(--status-amber-bg)] text-[var(--status-amber)] border-[var(--status-amber)] border-opacity-20",
  blue: "bg-[var(--status-blue-bg)] text-[var(--status-blue)] border-[var(--status-blue)] border-opacity-20",
  purple: "bg-[var(--status-purple-bg)] text-[var(--status-purple)] border-[var(--status-purple)] border-opacity-20",
};

interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

export function Badge({ variant = "default", children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium uppercase tracking-wide border",
        variantStyles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export function statusToBadgeVariant(status: string): BadgeVariant {
  const map: Record<string, BadgeVariant> = {
    publish: "publish",
    published: "publish",
    draft: "draft",
    future: "scheduled",
    scheduled: "scheduled",
    pending: "pending",
    private: "private",
    trash: "trash",
    processing: "processing",
    completed: "completed",
    cancelled: "cancelled",
    refunded: "refunded",
    "on-hold": "on-hold",
    failed: "failed",
  };
  return map[status] ?? "default";
}
