"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  KeyRound,
  Lock,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from "lucide-react";
import { APP_CONFIG } from "@/config/app.config";
import type { VerifiedSalesmanSession } from "@/services/salesman-auth.service";
import type { ApiResponse } from "@/lib/errors";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorAlert } from "@/components/ui/error-state";
import { FormField, Input, Select } from "@/components/forms";
import { useToast } from "@/providers/toast-provider";
import { getErrorMessage } from "@/lib/utils";

export interface ActiveSalesmanLoginOption {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  cityId: number | null;
  cityName: string | null;
  isActive: boolean;
}

export interface SalesmanLoginCardProps {
  activeSalesmen: ActiveSalesmanLoginOption[];
  onAuthenticated: (session: VerifiedSalesmanSession) => void;
}

export function SalesmanLoginCard({
  activeSalesmen,
  onAuthenticated,
}: SalesmanLoginCardProps) {
  const toast = useToast();

  const [selectedId, setSelectedId] = useState<string>(
    activeSalesmen[0] ? String(activeSalesmen[0].id) : ""
  );
  const [pin, setPin] = useState<string>("");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedId) {
      setErrorMsg("Please select your Salesman account.");
      return;
    }
    if (!pin.trim()) {
      setErrorMsg("Please enter your Access PIN.");
      return;
    }

    setIsSigningIn(true);
    try {
      const response = await fetch("/api/salesman-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          salesmanId: Number(selectedId),
          pin: pin.trim(),
        }),
      });

      const payload = (await response.json()) as ApiResponse<{
        session: VerifiedSalesmanSession;
      }>;

      if (!response.ok || !payload.success || !payload.data?.session) {
        throw new Error(
          payload.error?.message ?? "Salesman authentication failed."
        );
      }

      toast.success(
        `Signed in as ${payload.data.session.salesman.name}`,
        "Server-verified salesman session established."
      );
      setPin("");
      onAuthenticated(payload.data.session);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, "Unable to sign in."));
    } finally {
      setIsSigningIn(false);
    }
  };

  if (activeSalesmen.length === 0) {
    return (
      <Card className="max-w-xl mx-auto mt-6">
        <EmptyState
          icon={UserCheck}
          title="No active salesman accounts found"
          description="An Owner or Admin must register at least one active Salesman account before field orders can be taken."
          action={
            <Link href="/salesmen">
              <Button variant="primary">Go to Salesman Management</Button>
            </Link>
          }
        />
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-md py-4 sm:py-8">
      <Card className="p-6 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F172A] text-white shadow-md shadow-slate-900/15">
            <Smartphone className="h-6 w-6" />
          </div>
          <Badge variant="primary" dot>
            Team Edition
          </Badge>
        </div>

        <div>
          <h1 className="text-xl font-extrabold text-slate-900">
            Salesman Field Sign-In
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 leading-relaxed">
            Sign in with your verified Salesman account to take customer orders.
            Every order is cryptographically linked to your identity on the
            server.
          </p>
        </div>

        {errorMsg && <ErrorAlert message={errorMsg} />}

        <form onSubmit={handleLogin} className="space-y-4">
          <FormField
            label="Salesman Account"
            htmlFor="field-salesman-select"
            required
          >
            <Select
              id="field-salesman-select"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              options={activeSalesmen.map((rep) => ({
                value: String(rep.id),
                label: `${rep.name} (${rep.code})${
                  rep.cityName ? ` — ${rep.cityName}` : ""
                }`,
              }))}
            />
          </FormField>

          <FormField
            label="Access PIN"
            htmlFor="field-salesman-pin"
            required
            hint={`Enter your personal PIN (default PIN is ${APP_CONFIG.salesmanOrderDefaults.defaultAccessPin} unless changed by Admin).`}
          >
            <Input
              id="field-salesman-pin"
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              leftIcon={<KeyRound className="h-4 w-4" />}
              placeholder="Enter Access PIN..."
              autoFocus
            />
          </FormField>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            isLoading={isSigningIn}
            leftIcon={<Lock className="h-4 w-4" />}
          >
            Sign In &amp; Start Taking Orders
          </Button>
        </form>

        <div className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            Anti-impersonation active: Backend verifies session identity on
            every customer and order submission.
          </span>
        </div>
      </Card>
    </div>
  );
}
