"use client";

import { useEffect, useRef, useState } from "react";
import type { ChartSettings } from "../../domain/chart-settings/chart-settings.types";

interface PriceScaleContextMenuProps {
  settings: ChartSettings;
  position: { x: number; y: number };
  onUpdate: (settings: ChartSettings) => void;
  onOpenSettings: () => void;
  onClose: () => void;
  submenuSide?: "left" | "right";
}

type Submenu = "labels" | "lines" | null;

export function PriceScaleContextMenu({ settings, position, onUpdate, onOpenSettings, onClose, submenuSide = "right" }: PriceScaleContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const [submenu, setSubmenu] = useState<Submenu>(null);
  const price = settings.scales.price;
  const grid = settings.scales.grid;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    menuRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus();
    const handlePointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) onCloseRef.current();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const updatePrice = (patch: Partial<typeof price>) => onUpdate({
    ...settings,
    scales: { ...settings.scales, price: { ...price, ...patch } },
  });
  const updateGrid = (patch: Partial<typeof grid>) => onUpdate({
    ...settings,
    scales: { ...settings.scales, grid: { ...grid, ...patch } },
  });
  const action = (callback: () => void) => {
    callback();
    onClose();
  };

  return (
    <div
      ref={menuRef}
      className={`price-scale-context-menu${submenuSide === "left" ? " submenu-left" : ""}`}
      role="menu"
      aria-label="Price scale options"
      style={{ left: position.x, top: position.y }}
    >
      <button type="button" role="menuitem" onClick={() => action(() => updatePrice({ autoScale: true, mode: "normal", inverted: false, lockPriceToBarRatio: false }))}>Reset price scale</button>
      <button type="button" role="menuitemcheckbox" aria-checked={price.autoScale} onClick={() => action(() => updatePrice({ autoScale: !price.autoScale }))}>
        <span>Automatic (fit data to screen)</span><span>{price.autoScale ? "✓" : ""}</span>
      </button>
      <button type="button" role="menuitemcheckbox" aria-checked={price.lockPriceToBarRatio} disabled title="The chart library does not expose a public price-to-bar ratio lock API.">
        Lock price/bar ratio <span>Unavailable</span>
      </button>
      <button type="button" role="menuitem" disabled title="Atlas currently renders one price pane and a separate volume scale.">Scale price chart only <span>Unavailable</span></button>
      <button type="button" role="menuitemcheckbox" aria-checked={price.inverted} onClick={() => action(() => updatePrice({ inverted: !price.inverted }))}>
        <span>Invert scale</span><span>{price.inverted ? "✓" : ""}</span>
      </button>

      <div className="price-scale-context-divider" />
      <span className="price-scale-context-heading">Scale mode</span>
      {(["normal", "percentage", "indexed-to-100", "logarithmic"] as const).map((mode) => (
        <button key={mode} type="button" role="menuitemradio" aria-checked={price.mode === mode} onClick={() => action(() => updatePrice({ mode }))}>
          <span>{mode === "indexed-to-100" ? "Indexed to 100" : mode[0]!.toUpperCase() + mode.slice(1)}</span><span>{price.mode === mode ? "✓" : ""}</span>
        </button>
      ))}

      <div className="price-scale-context-divider" />
      <button type="button" role="menuitem" onClick={() => action(() => updatePrice({ position: price.position === "right" ? "left" : "right" }))}>
        Move scale to the {price.position === "right" ? "left" : "right"}
      </button>
      <div className="price-scale-context-submenu">
        <button type="button" role="menuitem" aria-haspopup="true" aria-expanded={submenu === "labels"} onClick={() => setSubmenu((current) => current === "labels" ? null : "labels")}>Labels <span>›</span></button>
        {submenu === "labels" ? (
          <div className="price-scale-context-submenu-panel" role="group" aria-label="Price scale labels">
            <button type="button" role="menuitemcheckbox" aria-checked={price.showCurrentPriceLine} onClick={() => updatePrice({ showCurrentPriceLine: !price.showCurrentPriceLine })}><span>Current price line</span><span>{price.showCurrentPriceLine ? "✓" : ""}</span></button>
            <button type="button" role="menuitemcheckbox" aria-checked={price.showLastValue} onClick={() => updatePrice({ showLastValue: !price.showLastValue })}><span>Last price label</span><span>{price.showLastValue ? "✓" : ""}</span></button>
            <button type="button" role="menuitemcheckbox" aria-checked={price.showHighLowLabels} disabled title="High/low labels require a chart primitive not yet implemented."><span>High/low labels</span><span>Unavailable</span></button>
          </div>
        ) : null}
      </div>
      <div className="price-scale-context-submenu">
        <button type="button" role="menuitem" aria-haspopup="true" aria-expanded={submenu === "lines"} onClick={() => setSubmenu((current) => current === "lines" ? null : "lines")}>Lines <span>›</span></button>
        {submenu === "lines" ? (
          <div className="price-scale-context-submenu-panel" role="group" aria-label="Chart lines">
            <button type="button" role="menuitemcheckbox" aria-checked={grid.horizontal} onClick={() => updateGrid({ horizontal: !grid.horizontal })}><span>Horizontal grid</span><span>{grid.horizontal ? "✓" : ""}</span></button>
            <button type="button" role="menuitemcheckbox" aria-checked={grid.vertical} onClick={() => updateGrid({ vertical: !grid.vertical })}><span>Vertical grid</span><span>{grid.vertical ? "✓" : ""}</span></button>
            <button type="button" role="menuitemcheckbox" aria-checked={price.showCurrentPriceLine} onClick={() => updatePrice({ showCurrentPriceLine: !price.showCurrentPriceLine })}><span>Current price line</span><span>{price.showCurrentPriceLine ? "✓" : ""}</span></button>
          </div>
        ) : null}
      </div>
      <div className="price-scale-context-divider" />
      <button type="button" role="menuitem" onClick={onOpenSettings}>More settings…</button>
    </div>
  );
}
