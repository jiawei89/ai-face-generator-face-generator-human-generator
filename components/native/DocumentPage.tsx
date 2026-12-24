// Shared renderer for the legal documents (privacy, terms, cookies, refund):
// the document title as the page's h1, then the sections in the approved
// order, FAQ last when the document carries one. The footer lists the sibling
// documents; the body adds no card map of the site.
import { Faq, Points, Section, inline } from "../Layout";
import SectionTable from "./SectionTable";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "../../lib/content";

function DocSection({ section }: { section: PageSection }) {
  const hasList = Boolean(section.items?.length || section.steps?.length);
  return (
    <Section id={section.id} title={section.title} lead={section.body && hasList ? section.body : undefined}>
      {section.body && !hasList ? <p>{inline(section.body)}</p> : null}
      {section.table ? <SectionTable table={section.table} /> : null}
      {section.items?.length ? (
        <Points items={section.items.map((item) => ({ title: item.title, text: item.body }))} />
      ) : null}
      {section.steps?.length ? (
        <Points ordered items={section.steps.map((step) => ({ title: step.title, text: step.body }))} />
      ) : null}
    </Section>
  );
}

export default function DocumentPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor();
  const sections = content.sections ?? [];
  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <Section id="document" level={1} title={content.h1} lead={content.heroText || undefined} />
        {content.updated ? (
          <p className="ss-updated">
            <time dateTime={content.updatedISO}>{`Last updated ${content.updated}`}</time>
          </p>
        ) : null}
        {sections.map((section) => (
          <DocSection key={section.id} section={section} />
        ))}
        {content.faq?.length ? (
          <Section id="faq" title={ui.faqTitle}>
            <Faq items={content.faq.map((item) => ({ question: item.question, answer: item.answer }))} />
          </Section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
