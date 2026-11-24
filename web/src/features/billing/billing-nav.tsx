import type { NavAction, NavMenuItem } from "@/app/navbar";

// Billing dialogs that the navbar (or the receipt) opens.
export type BillingOverlay = "setup" | "activity" | "adjust" | "split";

const ICONS = {
  payments: <path d="M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM12 7v5l3.5 2" />,
  split: <path d="M12 20v-6L5 7M12 14l7-7M5 11V7h4M15 7h4v4" />,
  prices: <path d="M4 7h9M19 7h1M4 17h1M11 17h9M18.5 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM10.5 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z" />,
};

// What the Billing tab adds to the navbar. Phones have no room for the three
// buttons, so they are inside More there.
export function getBillingNav({ onOpen, onRenameQueue }: { onOpen: (overlay: BillingOverlay) => void; onRenameQueue: () => void }): {
  actions: NavAction[];
  menuItems: NavMenuItem[];
} {
  return {
    actions: [
      { label: "Payments", ariaLabel: "Payment activity", icon: ICONS.payments, onSelect: () => onOpen("activity"), hideOnPhone: true },
      { label: "Split fee", ariaLabel: "Split a fee", icon: ICONS.split, onSelect: () => onOpen("split"), hideOnPhone: true },
      { label: "Prices", ariaLabel: "Billing setup", icon: ICONS.prices, onSelect: () => onOpen("setup"), hideOnPhone: true },
    ],
    menuItems: [
      { label: "Payments", onSelect: () => onOpen("activity"), phoneOnly: true },
      { label: "Split fee", onSelect: () => onOpen("split"), phoneOnly: true },
      { label: "Prices", onSelect: () => onOpen("setup"), phoneOnly: true },
      { label: "Charge or refund", onSelect: () => onOpen("adjust") },
      { label: "Rename queue", onSelect: onRenameQueue },
    ],
  };
}
