// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SupportButton } from "./SupportButton";

describe("SupportButton", () => {
  afterEach(() => {
    cleanup();
  });

  it("opens the UPI modal with copy, QR download, raw upi://pay link, and closes on Escape", () => {
    render(<SupportButton variant="hero" />);
    fireEvent.click(screen.getByRole("button", { name: /support everyday tamil/i }));

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("roysaunok@okaxis")).toBeTruthy();
    expect(screen.getByRole("img", { name: /upi qr code/i }).getAttribute("src")).toBe("/upi-qr.jpg");
    expect(screen.getByRole("link", { name: /save qr/i }).getAttribute("download")).toBe(
      "everyday-tamil-upi-qr.jpg",
    );

    const upiHref = screen.getByRole("link", { name: /open upi app/i }).getAttribute("href");
    expect(upiHref).toBe("upi://pay?pa=roysaunok@okaxis&pn=Saunok&cu=INR");

    expect(screen.getByRole("link", { name: /buy me a coffee/i }).getAttribute("href")).toBe(
      "https://buymeacoffee.com/saunokroy",
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
