"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { engagementModules, engagementPage } from "@/lib/engagement-schema";

const HEARTBEAT_MS = 15_000;
const MAX_VIEW_MS = 24 * 60 * 60 * 1_000;
const MIN_VISIBLE_FRACTION = 0.25;

function visibleModules(allowed: Readonly<Record<string, string>>) {
  const visible = new Set<string>();
  const viewport = window.visualViewport;
  const left = viewport?.offsetLeft ?? 0;
  const top = viewport?.offsetTop ?? 0;
  const width = viewport?.width ?? document.documentElement.clientWidth;
  const height = viewport?.height ?? document.documentElement.clientHeight;
  const hidden = '[inert], [aria-hidden="true"]';
  const nativeDialog = window.CSS?.supports?.("selector(dialog:modal)") ? "dialog:modal" : "dialog[open]";
  const modal = Array.from(document.querySelectorAll<HTMLElement>(
    `${nativeDialog}, [role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]`,
  )).reverse().find(element => element.getClientRects().length > 0
    && !element.closest(hidden) && getComputedStyle(element).visibility === "visible");

  for (const element of document.querySelectorAll<HTMLElement>("[data-engagement-module]")) {
    const name = element.dataset.engagementModule;
    if (!name || !Object.hasOwn(allowed, name) || visible.has(name)) continue;
    if (element.closest(hidden) || (modal && !modal.contains(element))) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    const overlapX = Math.min(left + width, rect.right) - Math.max(left, rect.left);
    const overlapY = Math.min(top + height, rect.bottom) - Math.max(top, rect.top);
    // Use the smaller of the section and the viewport so long forms qualify on phones.
    if (overlapX >= MIN_VISIBLE_FRACTION * Math.min(width, rect.width)
      && overlapY >= MIN_VISIBLE_FRACTION * Math.min(height, rect.height)
      && getComputedStyle(element).visibility === "visible") {
      visible.add(name);
    }
  }
  return visible;
}

export function EngagementTracker() {
  const pathname = usePathname();

  useEffect(() => {
    const page = engagementPage(pathname);
    if (!page || !window.crypto.randomUUID) return;
    const allowed = engagementModules[page];
    let viewId: string | undefined;
    let activeMs = 0;
    const modules: Record<string, number> = {};
    let visible = new Set<string>();
    let active = false;
    let away = false;
    let lastTick = performance.now();
    let frame = 0;
    let lastQueued = "";

    function accrue() {
      const now = performance.now();
      if (active) {
        // A suspended device may wake without having delivered its blur/visibility event.
        const elapsed = Math.min(now - lastTick, HEARTBEAT_MS * 2, MAX_VIEW_MS - activeMs);
        activeMs += elapsed;
        for (const name of visible) modules[name] += elapsed;
      }
      lastTick = now;
    }

    function publish() {
      if (!viewId) return;
      const rounded = Object.fromEntries(
        Object.entries(modules).map(([name, duration]) => [name, Math.floor(duration)]),
      );
      const payload = JSON.stringify({ viewId, page, activeMs: Math.floor(activeMs), modules: rounded });
      if (payload === lastQueued) return;
      lastQueued = payload;
      // keepalive delivers the final snapshot across unload without sending cookies or full URLs.
      void fetch("/api/engagement", {
        method: "POST",
        body: payload,
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        credentials: "omit",
        referrerPolicy: "strict-origin",
      }).then((response) => {
        if (!response.ok && lastQueued === payload) lastQueued = "";
      }).catch(() => {
        if (lastQueued === payload) lastQueued = "";
      });
    }

    function pause() {
      accrue();
      active = false;
      publish();
    }

    function foreground() {
      return !away && document.visibilityState === "visible" && document.hasFocus();
    }

    function refresh() {
      if (!foreground()) {
        pause();
        return;
      }
      accrue();
      active = true;
      visible = visibleModules(allowed);
      for (const name of visible) modules[name] ??= 0;
      if (!viewId) {
        viewId = window.crypto.randomUUID();
        publish();
      }
    }

    function scheduleRefresh() {
      if (!frame && foreground()) {
        frame = window.requestAnimationFrame(() => {
          frame = 0;
          refresh();
        });
      }
    }

    function visibilityChanged() {
      if (foreground()) scheduleRefresh();
      else pause();
    }

    function pageHidden() {
      away = true;
      pause();
    }

    function pageShown() {
      away = false;
      scheduleRefresh();
    }

    const changes = new MutationObserver(scheduleRefresh);
    changes.observe(document.body, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: ["data-engagement-module", "aria-hidden", "aria-modal", "inert", "hidden", "open", "style", "class"],
    });
    const resizes = new ResizeObserver(scheduleRefresh);
    resizes.observe(document.body);
    const heartbeat = window.setInterval(() => {
      refresh();
      publish();
    }, HEARTBEAT_MS);
    window.addEventListener("scroll", scheduleRefresh, { capture: true, passive: true });
    window.addEventListener("resize", scheduleRefresh);
    window.visualViewport?.addEventListener("resize", scheduleRefresh);
    window.visualViewport?.addEventListener("scroll", scheduleRefresh);
    window.addEventListener("focus", scheduleRefresh);
    window.addEventListener("blur", pause);
    window.addEventListener("pagehide", pageHidden);
    window.addEventListener("pageshow", pageShown);
    document.addEventListener("visibilitychange", visibilityChanged);
    scheduleRefresh();

    return () => {
      pause();
      changes.disconnect();
      resizes.disconnect();
      window.clearInterval(heartbeat);
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", scheduleRefresh, true);
      window.removeEventListener("resize", scheduleRefresh);
      window.visualViewport?.removeEventListener("resize", scheduleRefresh);
      window.visualViewport?.removeEventListener("scroll", scheduleRefresh);
      window.removeEventListener("focus", scheduleRefresh);
      window.removeEventListener("blur", pause);
      window.removeEventListener("pagehide", pageHidden);
      window.removeEventListener("pageshow", pageShown);
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [pathname]);

  return null;
}
