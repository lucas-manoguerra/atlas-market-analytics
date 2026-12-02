"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Code2, FlaskConical, PanelsTopLeft, TrendingUp } from "lucide-react";

type BottomTab = "screener" | "pine" | "strategy" | "trading";

const TABS: Array<{ id: BottomTab; label: string; icon: typeof TrendingUp }> = [
  { id: "screener", label: "Stock Screener", icon: TrendingUp },
  { id: "pine", label: "Pine Editor", icon: Code2 },
  { id: "strategy", label: "Strategy Tester", icon: FlaskConical },
  { id: "trading", label: "Trading Panel", icon: PanelsTopLeft },
];

export function BottomPanel() {
  const [activeTab, setActiveTab] = useState<BottomTab>("screener");
  const [expanded, setExpanded] = useState(false);

  return (
    <section className={expanded ? "workspace-bottom-panel expanded" : "workspace-bottom-panel"}>
      <div className="bottom-panel-tabs" role="tablist" aria-label="Analysis panels">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            className={activeTab === id ? "bottom-panel-tab active" : "bottom-panel-tab"}
            onClick={() => { setActiveTab(id); setExpanded(true); }}
            key={id}
          >
            <Icon size={13} /> {label}
          </button>
        ))}
        <button
          type="button"
          className="bottom-panel-expand"
          onClick={() => setExpanded((value) => !value)}
          aria-label={expanded ? "Collapse bottom panel" : "Expand bottom panel"}
        >
          {expanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>
      </div>
      {expanded ? (
        <div className="bottom-panel-content" role="tabpanel">
          <strong>{TABS.find((tab) => tab.id === activeTab)?.label}</strong>
          <span>This workspace module is scaffolded. Its data and interaction model will be added in a dedicated feature.</span>
        </div>
      ) : null}
    </section>
  );
}
