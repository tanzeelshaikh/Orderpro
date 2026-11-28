"use client";

import React from "react";
import { openExternal } from "@/lib/native";
import { Copy, MessageCircle } from "lucide-react";
import type { OrderDetailsDTO } from "@/services/order.service";
import type { OrderProSettings } from "@/services/settings.service";
import {
  buildOrderWhatsAppMessage,
  buildWhatsAppShareUrl,
} from "@/lib/whatsapp";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { useToast } from "@/providers/toast-provider";

export interface WhatsAppShareButtonProps {
  order: OrderDetailsDTO;
  settings?: Partial<OrderProSettings>;
  size?: ButtonSize;
  variant?: ButtonVariant;
  label?: string;
  showCopyAction?: boolean;
  fullWidth?: boolean;
}

export function WhatsAppShareButton({
  order,
  settings,
  size = "sm",
  variant = "secondary",
  label = "Share WhatsApp",
  showCopyAction = false,
  fullWidth = false,
}: WhatsAppShareButtonProps) {
  const toast = useToast();

  const buildMessageWithOrigin = () => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const invoiceUrl = origin ? `${origin}/orders/${order.id}/invoice` : undefined;
    return buildOrderWhatsAppMessage(order, {
      settings,
      invoiceUrl,
    });
  };

  const handleOpenWhatsApp = () => {
    const message = buildMessageWithOrigin();
    const shareUrl = buildWhatsAppShareUrl(order.customerPhone, message);
    void openExternal(shareUrl);
  };

  const handleCopySummary = async () => {
    try {
      const message = buildMessageWithOrigin();
      await navigator.clipboard.writeText(message);
      toast.success(
        "WhatsApp Summary Copied",
        `Formatted invoice summary for ${order.orderNumber} copied to clipboard.`
      );
    } catch {
      toast.error("Copy Failed", "Could not copy message to clipboard.");
    }
  };

  return (
    <div className={fullWidth ? "flex w-full items-center gap-2" : "inline-flex items-center gap-1.5"}>
      <Button
        type="button"
        size={size}
        variant={variant}
        fullWidth={fullWidth}
        onClick={handleOpenWhatsApp}
        leftIcon={<MessageCircle className="h-4 w-4 text-emerald-600" />}
      >
        {label}
      </Button>

      {showCopyAction && (
        <Button
          type="button"
          size="icon"
          variant="outline"
          title="Copy WhatsApp Invoice Text"
          aria-label="Copy WhatsApp Invoice Text"
          onClick={() => void handleCopySummary()}
          className="min-h-[38px] min-w-[38px] p-2"
        >
          <Copy className="h-3.5 w-3.5 text-slate-600" />
        </Button>
      )}
    </div>
  );
}
