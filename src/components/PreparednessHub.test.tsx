import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PreparednessHub from "./PreparednessHub";

const CHECKS_KEY = "predictaid-prep-checks-v1";
const GOBAG_KEY = "predictaid-prep-gobag-v1";
const CONTACTS_KEY = "emergencyContacts";

const seed = (key: string, value: unknown) => {
  window.localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
};

const storedJson = (key: string) => JSON.parse(window.localStorage.getItem(key) ?? "null");

describe("PreparednessHub", () => {
  it("opens on the flood plan with nothing ticked", () => {
    render(<PreparednessHub />);

    expect(screen.getByRole("heading", { name: "Preparedness Hub" })).toBeTruthy();
    expect(
      screen.getByText("0 of 20 readiness tasks complete across all hazards"),
    ).toBeTruthy();
    expect(screen.getByText("Needs attention · 0%")).toBeTruthy();
    expect(
      screen.getByText("Find the two fastest routes to higher ground"),
    ).toBeTruthy();
  });

  it("counts a ticked item once and shows it as done", async () => {
    const user = userEvent.setup();
    render(<PreparednessHub />);

    const item = screen.getByRole("checkbox", {
      name: "Find the two fastest routes to higher ground",
    });
    await user.click(item);

    expect(item.getAttribute("aria-checked")).toBe("true");
    expect(
      screen.getByText("1 of 20 readiness tasks complete across all hazards"),
    ).toBeTruthy();
    // 1 of 20 tasks is 5%
    expect(screen.getByText("Needs attention · 5%")).toBeTruthy();

    await user.click(item);
    expect(item.getAttribute("aria-checked")).toBe("false");
    expect(
      screen.getByText("0 of 20 readiness tasks complete across all hazards"),
    ).toBeTruthy();
  });

  it("persists checklist progress across a reload", async () => {
    const user = userEvent.setup();
    const first = render(<PreparednessHub />);
    await user.click(screen.getByRole("checkbox", { name: /Find the two fastest routes/ }));
    expect(storedJson(CHECKS_KEY)).toEqual({ flood: ["fl-1"] });

    first.unmount();
    render(<PreparednessHub />);

    expect(
      screen
        .getByRole("checkbox", { name: /Find the two fastest routes/ })
        .getAttribute("aria-checked"),
    ).toBe("true");
    expect(
      screen.getByText("1 of 20 readiness tasks complete across all hazards"),
    ).toBeTruthy();
  });

  it("restores a previously saved checklist state", () => {
    seed(CHECKS_KEY, { flood: ["fl-1", "fl-2"] });
    render(<PreparednessHub />);

    expect(
      screen.getByText("2 of 20 readiness tasks complete across all hazards"),
    ).toBeTruthy();
  });

  it("switches plans and keeps each plan's own ticks separate", async () => {
    seed(CHECKS_KEY, { flood: ["fl-1"] });
    const user = userEvent.setup();
    render(<PreparednessHub />);

    await user.click(screen.getByRole("button", { name: /Cyclone/ }));

    expect(
      screen.getByText("Prepare the building and a safe room for wind and storm surge."),
    ).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: /Trim branches/ }).getAttribute("aria-checked")).toBe(
      "false",
    );
    expect(screen.queryByRole("checkbox", { name: /Find the two fastest routes/ })).toBeNull();
  });

  it("tracks go-bag packing and persists it", async () => {
    const user = userEvent.setup();
    render(<PreparednessHub />);

    const packed = screen.getByRole("checkbox", {
      name: "Water — 3 litres per person per day",
    });
    await user.click(packed);

    expect(storedJson(GOBAG_KEY)).toEqual(["gb-water"]);
    expect(screen.getByText("1/10")).toBeTruthy();
  });

  it("rejects a contact with a missing phone number and adds a complete one", async () => {
    const user = userEvent.setup();
    render(<PreparednessHub />);

    await user.type(screen.getByPlaceholderText("Name"), "Asha");
    await user.click(screen.getByRole("button", { name: "Add contact" }));

    expect(screen.queryByRole("link", { name: /Asha/ })).toBeNull();
    expect(screen.getByText("Add family or neighbours you would call first. Stored on this device only.")).toBeTruthy();

    await user.type(screen.getByPlaceholderText("Phone number"), "98765 43210");
    await user.click(screen.getByRole("button", { name: "Add contact" }));

    const link = screen.getByRole("link", { name: /Asha/ });
    expect(link.getAttribute("href")).toBe("tel:9876543210");
    expect(storedJson(CONTACTS_KEY)).toEqual([
      expect.objectContaining({ name: "Asha", phone: "98765 43210" }),
    ]);
    expect(screen.getByPlaceholderText("Name")).toHaveProperty("value", "");
  });

  it("removes a contact", async () => {
    seed(CONTACTS_KEY, [{ id: "c-1", name: "Asha", phone: "9876543210" }]);
    const user = userEvent.setup();
    render(<PreparednessHub />);

    await user.click(screen.getByRole("button", { name: "Remove Asha" }));

    expect(screen.queryByRole("link", { name: /Asha/ })).toBeNull();
    expect(storedJson(CONTACTS_KEY)).toEqual([]);
  });

  it("reset clears checklist and go-bag progress but keeps contacts", async () => {
    seed(CHECKS_KEY, { flood: ["fl-1"] });
    seed(GOBAG_KEY, ["gb-water"]);
    seed(CONTACTS_KEY, [{ id: "c-1", name: "Asha", phone: "9876543210" }]);
    const user = userEvent.setup();
    render(<PreparednessHub />);

    await user.click(screen.getByRole("button", { name: /Reset/ }));

    expect(storedJson(CHECKS_KEY)).toEqual({});
    expect(storedJson(GOBAG_KEY)).toEqual([]);
    expect(screen.getByText("0/10")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Asha/ })).toBeTruthy();
  });

  it("survives corrupted stored data instead of crashing the tab", () => {
    seed(GOBAG_KEY, '{"water":true}');
    seed(CHECKS_KEY, '"not-an-object"');
    seed(CONTACTS_KEY, 'null');

    expect(() => render(<PreparednessHub />)).not.toThrow();
    expect(screen.getByText("0/10")).toBeTruthy();
    expect(
      screen.getByText("0 of 20 readiness tasks complete across all hazards"),
    ).toBeTruthy();
  });
});

const PROFILE_KEY = "predictaid-prep-profile-v1";

describe("PreparednessHub emergency card", () => {
  it("shows the card with empty medical fields and offers printing", () => {
    render(<PreparednessHub />);

    expect(screen.getByRole("heading", { name: "Emergency card" })).toBeTruthy();
    expect(screen.getByText("Household emergency card")).toBeTruthy();
    expect(screen.getByText("Blood group")).toBeTruthy();
    expect(screen.getByText("Not recorded")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Print or save the emergency card as PDF" }),
    ).toBeTruthy();
  });

  it("saves the medical details typed into the card", async () => {
    const user = userEvent.setup();
    render(<PreparednessHub />);

    await user.type(screen.getByLabelText("Blood group"), "O+");
    await user.type(screen.getByLabelText("Allergies"), "Penicillin");
    await user.type(screen.getByLabelText("Regular medication"), "Insulin");

    expect(storedJson(PROFILE_KEY)).toEqual({
      bloodGroup: "O+",
      allergies: "Penicillin",
      medication: "Insulin",
    });
    expect(screen.getByText("O+")).toBeTruthy();
    expect(screen.getByText("Penicillin")).toBeTruthy();
  });

  it("prints the card and lists saved contacts on it", async () => {
    window.localStorage.setItem(
      CONTACTS_KEY,
      JSON.stringify([{ id: "c-1", name: "Asha", phone: "9876543210" }]),
    );
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    const user = userEvent.setup();
    render(<PreparednessHub />);

    expect(screen.getAllByText("9876543210").length).toBeGreaterThan(0);
    await user.click(
      screen.getByRole("button", { name: "Print or save the emergency card as PDF" }),
    );

    expect(print).toHaveBeenCalledTimes(1);
  });

  it("falls back to an empty profile when the stored value is corrupt", () => {
    window.localStorage.setItem(PROFILE_KEY, "[1,2,3]");

    expect(() => render(<PreparednessHub />)).not.toThrow();
    expect(screen.getAllByText("None recorded").length).toBeGreaterThan(0);
  });
});
