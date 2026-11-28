"use client";

import React, { useState } from "react";
import { Bell, CheckCircle2, ShieldAlert, Sparkles } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ErrorAlert } from "@/components/ui/error-state";
import {
  FormField,
  Input,
  Select,
  Textarea,
  Switch,
} from "@/components/forms";
import { SearchInput } from "@/components/search";
import { useAppUI } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";
import { useConfirm } from "@/providers/confirm-provider";

export function UiFoundationModal() {
  const { isUiKitOpen, setUiKitOpen } = useAppUI();
  const toast = useToast();
  const { confirm } = useConfirm();

  const [sampleSearch, setSampleSearch] = useState("");
  const [sampleName, setSampleName] = useState("Standard Wholesale Tier");
  const [sampleZone, setSampleZone] = useState("north");
  const [sampleNotes, setSampleNotes] = useState("");
  const [isActiveToggle, setIsActiveToggle] = useState(true);
  const [showSampleError, setShowSampleError] = useState(false);

  const handleTestConfirm = async () => {
    const accepted = await confirm({
      title: "Verify Confirmation Dialog?",
      description:
        "This reusable imperative confirmation dialog protects destructive or status-changing operations across future OrderPro modules.",
      confirmLabel: "Confirm Action",
      cancelLabel: "Keep Editing",
      tone: "warning",
    });

    if (accepted) {
      toast.success(
        "Confirmation Verified",
        "User confirmed the dialog action cleanly."
      );
    } else {
      toast.info("Action Cancelled", "Confirmation dialog dismissed safely.");
    }
  };

  return (
    <Modal
      isOpen={isUiKitOpen}
      onClose={() => setUiKitOpen(false)}
      title="OrderPro Foundation UI & State Kit"
      description="Interactive verification sandbox for Part 1 reusable components, forms, dialogs, search, and notifications."
      size="lg"
      footer={
        <Button variant="navy" onClick={() => setUiKitOpen(false)}>
          Done Inspecting
        </Button>
      }
    >
      <div className="space-y-6">
        {/* Toast & Confirmation Triggers */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Bell className="h-4 w-4 text-blue-600" />
              Toast Notifications & Confirmation Dialogs
            </h3>
            <Badge variant="primary">Interactive</Badge>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              leftIcon={<CheckCircle2 className="h-4 w-4" />}
              onClick={() =>
                toast.success(
                  "Operation Successful",
                  "OrderPro toast notification engine is active."
                )
              }
            >
              Success Toast
            </Button>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={() =>
                toast.info(
                  "Architecture Ready",
                  "Modular services and UI primitives are initialized."
                )
              }
            >
              Info Toast
            </Button>
            <Button
              size="sm"
              variant="outline"
              leftIcon={<ShieldAlert className="h-4 w-4 text-amber-600" />}
              onClick={handleTestConfirm}
            >
              Test Confirm Dialog
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowSampleError((prev) => !prev)}
            >
              {showSampleError ? "Hide Error Alert" : "Preview Error Alert"}
            </Button>
          </div>

          {showSampleError && (
            <ErrorAlert
              title="Validation Error Preview"
              message="Sample field error state rendered via the centralized ErrorAlert component."
            />
          )}
        </div>

        {/* Reusable Search & Form Controls */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Reusable Search & Form Primitives (In-Memory Sandbox)
          </h3>

          <SearchInput
            value={sampleSearch}
            onChange={setSampleSearch}
            placeholder="Test debounced search input component..."
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Sample Profile Label" htmlFor="kit-name" required>
              <Input
                id="kit-name"
                value={sampleName}
                onChange={(e) => setSampleName(e.target.value)}
                placeholder="Enter name..."
              />
            </FormField>

            <FormField label="Territory Region" htmlFor="kit-zone">
              <Select
                id="kit-zone"
                value={sampleZone}
                onChange={(e) => setSampleZone(e.target.value)}
                options={[
                  { value: "north", label: "Northern Distribution Zone" },
                  { value: "central", label: "Central Metro Zone" },
                  { value: "south", label: "Southern Coastal Zone" },
                ]}
              />
            </FormField>
          </div>

          <FormField
            label="Operational Notes"
            htmlFor="kit-notes"
            hint="Reusable multi-line Textarea with Android-friendly touch spacing."
          >
            <Textarea
              id="kit-notes"
              rows={2}
              value={sampleNotes}
              onChange={(e) => setSampleNotes(e.target.value)}
              placeholder="Optional notes preview..."
            />
          </FormField>

          <Switch
            id="kit-switch"
            checked={isActiveToggle}
            onChange={setIsActiveToggle}
            label="Active Status Control"
            description="Reusable touch-friendly boolean switch for catalog & user states."
          />
        </div>
      </div>
    </Modal>
  );
}
