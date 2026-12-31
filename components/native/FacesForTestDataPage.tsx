// The test-data guide: the approved copy explains how this site's generator
// serves software test fixtures — reproducible seeds, watermark-free
// downloads, no sign-up — in the same chrome, type, palette and section
// system as the other guides. Pure content — no tool, no sign-in, no checkout.
import { Closing, Faq, Points, Section, inline } from "../Layout";
import SectionTable from "./SectionTable";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "../../lib/content";

const CLOSING_ID = "start-generating";

function renderSection(section: PageSection, cta: { label: string; href: string } | undefined) {
  if (section.id === CLOSING_ID) {
    const action = section.cta ?? cta;
    return (
      <Closing key={section.id} id={section.id} title={section.title}
        line={section.body ? inline(section.body) : undefined}
        action={action ? <a className="ss-primary ss-closing-link" href={action.href}>{action.label}</a> : undefined} />
    );
  }
  const hasList = Boolean(section.items?.length);
  return (
    <Section key={section.id} id={section.id} title={section.title}
      lead={section.body && hasList ? section.body : undefined}>
      {section.body && !hasList ? <p>{inline(section.body)}</p> : null}
      {section.items?.length ? (
        <Points
          items={section.items.map((item) => ({ title: item.title, text: item.body }))}
        />
      ) : null}
      {section.table ? <SectionTable table={section.table} /> : null}
    </Section>
  );
}

export default function FacesForTestDataPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor();
  const sections = content.sections ?? [];
  const closing = sections.find((section) => section.id === CLOSING_ID);
  const ctas = content.ctas ?? [];
  const primaryCta = ctas.find((cta) => cta.primary) ?? ctas[0];
  const secondaryCta = ctas.find((cta) => !cta.primary && cta !== primaryCta);
  const before = sections.filter((section) => section.id !== CLOSING_ID);
  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <Section id="faces-for-test-data-hero" level={1} title={content.h1} lead={content.heroText || undefined}>
          <div className="ss-closing-action">
            {primaryCta ? (
              <a className="ss-primary ss-closing-link" href={primaryCta.href}>{primaryCta.label}</a>
            ) : null}
            {secondaryCta ? (
              <a className="ss-secondary" href={secondaryCta.href}>{secondaryCta.label}</a>
            ) : null}
          </div>
        </Section>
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
        {closing ? renderSection(closing, primaryCta) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
