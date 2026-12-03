import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createDefaultChartSettings } from "@/features/market/domain/chart-settings/chart-settings.defaults";
import { ChartSettingsDialog } from "./chart-settings-dialog";

describe("ChartSettingsDialog", () => {
  it("shows all seven categories and keeps the dialog open while navigating", async () => {
    const user = userEvent.setup();
    const settings = createDefaultChartSettings();
    render(<ChartSettingsDialog draft={settings} persistenceWarning={null} onChange={vi.fn()} onApply={vi.fn()} onCancel={vi.fn()} />);

    const navigation = screen.getByRole("navigation", { name: "Chart settings categories" });
    expect(within(navigation).getAllByRole("button")).toHaveLength(7);
    await user.click(within(navigation).getByRole("button", { name: "Symbol" }));
    expect(screen.getByText(/This category will be enabled in a later configuration stage/)).toBeInTheDocument();
    await user.click(within(navigation).getByRole("button", { name: "Canvas" }));
    expect(screen.getByRole("dialog", { name: "Chart settings" })).toBeInTheDocument();
    expect(screen.getByLabelText("Background color")).toBeInTheDocument();
  });

  it("emits real canvas setting changes and exposes apply/cancel actions", async () => {
    const user = userEvent.setup();
    const settings = createDefaultChartSettings();
    const onChange = vi.fn();
    const onApply = vi.fn();
    const onCancel = vi.fn();
    render(<ChartSettingsDialog draft={settings} persistenceWarning="Storage warning" onChange={onChange} onApply={onApply} onCancel={onCancel} />);

    await user.click(screen.getByRole("checkbox", { name: "Horizontal lines" }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      scales: expect.objectContaining({ grid: expect.objectContaining({ horizontal: false }) }),
    }));
    expect(screen.getByRole("status")).toHaveTextContent("Storage warning");

    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("cancels on Escape and backdrop interaction", () => {
    const onCancel = vi.fn();
    const { container } = render(<ChartSettingsDialog draft={createDefaultChartSettings()} persistenceWarning={null} onChange={vi.fn()} onApply={vi.fn()} onCancel={onCancel} />);
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledOnce();
    fireEvent.mouseDown(container.firstElementChild as HTMLElement, { target: container.firstElementChild });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});
