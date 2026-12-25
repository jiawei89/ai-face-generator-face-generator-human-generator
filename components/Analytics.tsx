"use client";

// The site's analytics tags (lib/site-config.json "analyticsTags"), loaded by
// the live page. Renders nothing; on a production build only
// (NEXT_PUBLIC_BUILD_ENV, inlined at compile time — preview builds never load
// measurement, matching isPreviewDeployment()) the effect reads the tags and
// appends each vendor's bootstrap with document.createElement("script"), as
// owner-accounts.md prescribes. Every URL named here is a measurement host the
// production CSP already allows (worker.mjs withMeasurementHosts and the
// dist/__shipsite/csp.json host list); a tag the config does not carry loads
// nothing. Plausible's src is read from the config, never written here.
import { useEffect } from "react";
import { siteConfig } from "@/lib/site-config";

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
    clarity: ((...args: unknown[]) => void) & { q?: unknown[] };
  }
}

export default function Analytics() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    const tags = siteConfig.analyticsTags;
    if (!tags) return;
    // Pages served cross-origin isolated (the face-tool pages, worker.mjs
    // ISOLATED_TOOL_ROUTES) cannot load a subresource from a host that does
    // not send Cross-Origin-Resource-Policy: googletagmanager.com,
    // static.cloudflareinsights.com and the Plausible host all send
    // CORP: cross-origin; clarity.ms does not, so its tag is skipped there
    // instead of logging blocked requests. Non-isolated pages load every tag.
    const isolated = typeof self !== "undefined" && self.crossOriginIsolated;
    const append = (src: string, attrs: Record<string, string> = {}) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      for (const [key, value] of Object.entries(attrs)) script.setAttribute(key, value);
      document.head.appendChild(script);
    };

    // GA4: dataLayer + gtag bootstrap as ordinary code, then the loader.
    if (tags.ga4) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = (...args: unknown[]) => {
        window.dataLayer.push(args);
      };
      window.gtag("js", new Date());
      window.gtag("config", tags.ga4);
      append(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    // Microsoft Clarity.
    if (tags.clarity && !isolated) {
      window.clarity = window.clarity || function clarity(...args: unknown[]) {
        (window.clarity.q = window.clarity.q || []).push(args);
      };
      window.clarity.q = window.clarity.q || [];
      append(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    // Google Tag Manager.
    if (tags.gtm) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      append(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    // Cloudflare Web Analytics beacon.
    if (tags.cloudflare) {
      append("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    // Plausible: the src comes from the config.
    if (tags.plausible?.src) {
      append(tags.plausible.src, tags.plausible.domain ? { "data-domain": tags.plausible.domain } : {});
    }
  }, []);
  return null;
}
