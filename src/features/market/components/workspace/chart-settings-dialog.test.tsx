import { useState } from "react";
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
    expect(screen.getByRole("heading", { name: "Candles" })).toBeInTheDocument();
    await user.click(within(navigation).getByRole("button", { name: "Canvas" }));
    expect(screen.getByRole("dialog", { name: "Chart settings" })).toBeInTheDocument();
    expect(screen.getByLabelText("Background color")).toBeInTheDocument();
  });

  it("exposes symbol candle styling, precision and timezone controls without faking data adjustments", async () => {
    const user = userEvent.setup();
    const settings = createDefaultChartSettings();
    const onChange = vi.fn();
    function StatefulDialog() {
      const [draft, setDraft] = useState(settings);
      return <ChartSettingsDialog draft={draft} persistenceWarning={null} onChange={(next) => { onChange(next); setDraft(next); }} onApply={vi.fn()} onCancel={vi.fn()} />;
    }
    render(<StatefulDialog />);
    await user.click(screen.getByRole("button", { name: "Symbol" }));

    expect(screen.getByRole("checkbox", { name: "Color bars based on previous close" })).toBeInTheDocument();
    expect(screen.getByLabelText("Body bullish color")).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Customize body" }));
    fireEvent.change(screen.getByLabelText("Body bullish color"), { target: { value: "#123456" } });
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({
      symbol: expect.objectContaining({ candles: expect.objectContaining({ body: expect.objectContaining({ enabled: true, colors: { up: "#123456", down: "#f23645" } }) }) }),
    }));
    expect(screen.getByRole("checkbox", { name: "Use settlement as daily close" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Adjust for contract changes" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Price precision" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Chart time zone" })).toBeInTheDocument();

    await user.selectOptions(screen.getByRole("combobox", { name: "Price precision" }), "4");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ symbol: expect.objectContaining({ precision: 4 }) }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Chart time zone" }), "America/New_York");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ symbol: expect.objectContaining({ timeZone: "America/New_York" }) }));
  });

  it.each([
    ["trading", "Trading", /read-only public market data/, /Trading Panel tab is a layout scaffold/],
    ["alerts", "Alerts", /alert-rule engine/, /Alert toolbar action is an informational placeholder/],
    ["events", "Events", /No earnings, dividends or economic-calendar event feed/, /no event markers/],
  ] as const)("keeps %s category honest until its product capability exists", (category, title, summary, capability) => {
    render(<ChartSettingsDialog draft={createDefaultChartSettings()} persistenceWarning={null} initialCategory={category} onChange={vi.fn()} onApply={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    expect(screen.getByText(summary)).toBeInTheDocument();
    expect(screen.getByText(capability)).toBeInTheDocument();
    expect(screen.getByText("NOT IMPLEMENTED")).toBeInTheDocument();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
    expect(screen.queryAllByRole("combobox")).toHaveLength(0);
  });

  it("exposes the six independently configurable status-line fields", async () => {
    const user = userEvent.setup();
    const settings = createDefaultChartSettings();
    const onChange = vi.fn();
    render(<ChartSettingsDialog draft={settings} persistenceWarning={null} initialCategory="statusLine" onChange={onChange} onApply={vi.fn()} onCancel={vi.fn()} />);

    const fields = ["Symbol and instrument name", "Selected timeframe", "OHLC values", "Price change percentage", "24-hour volume", "Active indicator values"];
    for (const field of fields) expect(screen.getByRole("checkbox", { name: field })).toBeChecked();
    await user.click(screen.getByRole("checkbox", { name: "OHLC values" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ statusLine: expect.objectContaining({ showOhlc: false }) }));
  });

  it("exposes functional price, time and grid scale controls", async () => {
    const user = userEvent.setup();
    const settings = createDefaultChartSettings();
    const onChange = vi.fn();
    render(<ChartSettingsDialog draft={settings} persistenceWarning={null} initialCategory="scales" onChange={onChange} onApply={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "Price scale" })).toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox", { name: "Price scale mode" }), "percentage");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ scales: expect.objectContaining({ price: expect.objectContaining({ mode: "percentage" }) }) }));
    await user.click(screen.getByRole("checkbox", { name: "Automatic scale" }));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ scales: expect.objectContaining({ price: expect.objectContaining({ autoScale: false }) }) }));
    expect(screen.getByRole("checkbox", { name: /Lock price\/bar ratio/ })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: /High\/low labels/ })).toBeDisabled();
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
