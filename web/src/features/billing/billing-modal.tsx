import { useEffect, useId, type ReactNode } from "react";

import { CloseButton } from "@/components/close-button";
interface Props {
  title: string;
  description?: string;
  badge?: string;
  onClose: () => void;
  children: ReactNode;
  maxWidthClassName?: string;
  // Forms stay open on a tap outside (only ✕ or Esc close them), so nothing
  // typed is lost. Read-only panels (activity log) pass true.
  closeOnBackdrop?: boolean;
}

// The dialog frame used by the Billing tab's panels (ported from the old BillingModal).
export function BillingModal({
  title,
  description,
  badge,
  onClose,
  children,
  maxWidthClassName = "max-w-5xl",
  closeOnBackdrop = false,
}: Props) {
  const titleId = useId();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-sm" onClick={closeOnBackdrop ? onClose : undefined}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`flex max-h-full w-full flex-col overflow-hidden rounded-[28px] border border-sky-200/80 bg-white shadow-2xl ${maxWidthClassName}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-sky-100 px-6 py-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={titleId} className="text-lg font-semibold text-slate-900">
                {title}
              </h2>
              {badge && (
                <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.16em] text-sky-700">
                  {badge}
                </span>
              )}
            </div>
            {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
          </div>
          <CloseButton label={`Close ${title}`} onClick={onClose} />
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}
