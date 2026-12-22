// The designer landing route: the approved copy pairs the "ai generated faces
// for design" use case with the site's own generator, preset for design work
// (adult faces, neutral expressions, the first face drawn on open). Same
// chrome, type, palette and section system as the other pages — pure content
// plus the embedded FaceTool. No new tool, no sign-in, no checkout.
import { Closing, Faq, Points, Section, inline } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import type { UiStrings } from "../../lib/ui-strings";
import { FaceTool } from "./FaceTool";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "../../lib/content";

const GENERATOR_ID = "generator";
const CLOSING_ID = "keep-generating";

function renderSection(section: PageSection, cta: { label: string; href: string } | undefined, ui: UiStrings) {
  if (section.id === CLOSING_ID) {
    return (
      <Closing key={section.id} id={section.id} title={section.title}
        line={section.body ? inline(section.body) : undefined}
        action={cta ? <a className="ss-primary ss-closing-link" href={cta.href}>{cta.label}</a> : undefined} />
    );
  }
  const hasList = Boolean(section.items?.length);
  return (
    <Section key={section.id} id={section.id} title={section.title}
      lead={section.body && hasList ? section.body : undefined}>
      {section.body && !hasList ? <p>{inline(section.body)}</p> : null}
      {section.id === GENERATOR_ID ? (
        <FaceTool
          ui={ui}
          variant="parametric"
          id="ai-design-face-tool"
          capability="design-face"
          designPreset={{ age: "middle", emotion: "neutral" }}
          autoRun
        />
      ) : null}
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
  const primaryCta = ctas.find((cta) => cta.primary) ?? ctas[0];
  // The page hands the visitor on to the random-face route, so the closing
  // action is that route's own call to action, not the hero's.
  const closingCta = ctas.find((cta) => cta.href.startsWith("/random-face-generator/")) ?? primaryCta;
  const secondaryCta = ctas.find((cta) => !cta.primary && cta !== primaryCta && cta !== closingCta);
  const before = sections.filter((section) => section.id !== CLOSING_ID);
  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <Section id="ai-faces-for-design-hero" level={1} title={content.h1} lead={content.heroText || undefined}>
          <div className="ss-closing-action">
            {primaryCta ? (
              <a className="ss-primary ss-closing-link" href={primaryCta.href}>{primaryCta.label}</a>
            ) : null}
            {secondaryCta ? (
              <a className="ss-secondary" href={secondaryCta.href}>{secondaryCta.label}</a>
            ) : null}
          </div>
        </Section>
        {before.map((section) => renderSection(section, undefined, ui))}
        {content.faq?.length ? (
          <Section id="faq" title={ui.faqTitle}>
            <Faq items={content.faq.map((item) => ({ question: item.question, answer: item.answer }))} />
          </Section>
        ) : null}
        {closing ? renderSection(closing, closingCta, ui) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
