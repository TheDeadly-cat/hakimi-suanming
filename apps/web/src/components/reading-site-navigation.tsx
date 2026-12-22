import { createContext, useContext, useLayoutEffect, useState, type Dispatch, type SetStateAction } from "react";
import { CASE_REVISION_ROUTE } from "../lib/app-route-patterns";
import { AppLink } from "../lib/router";
import { revealReadingSection } from "./reading-section-navigation";

const sections = [
  { id: "reading-birth", label: "我的命盘" },
  { id: "reading-natal", label: "我的解读" },
  { id: "reading-outlook", label: "大运流年" }
] as const;
type SectionId = typeof sections[number]["id"];
export type ReadingDestination = { owner: string; href: string; person?: string };
export const ReadingSiteContext = createContext<{
  pathname: string; search: string;
  register: Dispatch<SetStateAction<ReadingDestination | null>>;
} | null>(null);

function sectionElement(id: SectionId) {
  if (id === "reading-birth") {
    const reading = document.getElementById("reading-natal");
    if (reading) return reading.querySelector<HTMLElement>(".reading-birth-chart-target")
      ?? (reading.querySelector('[aria-busy="true"]') ? null : document.getElementById(id));
  }
  return document.getElementById(id);
}

function goToSection(id: SectionId) {
  const element = sectionElement(id);
  const target = element && revealReadingSection(element.id);
  if (!target) return false;
  if (target instanceof HTMLDetailsElement) target.open = true;
  const focus = target instanceof HTMLDetailsElement ? target.querySelector("summary") ?? target : target;
  focus.focus({ preventScroll: true });
  focus.scrollIntoView?.({ block: "start" });
  return true;
}

/** The home page supplies only a verified previous reading. A live chart
 * registers itself after loading. No guess based on last edit or last save. */
export function CurrentReadingNavigation({ href, person }: { href?: string; person?: string }) {
  const site = useContext(ReadingSiteContext);
  useLayoutEffect(() => {
    if (!site) return;
    const { pathname, search, register } = site;
    if (href ? !["/", "/reports"].includes(pathname) || !CASE_REVISION_ROUTE.test(href) : !CASE_REVISION_ROUTE.test(pathname)) return;
    const item = { owner: pathname + search, href: href ?? pathname + search, person };
    register(item);
    return () => register(current => current === item ? null : current);
  }, [site, href, person]);
  return null;
}

export function ReadingSectionLinks({ href, here }: { href: string; here: boolean }) {
  const [active, setActive] = useState<SectionId>("reading-natal");
  useLayoutEffect(() => {
    if (!here) return;
    let frame = 0;
    const track = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const top = (document.querySelector(".reading-site-header")?.getBoundingClientRect().bottom ?? 0) + 52;
        const passed = (id: SectionId) => {
          const node = sectionElement(id);
          return node && node.getClientRects().length && node.getBoundingClientRect().top <= top;
        };
        setActive(passed("reading-outlook") ? "reading-outlook" : passed("reading-birth") ? "reading-birth" : "reading-natal");
      });
    };
    window.addEventListener("scroll", track, { passive: true });
    window.addEventListener("resize", track);
    return () => {
      window.removeEventListener("scroll", track);
      window.removeEventListener("resize", track);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [here, href]);
  useLayoutEffect(() => {
    if (!here) return;
    const goal = sections.find(section => "#" + section.id === window.location.hash);
    if (!goal || window.history.state?.__hakimiRelationshipPeriod?.step) return;
    // Cross-page links arrive before the asynchronous reading has mounted.
    // Same-page jumps below intentionally leave the monthly history intact.
    const frame = window.requestAnimationFrame(() => {
      if (window.location.hash === "#" + goal.id && goToSection(goal.id)) setActive(goal.id);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [here, href]);
  return <>{sections.map(({ id, label }) =>
    <AppLink key={id} href={href + "#" + id} aria-current={here && active === id ? "location" : undefined}
      navigationOptions={{ focus: false, scroll: false }}
      onClick={event => {
        if (!here || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        if (!goToSection(id)) return;
        event.preventDefault();
        setActive(id);
      }}>{label}</AppLink>
  )}</>;
}
