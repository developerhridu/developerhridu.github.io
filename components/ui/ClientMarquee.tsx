"use client";

import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { getPublishedClients } from "@/lib/clients";
import type { Client } from "@/types";
import { primaryCoverImage } from "@/lib/coverImages";
import ClientPreviewCard, { CLIENT_PREVIEW_WIDTH } from "@/components/ui/ClientPreviewCard";
import { BAND_LOOP_SECONDS } from "@/lib/clientSpin";

type ClientWithLogo = Client & { image: string };

const CLIENTS_WITH_LOGOS: ClientWithLogo[] = getPublishedClients()
  .map((client) => ({ ...client, image: primaryCoverImage(client) }))
  .filter((client): client is ClientWithLogo => !!client.image);

const CHIP_CLASS =
  "flex items-center justify-center w-36 h-24 lg:w-48 lg:h-32 shrink-0 rounded-xl bg-white/90 px-4 py-3 transition-transform group-hover:scale-105";

/** Copies of the logo row laid end to end, enough to fill very wide screens while looping. */
const TRACK_COPIES = 3;
/** Delay (ms) before the preview closes after the mouse leaves, so it can cross onto the card. */
const PREVIEW_HIDE_DELAY = 140;

/** Drift until the track is measured; after that it is width / bandLoopSeconds. */
const FALLBACK_REST_SPEED = 40;
/** Pointer travel (px) after which a press counts as a spin, not a click. */
const DRAG_THRESHOLD = 6;
/** How quickly a flick slows back to the resting speed (per second). */
const FLICK_DAMPING = 1.4;
/** How quickly the band eases to a stop and back up to speed (per second). */
const EASE = 5;
/** Upper bound on flick speed (px/sec), so a hard swipe stays readable. */
const MAX_SPEED = 2600;

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  moved: boolean;
  velocity: number;
}

function LogoTrack({
  ariaHidden,
  activeSlug,
  onOpen,
  onNavigate,
  suppressClick,
}: {
  ariaHidden: boolean;
  activeSlug: string | null;
  onOpen: (client: ClientWithLogo) => void;
  onNavigate: () => void;
  suppressClick: () => boolean;
}) {
  return (
    <div className="flex items-start gap-12 pr-12 shrink-0" aria-hidden={ariaHidden || undefined}>
      {CLIENTS_WITH_LOGOS.map((client) => (
        <Link
          key={client.id}
          href={`/clients/${client.slug}`}
          tabIndex={ariaHidden ? -1 : undefined}
          draggable={false}
          className="group block shrink-0"
          // Mouse opens the preview on hover, so the click that follows navigates. Touch has
          // no hover, so the first tap opens the preview and the next one navigates.
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") onOpen(client);
          }}
          onFocus={() => onOpen(client)}
          onClick={(event) => {
            if (suppressClick()) {
              event.preventDefault();
              return;
            }
            if (activeSlug === client.slug) {
              onNavigate();
              return;
            }
            event.preventDefault();
            onOpen(client);
          }}
        >
          <span className={CHIP_CLASS}>
            <span className="relative block w-full h-full pointer-events-none">
              <Image src={client.image} alt="" fill sizes="(min-width: 1024px) 192px, 144px" className="object-contain" draggable={false} />
            </span>
          </span>
          <span className="mt-3 block text-center text-sm font-medium text-muted transition-colors group-hover:text-accent">
            {client.name}
          </span>
        </Link>
      ))}
    </div>
  );
}

/**
 * Horizontal client band for the hero: on every screen in list view, or only below `lg` when
 * the orbit is on (see lib/heroView.ts). It behaves like the orbit: it drifts on its own, can
 * be dragged or flicked to spin, pauses
 * while a preview is open, and shows the same preview card (logo, name, blurb, link).
 */
export default function ClientMarquee() {
  const [active, setActive] = useState<ClientWithLogo | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  /** Pixels scrolled, wrapped to one track's width so the loop is seamless. */
  const offsetRef = useRef(0);
  const speedRef = useRef(FALLBACK_REST_SPEED);
  /** Resting px/sec for the configured loop time, recomputed as the track is measured. */
  const restSpeedRef = useRef(FALLBACK_REST_SPEED);
  const dragRef = useRef<DragState | null>(null);
  /** True right after a drag, so the click it ends with doesn't open a client. */
  const suppressClickRef = useRef(false);
  /** Pointer resting over the band (mouse), which pauses the drift like hover used to. */
  const hoverRef = useRef(false);
  /** Mirrors `active` for the animation loop, which must not re-subscribe on every change. */
  const activeRef = useRef<ClientWithLogo | null>(null);
  const hideTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(hideTimerRef.current), []);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  // Drive the drift with rAF instead of a CSS animation, so dragging can move it too.
  useEffect(() => {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;

      const track = trackRef.current;
      const loopWidth = track ? track.scrollWidth / TRACK_COPIES : 0;
      // One loop of the track takes bandLoopSeconds, whatever the logo count.
      if (loopWidth > 0) restSpeedRef.current = loopWidth / BAND_LOOP_SECONDS;
      const restSpeed = restSpeedRef.current;

      if (!dragRef.current) {
        const paused = hoverRef.current || activeRef.current !== null;
        const target = reduceMotion || paused ? 0 : restSpeed;
        const speed = speedRef.current;
        // A flick coasts down gently; stopping and restarting eases quickly.
        const rate = speed > restSpeed * 1.05 && !paused ? FLICK_DAMPING : EASE;
        speedRef.current = speed + (target - speed) * Math.min(1, dt * rate);
        offsetRef.current += speedRef.current * dt;
      }

      if (track) {
        if (loopWidth > 0) offsetRef.current = ((offsetRef.current % loopWidth) + loopWidth) % loopWidth;
        track.style.transform = `translate3d(${-offsetRef.current}px, 0, 0)`;
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!active) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setActive(null);
    }
    function onPointerDownOutside(event: globalThis.PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setActive(null);
    }
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDownOutside);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDownOutside);
    };
  }, [active]);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastTime: performance.now(),
      moved: false,
      velocity: 0,
    };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (!drag.moved) {
      // Only start spinning once the pointer clearly moves sideways, so a tap still opens
      // a client and a vertical swipe still scrolls the page.
      const dx = Math.abs(event.clientX - drag.startX);
      const dy = Math.abs(event.clientY - drag.startY);
      if (dx < DRAG_THRESHOLD || dx <= dy) return;
      drag.moved = true;
      // Captured only once dragging, so a plain mouse click still reaches the logo link.
      event.currentTarget.setPointerCapture(event.pointerId);
      setActive(null);
    }

    const now = performance.now();
    const dx = event.clientX - drag.lastX;
    const dt = Math.max((now - drag.lastTime) / 1000, 0.001);
    offsetRef.current -= dx;
    drag.velocity = -dx / dt;
    drag.lastX = event.clientX;
    drag.lastTime = now;
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;

    if (drag.moved) {
      suppressClickRef.current = true;
      // Let the click that ends this drag through the handler, then re-enable clicks.
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
      // A flick forward coasts; dragging backwards just resumes the normal drift.
      const flick = Math.min(Math.abs(drag.velocity), MAX_SPEED);
      if (drag.velocity > 0 && flick > restSpeedRef.current) speedRef.current = flick;
    }
  }

  if (CLIENTS_WITH_LOGOS.length === 0) return null;

  return (
    <div className="mt-4" ref={containerRef}>
      <p className="text-center text-xs uppercase tracking-widest text-muted mb-4">
        Companies I&apos;ve worked with
      </p>

      <div
        className="relative"
        onPointerEnter={() => window.clearTimeout(hideTimerRef.current)}
        onPointerLeave={(event) => {
          if (event.pointerType !== "mouse") return;
          window.clearTimeout(hideTimerRef.current);
          hideTimerRef.current = window.setTimeout(() => setActive(null), PREVIEW_HIDE_DELAY);
        }}
        onBlur={(event) => {
          const next = event.relatedTarget;
          if (next && !event.currentTarget.contains(next)) setActive(null);
        }}
      >
        <div
          className="relative overflow-hidden marquee-fade cursor-grab active:cursor-grabbing touch-pan-y select-none"
          role="list"
          aria-label="Companies I've worked with"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") hoverRef.current = true;
          }}
          onPointerLeave={() => {
            hoverRef.current = false;
            // Released outside the band before a drag began: there will be no pointerup here.
            if (dragRef.current && !dragRef.current.moved) dragRef.current = null;
          }}
        >
          <div ref={trackRef} className="flex w-max will-change-transform">
            {Array.from({ length: TRACK_COPIES }, (_, copy) => (
              <LogoTrack
                key={copy}
                ariaHidden={copy > 0}
                activeSlug={active?.slug ?? null}
                onOpen={setActive}
                onNavigate={() => setActive(null)}
                suppressClick={() => suppressClickRef.current}
              />
            ))}
          </div>
        </div>

        {/* Sits above the band (outside the fade mask) so it isn't clipped and doesn't shift the page. */}
        <AnimatePresence>
          {active && (
            <motion.div
              key={active.id}
              role="tooltip"
              className="absolute bottom-full left-1/2 z-30 mb-3 -translate-x-1/2"
              style={{ width: CLIENT_PREVIEW_WIDTH }}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.16 }}
            >
              <ClientPreviewCard client={active} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
