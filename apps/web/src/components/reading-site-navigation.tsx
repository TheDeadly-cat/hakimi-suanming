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
export type ReadingDestination = { owner: string; href: string };
export const ReadingSiteContext = createContext<{
  pathname: string; search: string;
  register: Dispatch<SetStateAction<ReadingDestination | null>>;
} | null>(null);

function goToSection(id: SectionId) {
  // The overview already contains interactive pillars. In a topic or a
  // month, the same chart is still available under the birth disclosure.
  const target = id === "reading-birth" && document.querySelector<HTMLElement>("#reading-natal .reading-birth-chart-target")
    || revealReadingSection(id);
  if (!target) return false;
  if (target instanceof HTMLDetailsElement) target.open = true;
  const focus = target instanceof HTMLDetailsElement ? target.querySelector("summary") ?? target : target;
  focus.focus({ preventScroll: true });
  focus.scrollIntoView?.({ block: "start" });
  return true;
}

/** The home page supplies only a verified previous reading. A live chart
 * registers itself after loading. No guess based on last edit or last save. */
export function CurrentReadingNavigation({ href }: { href?: string }) {
  const site = useContext(ReadingSiteContext);
  useLayoutEffect(() => {
    if (!site) return;
    const { pathname, search, register } = site;
    if (href ? pathname !== "/" || !CASE_REVISION_ROUTE.test(href) : !CASE_REVISION_ROUTE.test(pathname)) return;
    const item = { owner: pathname + search, href: href ?? pathname + search };
    register(item);
    return () => register(current => current === item ? null : current);
  }, [site, href]);
  return null;
}

export function ReadingSectionLinks({ href, here }: { href: string; here: boolean }) {
  const [active, setActive] = useState<SectionId>("reading-natal");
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
