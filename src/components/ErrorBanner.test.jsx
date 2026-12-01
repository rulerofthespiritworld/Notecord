import { fireEvent, render, screen } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";

import { ErrorBanner } from "./ErrorBanner.jsx";

describe("ErrorBanner", () => {
  it("shows the failure message", () => {
    render(() => (
      <ErrorBanner failure={{ message: "backend offline" }} onDismiss={() => {}} />
    ));
    expect(screen.getByRole("alert")).toHaveTextContent("backend offline");
  });

  it("retries when a retry is available", () => {
    const onRetry = vi.fn();
    render(() => (
      <ErrorBanner failure={{ message: "offline" }} onRetry={onRetry} onDismiss={() => {}} />
    ));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("hides retry when there is nothing to retry", () => {
    render(() => (
      <ErrorBanner failure={{ message: "offline" }} onRetry={null} onDismiss={() => {}} />
    ));
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("dismisses", () => {
    const onDismiss = vi.fn();
    render(() => <ErrorBanner failure={{ message: "offline" }} onDismiss={onDismiss} />);
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("renders nothing without a failure", () => {
    render(() => <ErrorBanner failure={null} onDismiss={() => {}} />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
