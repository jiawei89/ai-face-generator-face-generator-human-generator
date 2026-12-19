// Local stand-in for the selling funnel's delegate. The platform's build writes
// the real module fresh on every build (lib/shipsite-funnel.d.ts is its
// contract); this stand-in exists so a local `next build` resolves the import.
// It reports paywall_shown / cta_click from the data marks; the first install
// on a page wins, and a page with no marks stays silent.
export const eventAliases = {};

export function installShipsiteFunnel(track, mayReport) {
  if (typeof window === "undefined") return null;
  const w = window;
  if (w.__shipsiteFunnel) return w.__shipsiteFunnel;
  const report = (name, props) => {
    if (typeof mayReport === "function" && !mayReport()) return;
    track(name, props);
  };
  const propsOf = (el) => {
    const props = {};
    if (!el || !el.getAttribute) return props;
    for (const attr of el.attributes) {
      if (!attr.name.startsWith("data-")) continue;
      if (!/^(data-shipsite-(paywall|cta|moment|offer)|data-product|data-experiment|data-variant)$/.test(attr.name)) continue;
      const key = attr.name.replace(/^data-shipsite-/, "").replace(/-([a-z])/g, (m, c) => c.toUpperCase());
      props[key] = attr.value;
    }
    return props;
  };
  const seen = new WeakSet();
  const scan = () => {
    document.querySelectorAll("[data-shipsite-paywall]").forEach((el) => {
      if (seen.has(el) || el.closest("[hidden]")) return;
      seen.add(el);
      report("paywall_shown", propsOf(el));
    });
  };
  document.addEventListener("click", (event) => {
    const target = event.target;
    const el = target && target.closest ? target.closest("[data-shipsite-cta]") : null;
    if (el) report("cta_click", propsOf(el));
  }, true);
  const observer = new MutationObserver(scan);
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "data-shipsite-paywall"] });
  scan();
  const handle = { stop() { observer.disconnect(); } };
  w.__shipsiteFunnel = handle;
  return handle;
}
