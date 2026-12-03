import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createDefaultChartSettings } from "../../domain/chart-settings/chart-settings.defaults";
import { PriceScaleContextMenu } from "./price-scale-context-menu";

describe("PriceScaleContextMenu", () => {
  it("applies supported scale modes and closes after a selection", async () => {
    const user = userEvent.setup();
    const settings = createDefaultChartSettings();
    const onUpdate = vi.fn();
    const onClose = vi.fn();
    render(<PriceScaleContextMenu settings={settings} position={{ x: 20, y: 20 }} onUpdate={onUpdate} onOpenSettings={vi.fn()} onClose={onClose} />);
    expect(screen.getByRole("menuitem", { name: "Reset price scale" })).toHaveFocus();

    await user.click(screen.getByRole("menuitemradio", { name: "Logarithmic" }));
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ scales: expect.objectContaining({ price: expect.objectContaining({ mode: "logarithmic" }) }) }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("exposes label and line submenus with real toggles and explicit unsupported states", async () => {
    const user = userEvent.setup();
    const settings = createDefaultChartSettings();
    const onUpdate = vi.fn();
    render(<PriceScaleContextMenu settings={settings} position={{ x: 20, y: 20 }} onUpdate={onUpdate} onOpenSettings={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByRole("menuitemcheckbox", { name: /Lock price\/bar ratio/ })).toBeDisabled();
    await user.click(screen.getByRole("menuitem", { name: /Labels/ }));
    await user.click(screen.getByRole("menuitemcheckbox", { name: /Last price label/ }));
    expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({ scales: expect.objectContaining({ price: expect.objectContaining({ showLastValue: false }) }) }));

    await user.click(screen.getByRole("menuitem", { name: /Lines/ }));
    await user.click(screen.getByRole("menuitemcheckbox", { name: /Horizontal grid/ }));
    expect(onUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ scales: expect.objectContaining({ grid: expect.objectContaining({ horizontal: false }) }) }));
  });

  it("opens the settings category and closes on Escape", async () => {
    const user = userEvent.setup();
    const onOpenSettings = vi.fn();
    const onClose = vi.fn();
    render(<PriceScaleContextMenu settings={createDefaultChartSettings()} position={{ x: 20, y: 20 }} onUpdate={vi.fn()} onOpenSettings={onOpenSettings} onClose={onClose} />);
    await user.click(screen.getByRole("menuitem", { name: "More settings…" }));
    expect(onOpenSettings).toHaveBeenCalledOnce();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });
});
