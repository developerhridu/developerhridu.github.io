"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import type { Variants } from "framer-motion";
import type { RefObject } from "react";
import { Server, Layers, Plug, Gauge, ShieldCheck, RefreshCw, Database, CheckCircle2, Wrench } from "lucide-react";
import ExpertiseDiagram from "@/components/ui/ExpertiseDiagram";
import GlassCard from "@/components/ui/GlassCard";
import SectionHeading from "@/components/ui/SectionHeading";
import servicesData from "@/content/services.json";
import { getSectionCopy } from "@/lib/sections";
import { isPublished } from "@/lib/published";
import type { Service } from "@/types";
import type { ServiceIconKey } from "@/lib/iconKeys";
import { PAGE_CONTAINER } from "@/components/ui/PageContainer";

interface ServicesProps {
  showHeading?: boolean;
  noSection?: boolean;
  /** "h1" when this section is the whole page, so the page has one top-level heading. */
  headingAs?: "h1" | "h2";
}

const iconRegistry: Record<ServiceIconKey, typeof Server> = {
  server: Server,
  layers: Layers,
  plug: Plug,
  gauge: Gauge,
  "shield-check": ShieldCheck,
  "refresh-cw": RefreshCw,
  database: Database,
};

/** Icon keys come from services.json at runtime, so the lookup takes a plain string. */
function lookupServiceIcon(key: string | undefined) {
  return key && key in iconRegistry ? iconRegistry[key as ServiceIconKey] : undefined;
}

/** How long (ms) the spotlight rests on each card. */
const SPOTLIGHT_INTERVAL = 2500;
/** Delay (s) between neighbouring cards on entrance; restarts every row of the widest grid. */
const CARD_STAGGER = 0.12;
const GRID_COLUMNS = 2;

/** Card entrance; its icon and highlights follow, one after another. `custom` is the card's delay. */
const cardVariants: Variants = {
  hidden: { opacity: 0, y: 32 },
  show: (delay: number) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: "easeOut", delay, delayChildren: delay + 0.25, staggerChildren: 0.1 },
  }),
};
const iconVariants: Variants = {
  hidden: { opacity: 0, scale: 0.4 },
  show: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 320, damping: 14 } },
};
const highlightVariants: Variants = {
  hidden: { opacity: 0, x: -12 },
  show: { opacity: 1, x: 0, transition: { duration: 0.3, ease: "easeOut" } },
};

/** Reduced motion: the same states with no movement, delay or stagger. */
const instant: Variants = { hidden: { opacity: 1 }, show: { opacity: 1, x: 0, y: 0, scale: 1, transition: { duration: 0 } } };

/**
 * Moves a highlight from card to card while the grid is on screen, skipping cards that are
 * scrolled out of view (on phones only one or two fit). Returns the lit card's index, or null.
 */
function useSpotlight(gridRef: RefObject<HTMLDivElement | null>, enabled: boolean): number | null {
  const inView = useInView(gridRef);
  const running = enabled && inView;
  const [lit, setLit] = useState<number | null>(null);

  useEffect(() => {
    if (!running) return;
    const advance = () => {
      const cards = Array.from(gridRef.current?.children ?? []);
      const visible = cards.flatMap((card, index) => {
        const box = card.getBoundingClientRect();
        const middle = box.top + box.height / 2;
        return middle > 0 && middle < window.innerHeight ? [index] : [];
      });
      setLit((current) => visible.find((index) => index > (current ?? -1)) ?? visible[0] ?? null);
    };
    const timer = window.setInterval(advance, SPOTLIGHT_INTERVAL);
    return () => window.clearInterval(timer);
  }, [running, gridRef]);

  return running ? lit : null;
}

export default function Services({ showHeading = true, noSection = false, headingAs = "h2" }: ServicesProps) {
  const services = ((servicesData.services || []) as Service[]).filter(isPublished);
  const sectionCopy = getSectionCopy("services");
  const gridRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  /** Mouse over the grid: the hovered card takes over from the spotlight. */
  const [hovering, setHovering] = useState(false);
  const spotlight = useSpotlight(gridRef, !reduceMotion && !hovering);
  const [hovered, setHovered] = useState<number | null>(null);
  /** The card the diagram illustrates: the hovered one, otherwise the spotlit one. */
  const focused = hovered ?? spotlight;

  if (services.length === 0) return null;

  const content = (
    <>
      {showHeading && (
        <SectionHeading
          as={headingAs}
          eyebrow={sectionCopy.eyebrow}
          title={sectionCopy.title}
          subtitle={sectionCopy.subtitle}
        />
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-10">
        {/* Above the cards on small screens; on large ones, to their right and kept in view. */}
        <div className="lg:sticky lg:top-24 lg:order-last lg:self-start">
          <ExpertiseDiagram focus={focused === null ? undefined : services[focused]?.icon} />
        </div>

        <div
          ref={gridRef}
          data-cards
          className="grid gap-6 md:grid-cols-2"
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setHovering(true);
          }}
          onPointerLeave={() => {
            setHovering(false);
            setHovered(null);
          }}
        >
          {services.map((service, idx) => {
            const Icon = lookupServiceIcon(service.icon) ?? Wrench;
            const lit = spotlight === idx;
            return (
              <motion.div
                key={service.id}
                className="group"
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") setHovered(idx);
                }}
                data-spotlight={lit || undefined}
                custom={(idx % GRID_COLUMNS) * CARD_STAGGER}
                variants={reduceMotion ? instant : cardVariants}
                initial="hidden"
                whileInView="show"
                viewport={{ once: true, amount: 0.2 }}
              >
                <GlassCard
                  animate={false}
                  className="h-full flex flex-col motion-safe:group-hover:-translate-y-1.5 motion-safe:group-active:-translate-y-1.5"
                >
                  {/* Accent glow, faded in by opacity alone so the layout never shifts. */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-px rounded-xl border border-accent/70 bg-[radial-gradient(circle_at_top_left,color-mix(in_srgb,var(--accent)_14%,transparent),transparent_65%)] shadow-[0_0_32px_-6px_color-mix(in_srgb,var(--accent)_55%,transparent)] opacity-0 transition-opacity duration-700 group-data-[spotlight]:opacity-100 group-hover:opacity-100 group-hover:duration-300 group-active:opacity-100"
                  />
                  <motion.div variants={reduceMotion ? instant : iconVariants} className="w-fit mb-4">
                    <div className="p-3 bg-accent/10 rounded-lg transition duration-500 group-data-[spotlight]:bg-accent/25 group-hover:bg-accent/25 motion-safe:group-data-[spotlight]:scale-110 motion-safe:group-hover:scale-110 motion-safe:group-active:scale-110">
                      <Icon className="w-7 h-7 text-accent" />
                    </div>
                  </motion.div>
                  <h3 className="text-lg font-bold text-foreground mb-2">{service.title}</h3>
                  <p className="text-muted flex-1 mb-4">{service.description}</p>
                  {service.highlights && service.highlights.length > 0 && (
                    <ul className="space-y-1.5">
                      {service.highlights.map((highlight) => (
                        <motion.li
                          key={highlight}
                          variants={reduceMotion ? instant : highlightVariants}
                          className="flex items-center gap-2 text-sm text-foreground"
                        >
                          <CheckCircle2 className="w-4 h-4 text-accent shrink-0" />
                          {highlight}
                        </motion.li>
                      ))}
                    </ul>
                  )}
                </GlassCard>
              </motion.div>
            );
          })}
        </div>
      </div>
    </>
  );

  if (noSection) return content;

  return (
    <section id="services" className="py-20">
      <div className={PAGE_CONTAINER}>{content}</div>
    </section>
  );
}
