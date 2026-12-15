import { useEffect, useRef, useState } from "react";

export interface MoreMenuItem {
  label: string;
  onSelect: () => void;
  tone?: "default" | "danger";
  disabled?: boolean;
}

// A "⋯" button with a small menu. Risky or rarely used actions (Delete queue,
// Reset Matchmaking) live here so they can't be hit by accident.
interface MoreMenuProps {
  label: string;
  items: MoreMenuItem[];
  className?: string;
  // "below" (default) or "left" of the button. "left" stays inside its row,
  // for menus in a scrolling list where a drop-down would be cut off.
  placement?: "below" | "left";
}

export function MoreMenu({ label, items, className = "relative", placement = "below" }: MoreMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Close on a click outside or on Escape, like the navbar popups.
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setIsOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={menuRef} className={className}>
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        // Bigger on the cards of the Queues popup.
        className={`inline-flex items-center justify-center rounded-full transition-colors cursor-pointer ${placement === "left" ? "h-11 w-11" : "h-8 w-8"} ${
          isOpen ? "bg-black/10 text-slate-800" : "text-slate-600 hover:bg-black/5 hover:text-slate-800"
        }`}
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <circle cx="4.5" cy="10" r="1.5" />
          <circle cx="10" cy="10" r="1.5" />
          <circle cx="15.5" cy="10" r="1.5" />
        </svg>
      </button>

      {isOpen && (
        <div
          role="menu"
          className={`queue-list-panel absolute z-30 w-48 overflow-hidden rounded-lg border border-[#cbbfa6] bg-[#fffdf3] p-1 shadow-[0_8px_18px_rgba(40,20,0,0.35)] ${
            placement === "left" ? "right-11 top-1/2 -translate-y-1/2" : "right-0 top-9"
          }`}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setIsOpen(false);
                item.onSelect();
              }}
              className={`flex w-full items-center rounded-md px-3 py-2 text-left text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                item.tone === "danger" ? "text-[#a11919] hover:bg-[#fbe4e4]" : "text-slate-800 hover:bg-[#f1ead8]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
