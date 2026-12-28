// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SupportButton } from "./SupportButton";

describe("SupportButton", () => {
  afterEach(() => {
    cleanup();
  });

  it("opens support modal with Razorpay UPI and Buy Me a Coffee links and closes on Escape", () => {
    render(<SupportButton variant="hero" />);
    fireEvent.click(screen.getByRole("button", { name: /support everyday tamil/i }));

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("link", { name: /pay via upi \/ card/i }).getAttribute("href")).toBe(
      "https://razorpay.me/@everydaytamil",
    );
    expect(screen.getByRole("link", { name: /buy me a coffee/i }).getAttribute("href")).toBe(
      "https://buymeacoffee.com/saunokroy",
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
