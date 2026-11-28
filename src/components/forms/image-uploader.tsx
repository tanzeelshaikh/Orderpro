"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, Link2, Loader2, Trash2, UploadCloud } from "lucide-react";
import type { ApiResponse } from "@/lib/errors";
import type { UploadedMediaDTO } from "@/services/media.service";
import { Button } from "@/components/ui/button";
import { Input } from "./input";
import { cn, getErrorMessage } from "@/lib/utils";

export interface ImageUploaderProps {
  value: string;
  onChange: (url: string) => void;
  label?: string;
  helperText?: string;
  className?: string;
}

export function ImageUploader({
  value,
  onChange,
  label = "Upload Image",
  helperText = "JPG, PNG, WEBP or GIF (max 5 MB)",
  className,
}: ImageUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showUrlField, setShowUrlField] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/media", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as ApiResponse<UploadedMediaDTO>;
      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(payload.error?.message ?? "Failed to upload image.");
      }

      onChange(payload.data.url);
    } catch (err) {
      setUploadError(getErrorMessage(err, "Could not upload image."));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleFileUpload(file);
    }
  };

  return (
    <div className={cn("space-y-2.5", className)}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const selected = e.target.files?.[0];
          if (selected) {
            void handleFileUpload(selected);
          }
        }}
      />

      {value ? (
        <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt="Preview"
              className="h-full w-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs font-medium text-slate-600 truncate">
              Image attached
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                isLoading={isUploading}
                leftIcon={<UploadCloud className="h-3.5 w-3.5" />}
                onClick={() => fileInputRef.current?.click()}
              >
                Replace
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isUploading}
                leftIcon={<Trash2 className="h-3.5 w-3.5 text-red-600" />}
                onClick={() => onChange("")}
                className="text-red-600 hover:bg-red-50 hover:text-red-700"
              >
                Remove
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => !isUploading && fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={cn(
            "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-all cursor-pointer",
            isDragging
              ? "border-blue-500 bg-blue-50/60"
              : "border-slate-200 bg-slate-50/50 hover:border-blue-300 hover:bg-blue-50/25"
          )}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-blue-600 shadow-xs border border-slate-200/80">
            {isUploading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <ImagePlus className="h-5 w-5" />
            )}
          </div>
          <p className="mt-2.5 text-sm font-semibold text-slate-800">
            {isUploading ? "Uploading image..." : label}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">{helperText}</p>
        </div>
      )}

      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setShowUrlField((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
        >
          <Link2 className="h-3.5 w-3.5" />
          <span>{showUrlField ? "Hide image URL input" : "Or paste an image URL"}</span>
        </button>
      </div>

      {showUrlField && (
        <Input
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://example.com/product-image.jpg"
        />
      )}

      {uploadError && (
        <p className="text-xs font-medium text-red-600" role="alert">
          {uploadError}
        </p>
      )}
    </div>
  );
}
