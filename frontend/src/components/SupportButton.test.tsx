// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SupportButton } from "./SupportButton";

describe("SupportButton", () => {
  afterEach(() => {
    cleanup();
  });

  it("opens the UPI modal, updates amount deep link, and closes on Escape", () => {
    render(<SupportButton variant="hero" />);
    fireEvent.click(screen.getByRole("button", { name: /support everyday tamil/i }));

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("roysaunok@okaxis")).toBeTruthy();
    expect(screen.getByRole("img", { name: /upi qr code/i }).getAttribute("src")).toBe("/upi-qr.jpg");

    const payLink = screen.getByRole("link", { name: /pay ₹50 via upi app/i });
    expect(payLink.getAttribute("href")).toContain("pa=roysaunok%40okaxis");
    expect(payLink.getAttribute("href")).toContain("am=50");

    fireEvent.click(screen.getByRole("button", { name: "₹100" }));
    expect(screen.getByRole("link", { name: /pay ₹100 via upi app/i }).getAttribute("href")).toContain("am=100");

    fireEvent.click(screen.getByRole("button", { name: "Any" }));
    expect(screen.getByRole("link", { name: /open upi app/i }).getAttribute("href")).not.toContain("am=");

    expect(screen.getByRole("link", { name: /buy me a coffee/i }).getAttribute("href")).toBe(
      "https://buymeacoffee.com/saunokroy",
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
