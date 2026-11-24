import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { QueuePage } from "@/pages/queue-page";
import {
  addAdjustment,
  addSharedFee,
  listBillingPlayers,
  listLedger,
  recordBulkPayment,
  recordPayment,
  reverseLatestPayment,
  type LedgerEntry,
} from "@/services/billing";
import type { Player } from "@/services/players";
import { getQueue, type Queue } from "@/services/queues";
import { renderApp } from "@/test/render-app";

// Never talk to the real Supabase in tests.
vi.mock("@/services/queues", () => ({ getQueue: vi.fn(), listQueues: vi.fn(async () => []) }));
vi.mock("@/services/auth", () => ({ signOut: vi.fn() }));
vi.mock("@/services/players", () => ({
  listPlayers: vi.fn(async () => []),
}));
vi.mock("@/services/matches", () => ({
  listActiveMatches: vi.fn(async () => []),
  listMatchHistory: vi.fn(async () => ({ entries: [], total: 0 })),
}));
vi.mock("@/services/billing", () => ({
  listLedger: vi.fn(),
  listBillingPlayers: vi.fn(),
  recordPayment: vi.fn(),
  recordBulkPayment: vi.fn(),
  reverseLatestPayment: vi.fn(),
  addAdjustment: vi.fn(),
  addSharedFee: vi.fn(),
}));

const queue: Queue = {
  id: "q1",
  owner_id: "u1",
  status: "live",
  starts_at: null,
  name: "Saturday Session",
  game_mode: "doubles",
  court_fee: 100,
  game_rate: 30,
  court_count: 2,
  match_no: 0,
  version: 3,
  created_at: "2026-10-24T00:00:00Z",
  updated_at: "2026-10-24T00:00:00Z",
};

function makePlayer(id: number, name: string, extra: Partial<Player> = {}): Player {
  return {
    id,
    queue_id: "q1",
    name,
    skill: "intermediate",
    games_played: 0,
    queue_position: id,
    is_playing: false,
    is_waiting_match: false,
    is_paused: false,
    rest_games_needed: 0,
    last_match_no: 0,
    leave_code_hash: null,
    court_fee_pending: false,
    created_at: "2026-10-24T00:00:00Z",
    removed_at: null,
    ...extra,
  };
}

function charge(id: number, playerId: number, name: string, amount: number, type: LedgerEntry["entry_type"] = "court_fee"): LedgerEntry {
  return {
    id,
    queue_id: "q1",
    player_id: playerId,
    player_name: name,
    amount,
    entry_type: type,
    note: type === "payment" ? "Marked as paid" : "Initial court fee",
    payment_method: type === "payment" ? "cash" : null,
    payment_reference: null,
    match_no: null,
    created_at: "2026-10-24T00:00:00Z",
  };
}

const players = [makePlayer(1, "Ana"), makePlayer(2, "Ben"), makePlayer(3, "Gone", { removed_at: "2026-10-24T02:00:00Z" })];
const ledger = [
  charge(1, 1, "Ana", 100),
  charge(2, 2, "Ben", 100),
  charge(3, 3, "Gone", 100),
  charge(4, 2, "Ben", 100, "payment"),
];

const routes = [{ path: "/queue/:queueId", element: <QueuePage /> }];

async function openBilling() {
  renderApp(routes, "/queue/q1");
  fireEvent.click(await screen.findByRole("button", { name: "Billing" }));
  await screen.findByRole("heading", { name: "Billing" });
}

describe("Billing tab", () => {
  // Block body: a function returned from beforeEach would run as cleanup.
  beforeEach(() => {
    vi.mocked(getQueue).mockReset().mockResolvedValue(queue);
    vi.mocked(listBillingPlayers).mockReset().mockResolvedValue(players);
    vi.mocked(listLedger).mockReset().mockResolvedValue(ledger);
    for (const action of [recordPayment, recordBulkPayment, reverseLatestPayment, addAdjustment, addSharedFee]) {
      vi.mocked(action).mockReset().mockResolvedValue();
    }
  });

  const register = () => within(screen.getByRole("complementary", { name: "Cash register" }));
  const openBill = (name: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Open ${name}'s bill`) }));

  it("shows the totals and keeps a removed player's debt (old bug #2)", async () => {
    await openBilling();

    expect(register().getByText("Still to collect").nextElementSibling).toHaveTextContent("₱200");
    expect(register().getByText("Collected").nextElementSibling).toHaveTextContent("₱100");
    expect(register().getByText("Total billed").nextElementSibling).toHaveTextContent("₱300");
    expect(register().getByText("Cash").nextElementSibling).toHaveTextContent("₱100");
    expect(register().getByText("1 of 3 players paid")).toBeInTheDocument();
    // Nobody is picked: no payment keys.
    expect(register().queryByRole("button", { name: "Mark paid" })).not.toBeInTheDocument();

    // Unpaid first, then paid; every balance once.
    const names = screen.getAllByRole("button", { name: /'s bill, / }).map((button) => button.getAttribute("aria-label"));
    expect(names).toEqual(["Open Ana's bill, ₱100", "Open Gone's bill, ₱100", "Open Ben's bill, ₱0"]);
    expect(within(screen.getByRole("button", { name: /Gone's bill/ })).getByText("Removed")).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: /Ben's bill/ })).getByText("Paid")).toBeInTheDocument();
  });

  it("marks a player paid with method and reference", async () => {
    await openBilling();

    openBill("Ana");
    expect(register().getByText("To pay").nextElementSibling).toHaveTextContent("₱100");
    // No reference field for cash.
    expect(register().queryByLabelText("Reference")).not.toBeInTheDocument();
    fireEvent.click(register().getByRole("radio", { name: "GCash" }));
    fireEvent.change(register().getByLabelText("Reference"), { target: { value: " 12345 " } });
    await act(async () => {
      fireEvent.click(register().getByRole("button", { name: "Mark paid" }));
    });

    expect(recordPayment).toHaveBeenCalledWith("q1", { playerId: 1, paymentMethod: "gcash", paymentReference: "12345" });
    expect(await screen.findByText("Player marked as paid")).toBeInTheDocument();
    // The keys are back to cash for the next one.
    expect(register().getByRole("radio", { name: "Cash" })).toBeChecked();
  });

  it("does not take a second payment until the new balance is loaded", async () => {
    await openBilling();

    openBill("Ana");
    await act(async () => {
      fireEvent.click(register().getByRole("button", { name: "Mark paid" }));
    });
    // The reload still shows the old balance here.
    expect(register().getByRole("button", { name: "Saving..." })).toBeDisabled();
    fireEvent.click(register().getByRole("button", { name: "Saving..." }));
    expect(recordPayment).toHaveBeenCalledTimes(1);
  });

  it("shows Paid and the next unpaid player once the new balance is in", async () => {
    await openBilling();

    openBill("Ana");
    vi.mocked(listLedger).mockResolvedValue([...ledger, charge(5, 1, "Ana", 100, "payment")]);
    await act(async () => {
      fireEvent.click(register().getByRole("button", { name: "Mark paid" }));
    });
    expect(await register().findByText("Paid")).toBeInTheDocument();
    fireEvent.click(register().getByRole("button", { name: "Next unpaid player" }));
    expect(register().getByRole("heading", { name: "Gone" })).toBeInTheDocument();
  });

  it("keeps the bill open with the database message when saving fails", async () => {
    vi.mocked(recordPayment).mockRejectedValue({ code: "P0001", message: "Player has no unpaid balance" });
    await openBilling();

    openBill("Ana");
    await act(async () => {
      fireEvent.click(register().getByRole("button", { name: "Mark paid" }));
    });

    expect(await screen.findByText("Player has no unpaid balance")).toBeInTheDocument();
    expect(register().getByRole("button", { name: "Mark paid" })).toBeEnabled();
  });

  it("records a partial payment and refuses more than the balance", async () => {
    await openBilling();

    openBill("Ana");
    fireEvent.click(register().getByRole("button", { name: "Partial" }));
    const press = (...keys: string[]) => {
      for (const key of keys) fireEvent.click(register().getByRole("button", { name: key }));
    };

    expect(register().getByRole("button", { name: "Save ₱0" })).toBeDisabled();
    press("1", "5", "0");
    expect(register().getByText("Up to ₱100")).toBeInTheDocument();
    expect(register().getByRole("button", { name: "Save ₱150" })).toBeDisabled();

    press("Clear", "4");
    // The computer's keys work too.
    fireEvent.keyDown(document.body, { key: "0" });
    expect(register().getByText("₱60 left after")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(register().getByRole("button", { name: "Save ₱40" }));
    });
    expect(recordPayment).toHaveBeenCalledWith("q1", {
      playerId: 1,
      note: "Partial payment",
      amount: 40,
      paymentMethod: "cash",
      paymentReference: undefined,
    });
  });

  it("undoes the latest payment after confirming", async () => {
    await openBilling();

    openBill("Ben");
    fireEvent.click(register().getByRole("button", { name: "Undo Ben's last payment" }));
    const dialog = screen.getByRole("dialog", { name: "Undo payment" });
    expect(within(dialog).getByText("Restore Ben's unpaid balance for ₱100?")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Undo payment" }));
    });

    expect(reverseLatestPayment).toHaveBeenCalledWith("q1", 2);
    expect(await screen.findByText("Payment reverted")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Undo payment" })).not.toBeInTheDocument();
  });

  it("marks several players paid at once", async () => {
    await openBilling();

    fireEvent.click(screen.getByRole("button", { name: "Pay several" }));
    expect(screen.getByRole("button", { name: /^Select Ben/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Select all" }));
    expect(register().getByRole("heading", { name: "2 players" })).toBeInTheDocument();
    expect(register().getByText("To pay").nextElementSibling).toHaveTextContent("₱200");
    // Untick one and tick it again.
    fireEvent.click(screen.getByRole("button", { name: /^Select Ana/ }));
    expect(register().getByRole("heading", { name: "1 player" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Select Ana/ }));
    await act(async () => {
      fireEvent.click(register().getByRole("button", { name: "Mark 2 paid" }));
    });

    expect(recordBulkPayment).toHaveBeenCalledWith("q1", { playerIds: [1, 3], paymentMethod: "cash", paymentReference: undefined });
    expect(await screen.findByText("Marked 2 players as paid")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pay several" })).toBeInTheDocument();
  });

  it("finds, filters and sorts players", async () => {
    vi.mocked(listBillingPlayers).mockResolvedValue([makePlayer(1, "Ana"), makePlayer(2, "Ben"), makePlayer(4, "Abe")]);
    vi.mocked(listLedger).mockResolvedValue([charge(1, 1, "Ana", 100), charge(2, 2, "Ben", 150), charge(3, 4, "Abe", 50)]);
    await openBilling();
    const names = () => screen.getAllByRole("button", { name: /'s bill, / }).map((button) => button.getAttribute("aria-label")?.split(" ")[1]);

    expect(names()).toEqual(["Ben's", "Ana's", "Abe's"]);
    fireEvent.click(screen.getByRole("button", { name: "Sort players: Largest balance" }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Name A–Z" }));
    expect(names()).toEqual(["Abe's", "Ana's", "Ben's"]);

    fireEvent.change(screen.getByLabelText("Search billing players"), { target: { value: "be" } });
    expect(await screen.findByRole("button", { name: /Abe's bill/ })).toBeInTheDocument();
    expect(names()).toEqual(["Abe's", "Ben's"]);
    fireEvent.click(screen.getByRole("button", { name: "Clear player search" }));
    fireEvent.click(screen.getByRole("button", { name: "Paid 0" }));
    expect(screen.getByText("No players match this search or filter.")).toBeInTheDocument();
  });

  it("Escape puts the bill away, but closes a dialog first", async () => {
    await openBilling();

    openBill("Ben");
    fireEvent.click(register().getByRole("button", { name: "Undo Ben's last payment" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(register().getByRole("heading", { name: "Ben" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(register().getByRole("heading", { name: "Collected so far" })).toBeInTheDocument();
  });

  it("refunds one player with the Charge / Refund switch (no minus sign)", async () => {
    await openBilling();

    fireEvent.click(screen.getByRole("button", { name: "More: open shortcuts" }));
    fireEvent.click(screen.getByRole("button", { name: "Charge or refund" }));
    const dialog = screen.getByRole("dialog", { name: "Charge or refund" });

    // Nobody is picked at first; the button says what is missing.
    expect(within(dialog).getByRole("button", { name: "Choose a player" })).toBeDisabled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Player: none" }));
    fireEvent.click(within(dialog).getByRole("option", { name: /Ana/ }));

    fireEvent.click(within(dialog).getByRole("button", { name: "Refund" }));
    fireEvent.change(within(dialog).getByLabelText("Amount"), { target: { value: "-20" } });
    expect(within(dialog).getByText("No minus sign needed: pick Refund instead")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Amount"), { target: { value: "20" } });
    expect(within(dialog).getByRole("button", { name: "Add a reason" })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Left early" } });
    expect(within(dialog).getByText("₱80")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Refund ₱20 to Ana" }));
    });
    expect(addAdjustment).toHaveBeenCalledWith("q1", { playerId: 1, amount: -20, note: "Left early" });
    expect(await screen.findByText("Refund saved")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Charge or refund" })).not.toBeInTheDocument();
  });

  it("opens Charge or refund from a player's bill with that player picked", async () => {
    await openBilling();

    openBill("Ben");
    fireEvent.click(register().getByRole("button", { name: "Charge or refund Ben" }));
    const dialog = screen.getByRole("dialog", { name: "Charge or refund" });
    fireEvent.change(within(dialog).getByLabelText("Amount"), { target: { value: "35" } });
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Drinks" } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Charge Ben ₱35" }));
    });
    expect(addAdjustment).toHaveBeenCalledWith("q1", { playerId: 2, amount: 35, note: "Drinks" });
    expect(await screen.findByText("Charge saved")).toBeInTheDocument();
  });

  it("splits a fee among the picked players", async () => {
    await openBilling();

    fireEvent.click(screen.getByRole("button", { name: "Split a fee" }));
    const dialog = screen.getByRole("dialog", { name: "Split a fee" });

    fireEvent.change(within(dialog).getByLabelText("Total amount"), { target: { value: "101" } });
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "Shuttle tube" } });
    expect(within(dialog).getByRole("button", { name: "Pick players" })).toBeDisabled();
    // Removed players can't be picked for a shared fee.
    expect(within(dialog).queryByText("Gone")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Select all" }));
    expect(within(dialog).getByText("1 x ₱51 • 1 x ₱50")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Split ₱101 among 2 players" }));
    });
    expect(addSharedFee).toHaveBeenCalledWith("q1", { playerIds: [1, 2], totalAmount: 101, note: "Shuttle tube" });
    expect(await screen.findByText("Shared fee saved for 2 players")).toBeInTheDocument();
  });

  it("searches the payment activity", async () => {
    await openBilling();

    fireEvent.click(screen.getByRole("button", { name: "Payment activity" }));
    const dialog = screen.getByRole("dialog", { name: "Payment activity" });
    expect(within(dialog).getByText("4 records")).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText("Search activity"), { target: { value: "payment" } });
    expect(await within(dialog).findByText("1 of 4")).toBeInTheDocument();
  });
});
