"use client";

import React from "react";
import { AlertTriangle, HelpCircle, Trash2 } from "lucide-react";
import { Modal } from "./modal";
import { Button } from "./button";
import { cn } from "@/lib/utils";

export type ConfirmTone = "danger" | "warning" | "primary";

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
  isLoading?: boolean;
}

const toneIconConfig: Record<
  ConfirmTone,
  { icon: typeof AlertTriangle; containerClass: string }
> = {
  danger: {
    icon: Trash2,
    containerClass: "bg-red-50 text-red-600 border-red-100",
  },
  warning: {
    icon: AlertTriangle,
    containerClass: "bg-amber-50 text-amber-600 border-amber-100",
  },
  primary: {
    icon: HelpCircle,
    containerClass: "bg-blue-50 text-blue-600 border-blue-100",
  },
};

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "primary",
  isLoading = false,
}: ConfirmDialogProps) {
  const { icon: Icon, containerClass } = toneIconConfig[tone];

  return (
    <Modal
      isOpen={isOpen}
      onClose={isLoading ? () => {} : onClose}
      size="sm"
      closeOnBackdrop={!isLoading}
      footer={
        <>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
            className="w-full sm:w-auto"
          >
            {cancelLabel}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            isLoading={isLoading}
            className="w-full sm:w-auto"
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left pt-2 sm:pt-0">
        <div
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border",
            containerClass
          )}
        >
          <Icon className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-base sm:text-lg font-semibold text-slate-900">{title}</h3>
          <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{description}</p>
        </div>
      </div>
    </Modal>
  );
}
