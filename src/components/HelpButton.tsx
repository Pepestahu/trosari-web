"use client";

import { useState } from "react";
import { HelpCircle, X } from "lucide-react";

export interface HelpItem {
  label: string;
  desc: string;
}

interface HelpButtonProps {
  title: string;
  items: HelpItem[];
  tips?: string[];
  compact?: boolean;
}

export default function HelpButton({
  title,
  items,
  tips,
  compact = false,
}: HelpButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        title={`Panduan: ${title}`}
      >
        <HelpCircle className="h-3.5 w-3.5 text-blue-600" />
        <span className={compact ? "hidden sm:inline" : ""}>Panduan</span>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-2000 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-blue-600 shrink-0" />
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  {title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                aria-label="Tutup panduan"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
              <ul className="space-y-3">
                {items.map((item) => (
                  <li
                    key={item.label}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <p className="font-semibold text-slate-900">{item.label}</p>
                    <p className="text-slate-600 mt-0.5 leading-relaxed text-xs">
                      {item.desc}
                    </p>
                  </li>
                ))}
              </ul>

              {tips && tips.length > 0 ? (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 space-y-1">
                  <p className="text-xs font-bold text-blue-900">Tips:</p>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-blue-800">
                    {tips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
