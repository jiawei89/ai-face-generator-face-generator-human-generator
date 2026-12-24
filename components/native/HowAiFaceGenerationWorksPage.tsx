// The how-it-works guide: the approved copy explains the seed-to-face
// pipeline this site's generators run, in the same chrome, palette and
// section system as the tool pages, and ends back at the random tool.
// Pure content — no tool, no sign-in, no checkout.
import { Closing, Faq, Points, Section, inline } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "../../lib/content";

const CLOSING_ID = "try-it";

// The hero promises four jumps (the pipeline, the training data, your
// controls, running in your browser); each maps to the section that answers
// it, rendered as an extra anchor beside the section's own id.
const SECTION_ANCHORS: Record<string, string> = {
  "seed-to-face": "pipeline",
  "not-real-people": "training-data",
  "browser-compute": "runs-in-your-browser",
  "seed-journey": "your-controls",
};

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
  const anchor = SECTION_ANCHORS[section.id];
  return (
    <Section key={section.id} id={section.id} title={section.title}
      lead={section.body && hasList ? section.body : undefined}>
      {anchor ? <span id={anchor} aria-hidden="true" /> : null}
      {section.body && !hasList ? <p>{inline(section.body)}</p> : null}
      {section.table ? (
        <table>
          {section.table.caption ? <caption>{section.table.caption}</caption> : null}
          <thead>
            <tr>{section.table.columns.map((column, ci) => <th key={ci} scope="col">{column}</th>)}</tr>
          </thead>
          <tbody>
            {section.table.rows.map((row, ri) => (
              <tr key={ri}>
                {row.cells.map((cell, ci) =>
                  ci === 0
                    ? <th key={ci} scope="row">{inline(cell)}</th>
                    : <td key={ci}>{inline(cell)}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {section.items?.length ? (
        <Points
          ordered={section.id === "seed-to-face" || section.id === "seed-journey"}
          items={section.items.map((item) => ({ title: item.title, text: item.body }))}
        />
      ) : null}
    </Section>
  );
}

export default function HowAiFaceGenerationWorksPage({ route, content, config }: NativeRouteProps) {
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
        <Section id="how-it-works-hero" level={1} title={content.h1} lead={content.heroText || undefined}>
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
