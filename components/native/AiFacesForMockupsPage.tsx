// The designer landing route: the approved copy pairs the "ai generated faces
// for design" use case with the site's own generator, preset for design work
// (adult faces, neutral expressions, the first face drawn on open). Same
// chrome, type, palette and section system as the other pages — pure content
// plus the embedded FaceTool. No new tool, no sign-in, no checkout.
import { Closing, Faq, HeroTool, Points, Section, inline } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import { FaceTool } from "./FaceTool";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "../../lib/content";

const GENERATOR_ID = "generator";
const CLOSING_ID = "keep-generating";

function renderSection(section: PageSection, cta: { label: string; href: string } | undefined) {
  if (section.id === CLOSING_ID) {
    return (
      <Closing key={section.id} id={section.id} title={section.title}
        line={section.body ? inline(section.body) : undefined}
        action={cta ? <a className="ss-primary ss-closing-link" href={cta.href.endsWith(`#${GENERATOR_ID}`) ? `#${GENERATOR_ID}` : cta.href}>{cta.label}</a> : undefined} />
    );
  }
  const hasList = Boolean(section.items?.length);
  return (
    // P4: the tool itself lives in the hero; the preset note stays below as reading.
    <Section key={section.id} id={section.id === GENERATOR_ID ? `${section.id}-notes` : section.id} title={section.title}
      lead={section.body && hasList ? section.body : undefined}>
      {section.body && !hasList ? <p>{inline(section.body)}</p> : null}
      {section.items?.length ? (
        <Points
          ordered={section.id === "workflow"}
          items={section.items.map((item) => ({ title: item.title, text: item.body }))}
        />
      ) : null}
    </Section>
  );
}

export default function AiFacesForMockupsPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor();
  const sections = content.sections ?? [];
  const closing = sections.find((section) => section.id === CLOSING_ID);
  const ctas = content.ctas ?? [];
  // The closing action is this page's own call to action — back to the tool
  // embedded here — not another route's. The random-face route stays linked
  // from the closing line itself.
  const closingCta = ctas.find((cta) => cta.href.endsWith(`#${GENERATOR_ID}`)) ?? ctas.find((cta) => cta.primary) ?? ctas[0];
  const before = sections.filter((section) => section.id !== CLOSING_ID);
  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        {/* P4/P2: the tool owns the first screen — the H1 and the generator,
            nothing else above it; the lede sits under it (HeroTool's intro),
            the preset explanation and licences below the fold. */}
        <HeroTool id={GENERATOR_ID} title={content.h1} intro={content.heroText || undefined}>
          <FaceTool
            ui={ui}
            variant="parametric"
            id="ai-design-face-tool"
            capability="design-face"
            designPreset={{ age: "middle", emotion: "neutral" }}
            autoRun
          />
        </HeroTool>
        {content.updated ? (
          <p className="ss-updated">
            <time dateTime={content.updatedISO}>{`Last updated ${content.updated}`}</time>
          </p>
        ) : null}
        {before.map((section) => renderSection(section, undefined))}
        {content.faq?.length ? (
          <Section id="faq" title={ui.faqTitle}>
            <Faq items={content.faq.map((item) => ({ question: item.question, answer: item.answer }))} />
          </Section>
        ) : null}
        {/* The page ends with its own closing section: one line and one action
            (the tool's verb) linking back to the tool embedded above. The
            random-face route stays linked from the closing line itself. */}
        {closing ? renderSection(closing, closingCta) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
