// The route for "ai human generator": visitors want a person who does not
// exist, portrait first, free and without a login. The approved copy answers
// honestly (this engine synthesizes a portrait face from a seed and
// parameters; the full body is composed in the visitor's own editor) over the
// site's own engine, embedded with the homepage's parametric controls. Same
// chrome, type, palette and section system as the sibling tool pages — no new
// tool, no sign-in, no checkout.
import { Closing, Faq, HeroTool, Points, Section, inline } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import { FaceTool } from "./FaceTool";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "../../lib/content";

const GENERATOR_ID = "generator";
const CLOSING_ID = "generate";

function renderSection(
  section: PageSection,
  cta: { label: string; href: string } | undefined,
) {
  if (section.id === CLOSING_ID) {
    return (
      <Closing key={section.id} id={section.id} title={section.title}
        line={section.body ? inline(section.body) : undefined}
        action={cta ? <a className="ss-primary ss-closing-link" href={cta.href}>{cta.label}</a> : undefined} />
    );
  }
  const hasList = Boolean(section.items?.length);
  return (
    <Section key={section.id} id={section.id === GENERATOR_ID ? `${section.id}-notes` : section.id}
      title={section.title} lead={section.body && hasList ? section.body : undefined}>
      {section.body && !hasList ? <p>{inline(section.body)}</p> : null}
      {section.steps?.length ? (
        <Points
          ordered
          items={section.steps.map((step) => ({ title: step.title, text: step.body }))}
        />
      ) : null}
      {section.items?.length ? (
        <Points
          items={section.items.map((item) => ({ title: item.title, text: item.body }))}
        />
      ) : null}
    </Section>
  );
}

export default function AiHumanGeneratorPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor();
  const sections = content.sections ?? [];
  const closing = sections.find((section) => section.id === CLOSING_ID);
  const ctas = content.ctas ?? [];
  const closingCta = { label: ui.generate, href: `#${GENERATOR_ID}` };
  // The approved copy carries its own related-page links as markdown, which
  // inline() renders as anchors where the reader meets them mid-sentence.
  const before = sections.filter((section) => section.id !== CLOSING_ID);
  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        {/* P4/P2: the tool owns the first screen — the H1 and the generator,
            nothing else above it; the honest lede sits under the tool
            (HeroTool's intro), the reading below the fold. */}
        <HeroTool id={GENERATOR_ID} title={content.h1} intro={content.heroText || undefined}>
          {/* The page's one-line hint, right after the H1 and above the tool. */}
          {content.toolHint ? <p className="ss-tool-hint">{content.toolHint}</p> : null}
          <FaceTool
            ui={ui}
            variant="parametric"
            id="ai-human-tool"
            capability="face-generator"
            autoRun
          />
        </HeroTool>
        {content.updated ? (
          <p className="ss-updated">
            <time dateTime={content.updatedISO}>{`Last updated ${content.updated}`}</time>
          </p>
        ) : null}
        {before.map((section) => renderSection(section, ctas[0]))}
        {content.faq?.length ? (
          <Section id="faq" title={ui.faqTitle}>
            <Faq items={content.faq.map((item) => ({ question: item.question, answer: item.answer }))} />
          </Section>
        ) : null}
        {/* The page ends with its own closing section: one line and one action
            (the tool's verb) linking back to the generator above. */}
        {closing ? renderSection(closing, closingCta) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
