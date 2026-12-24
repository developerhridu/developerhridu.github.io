"use client";

import { useRef } from "react";
import { useInView, useReducedMotion } from "framer-motion";
import { Boxes, Database, Gauge, History, ListOrdered, MonitorSmartphone, Plane, ShieldCheck } from "lucide-react";
import type { ServiceIconKey } from "@/lib/iconKeys";

type NodeId = "app" | "gateway" | "legacy" | "services" | "partners" | "cache" | "queue" | "database";

const NODES: Record<NodeId, { label: string; icon: typeof Boxes }> = {
  app: { label: "Web & mobile", icon: MonitorSmartphone },
  gateway: { label: "API gateway", icon: ShieldCheck },
  legacy: { label: "Legacy .NET", icon: History },
  services: { label: "Microservices", icon: Boxes },
  partners: { label: "Partner APIs", icon: Plane },
  cache: { label: "Redis cache", icon: Gauge },
  queue: { label: "Message queue", icon: ListOrdered },
  database: { label: "Database", icon: Database },
};
const NODE_IDS = Object.keys(NODES) as NodeId[];

/** Connections, in the direction data travels. `owner` is the part whose highlight also lights it. */
const EDGES: { from: NodeId; to: NodeId; owner: NodeId }[] = [
  { from: "app", to: "gateway", owner: "gateway" },
  { from: "gateway", to: "services", owner: "services" },
  { from: "legacy", to: "services", owner: "legacy" },
  { from: "services", to: "partners", owner: "partners" },
  { from: "services", to: "cache", owner: "cache" },
  { from: "services", to: "queue", owner: "queue" },
  { from: "services", to: "database", owner: "database" },
  { from: "queue", to: "database", owner: "queue" },
];

/** Parts lit for each expertise card, by the card's icon in services.json, so cards that are
 *  renamed or added in the admin panel still light something sensible. */
const FOCUS: Record<ServiceIconKey, NodeId[]> = {
  server: ["app", "gateway"],
  layers: ["services", "queue"],
  plug: ["partners"],
  gauge: ["cache"],
  "shield-check": ["gateway"],
  "refresh-cw": ["legacy"],
  database: ["database"],
};

interface Layout {
  width: number;
  height: number;
  node: { width: number; height: number };
  fontSize: number;
  /** Centre of each part. */
  at: Record<NodeId, [x: number, y: number]>;
}

/** Tall version, beside the cards on large screens. */
const TALL: Layout = {
  width: 460,
  height: 500,
  node: { width: 122, height: 72 },
  fontSize: 14,
  at: {
    app: [230, 44],
    gateway: [230, 176],
    legacy: [67, 312],
    services: [230, 312],
    partners: [393, 312],
    cache: [67, 452],
    queue: [230, 452],
    database: [393, 452],
  },
};

/** Short version, above the cards on phones and tablets. */
const SHORT: Layout = {
  width: 360,
  height: 262,
  node: { width: 98, height: 52 },
  fontSize: 11.5,
  at: {
    app: [53, 32],
    gateway: [180, 32],
    partners: [307, 32],
    legacy: [53, 131],
    services: [180, 131],
    cache: [307, 131],
    queue: [105, 230],
    database: [255, 230],
  },
};

/** Line between two parts: straight across a row, otherwise a curve between top and bottom edges. */
function edgePath({ at, node }: Layout, from: NodeId, to: NodeId): string {
  const [x1, y1] = at[from];
  const [x2, y2] = at[to];
  if (y1 === y2) {
    const side = Math.sign(x2 - x1) * (node.width / 2);
    return `M${x1 + side},${y1} L${x2 - side},${y2}`;
  }
  const reach = node.width / 2 - 18;
  const lean = Math.max(-reach, Math.min(reach, x2 - x1));
  const down = Math.sign(y2 - y1) * (node.height / 2);
  const middle = (y1 + y2) / 2;
  return `M${x1 + lean},${y1 + down} C${x1 + lean},${middle} ${x2},${middle} ${x2},${y2 - down}`;
}

function DiagramSvg({ layout, lit, moving, className }: { layout: Layout; lit: NodeId[]; moving: boolean; className: string }) {
  const { width, height, node, fontSize, at } = layout;
  const iconSize = fontSize * 1.6;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={`overflow-visible ${className}`} aria-hidden="true">
      {EDGES.map(({ from, to, owner }, index) => {
        const path = edgePath(layout, from, to);
        const active = lit.includes(owner);
        return (
          <g key={`${from}-${to}`}>
            <path
              d={path}
              fill="none"
              strokeWidth={active ? 2 : 1.25}
              strokeDasharray="4 5"
              className={`transition-[stroke,stroke-width] duration-500 ${active ? "stroke-accent" : "stroke-muted/40"}`}
            />
            {/* Requests travelling along the line. */}
            {moving && (
              <circle r={active ? 4.5 : 3} className={`fill-accent transition-opacity duration-500 ${active ? "opacity-100" : "opacity-60"}`}>
                <animateMotion path={path} dur="2.2s" begin={`${-index * 0.55}s`} repeatCount="indefinite" />
              </circle>
            )}
          </g>
        );
      })}

      {NODE_IDS.map((id) => {
        const { label, icon: Icon } = NODES[id];
        const [x, y] = at[id];
        const active = lit.includes(id);
        return (
          <g
            key={id}
            data-lit={active || undefined}
            className={`transition-[filter] duration-500 ${active ? "[filter:drop-shadow(0_0_8px_color-mix(in_srgb,var(--accent)_60%,transparent))]" : ""}`}
          >
            <rect
              x={x - node.width / 2}
              y={y - node.height / 2}
              width={node.width}
              height={node.height}
              rx={12}
              strokeWidth={active ? 2 : 1}
              className={`fill-surface transition-[stroke] duration-500 ${active ? "stroke-accent" : "stroke-border"}`}
            />
            <rect
              x={x - node.width / 2}
              y={y - node.height / 2}
              width={node.width}
              height={node.height}
              rx={12}
              className={`fill-accent transition-opacity duration-500 ${active ? "opacity-15" : "opacity-0"}`}
            />
            <Icon x={x - iconSize / 2} y={y - iconSize * 0.95} width={iconSize} height={iconSize} className="text-accent" />
            <text
              x={x}
              y={y + fontSize * 1.45}
              textAnchor="middle"
              fontSize={fontSize}
              className={`font-medium transition-[fill] duration-500 ${active ? "fill-foreground" : "fill-muted"}`}
            >
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Looping picture of the kind of system the expertise cards describe: requests flow from an
 * app through a gateway to microservices and on to their data and partners. The parts that
 * match `focus` (a card's icon key) light up. Drawn as SVG so it follows the site theme.
 */
export default function ExpertiseDiagram({ focus }: { focus?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const moving = !useReducedMotion() && inView;
  const lit = focus && focus in FOCUS ? FOCUS[focus as ServiceIconKey] : [];

  return (
    <div
      ref={ref}
      role="img"
      aria-label="Diagram: web and mobile requests pass through an API gateway to microservices, which use a Redis cache, a message queue, a database and partner APIs, and replace a legacy .NET system."
    >
      <DiagramSvg layout={SHORT} lit={lit} moving={moving} className="mx-auto w-full max-w-lg lg:hidden" />
      <DiagramSvg layout={TALL} lit={lit} moving={moving} className="hidden w-full lg:block" />
    </div>
  );
}
