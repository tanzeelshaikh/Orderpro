"use client";

import React from "react";
import { LogOut, Server } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useIsNativeApp } from "@/lib/native";

export function SessionActions() {
  const native = useIsNativeApp();

  async function logout() {
    await fetch("/api/admin-auth", { method: "DELETE" }).catch(() => null);
    window.location.replace("/login");
  }

  return (
    <div className="flex flex-wrap gap-3 pt-2">
      <Button
        variant="outline"
        size="sm"
        onClick={logout}
        leftIcon={<LogOut className="h-4 w-4" />}
      >
        Logout
      </Button>
      {native ? (
        <a href="https://localhost/?change=1">
          <Button variant="outline" size="sm" leftIcon={<Server className="h-4 w-4" />}>
            Server badlein
          </Button>
        </a>
      ) : null}
    </div>
  );
}
