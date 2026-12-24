// The home page: the face generator is the first screen (H1, tool, intro under
// it), then the page's sections in the approved order, the FAQ, and the one
// closing action back to the tool.
import { Closing, Faq, HeroTool, Points, Section, inline } from "../Layout";
import SectionTable from "./SectionTable";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import { FaceTool } from "./FaceTool";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "../../lib/content";

const CLOSING_ID = "start-generating";

function renderSection(section: PageSection, cta: { label: string; href: string } | undefined) {
  if (section.id === CLOSING_ID) {
    return (
      <Closing key={section.id} id={section.id} title={section.title} line={inline(section.body)}
        action={cta ? <a className="ss-primary ss-closing-link" href={cta.href}>{cta.label}</a> : undefined} />
    );
  }
  return (
    <Section key={section.id} id={section.id} title={section.title} lead={section.body ? undefined : undefined}>
      {section.body ? <p>{inline(section.body)}</p> : null}
      {section.table ? <SectionTable table={section.table} /> : null}
      {section.steps?.length ? (
        <Points
          ordered
          items={section.steps.map((step) => ({ title: step.title, text: step.body }))}
        />
      ) : null}
      {section.items?.length ? (
        <Points items={section.items.map((item) => ({ title: item.title, text: item.body }))} />
      ) : null}
    </Section>
  );
}

export default function HomePage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor();
  const sections = content.sections ?? [];
  const closing = sections.find((section) => section.id === CLOSING_ID);
  const closingCta = (content.ctas ?? []).find((cta) => cta.primary) ?? (content.ctas ?? [])[0];
  const before = sections.filter((section) => section.id !== CLOSING_ID);
  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <HeroTool id="face-tool" title={content.h1} intro={content.heroText}>
          <FaceTool ui={ui} variant="parametric" id="face-tool" capability="face-generator" />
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
        {closing ? renderSection(closing, closingCta) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
