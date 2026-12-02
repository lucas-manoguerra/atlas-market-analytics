"use client";

import {
  ArrowUpRight,
  Brush,
  Crosshair,
  Eye,
  Magnet,
  Minus,
  MousePointer2,
  MoveHorizontal,
  Pencil,
  Ruler,
  Shapes,
  Text,
  Trash2,
  type LucideIcon,
} from "lucide-react";

export type DrawingTool =
  | "cursor"
  | "crosshair"
  | "trendline"
  | "horizontal"
  | "fib"
  | "brush"
  | "text"
  | "measure"
  | "magnet"
  | "hide"
  | "delete";

interface DrawingToolbarProps {
  activeTool: DrawingTool;
  onSelect: (tool: DrawingTool) => void;
}

const TOOL_GROUPS: Array<Array<{ id: DrawingTool; label: string; icon: LucideIcon }>> = [
  [
    { id: "cursor", label: "Cursor", icon: MousePointer2 },
    { id: "crosshair", label: "Crosshair", icon: Crosshair },
  ],
  [
    { id: "trendline", label: "Trend line", icon: ArrowUpRight },
    { id: "horizontal", label: "Horizontal line", icon: Minus },
    { id: "fib", label: "Fibonacci retracement", icon: Shapes },
    { id: "brush", label: "Brush", icon: Brush },
    { id: "text", label: "Text note", icon: Text },
    { id: "measure", label: "Measure", icon: Ruler },
  ],
  [
    { id: "magnet", label: "Magnet mode", icon: Magnet },
    { id: "hide", label: "Hide drawings", icon: Eye },
    { id: "delete", label: "Remove drawings", icon: Trash2 },
  ],
];

export function DrawingToolbar({ activeTool, onSelect }: DrawingToolbarProps) {
  return (
    <aside className="drawing-toolbar" aria-label="Chart drawing tools">
      {TOOL_GROUPS.map((group, groupIndex) => (
        <div className="drawing-tool-group" key={groupIndex}>
          {group.map(({ id, label, icon: Icon }) => (
            <button
              className={activeTool === id ? "drawing-tool active" : "drawing-tool"}
              type="button"
              key={id}
              title={label}
              aria-label={label}
              aria-pressed={activeTool === id}
              onClick={() => onSelect(id)}
            >
              <Icon size={17} strokeWidth={1.6} />
            </button>
          ))}
        </div>
      ))}
      <div className="drawing-toolbar-spacer" />
      <button
        className={activeTool === "trendline" ? "drawing-tool active" : "drawing-tool"}
        type="button"
        title="More drawing tools"
        aria-label="More drawing tools"
        onClick={() => onSelect("trendline")}
      >
        <MoveHorizontal size={16} strokeWidth={1.6} />
      </button>
      <button className="drawing-tool" type="button" title="Drawing templates" aria-label="Drawing templates">
        <Pencil size={16} strokeWidth={1.6} />
      </button>
    </aside>
  );
}
