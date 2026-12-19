"use client";

import { Image as ImageIcon, Trash2, Upload } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";

const MAX_DIMENSION = 1200;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB raw file accepted before client compression

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read selected image file."));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === "string" ? reader.result : "";
      const img = new window.Image();
      img.onerror = () => reject(new Error("Selected file is not a valid image."));
      img.onload = () => {
        let { width, height } = img;
        if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
          const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.82);
        resolve(compressed);
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function ImageUploadField({
  id,
  label,
  value,
  onChange,
  error,
  errorId,
  placeholder = "https://images.unsplash.com/...",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  error?: string;
  errorId?: string;
  placeholder?: string;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const isUploadedDataUrl = value.startsWith("data:image/");

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    if (!file.type.startsWith("image/")) {
      setUploadError("Please select an image file (PNG, JPG, WebP, or GIF).");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError("Image file must be smaller than 10 MB.");
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      onChange(dataUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Could not process image.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-semibold text-[#202923]">
          {label} <span className="text-xs font-normal text-[#4E5C53]">(upload file or paste URL)</span>
        </label>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
            onChange={(e) => void handleFileSelect(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#173F35]/30 bg-[#E7F2DF] px-3 text-xs font-semibold text-[#173F35] hover:bg-[#d8ebc9] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            {uploading ? "Processing..." : "Upload from PC"}
          </button>

          {value ? (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setUploadError(null);
              }}
              aria-label="Remove image"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DCD9CC] bg-white px-2.5 text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          ) : null}
        </div>
      </div>

      {isUploadedDataUrl ? (
        <div className="flex items-center gap-3 rounded-xl border border-[#8FBF70] bg-[#E7F2DF]/50 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt="Uploaded preview"
            className="h-14 w-20 rounded-lg object-cover border border-[#DCD9CC]"
          />
          <div className="min-w-0 flex-1 text-xs">
            <p className="font-semibold text-[#173F35]">Custom image uploaded and ready to save</p>
            <p className="text-[#4E5C53]">
              Optimized automatically ({Math.round((value.length * 3) / 4 / 1024)} KB)
            </p>
          </div>
        </div>
      ) : (
        <div className="relative">
          <ImageIcon
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4E5C53]"
            aria-hidden="true"
          />
          <input
            id={id}
            type="url"
            value={value}
            onChange={(e) => {
              setUploadError(null);
              onChange(e.target.value);
            }}
            aria-invalid={Boolean(error || uploadError)}
            aria-describedby={error && errorId ? errorId : undefined}
            placeholder={placeholder}
            className="h-11 w-full rounded-xl border border-[#DCD9CC] bg-[#F8F6EF] pl-10 pr-4 text-sm text-[#202923] focus:border-[#173F35] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#173F35]"
          />
        </div>
      )}

      {uploadError ? (
        <p role="alert" className="text-xs font-medium text-[#B91C1C]">
          {uploadError}
        </p>
      ) : null}

      {error ? (
        <p id={errorId} className="text-xs font-medium text-[#B91C1C]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
