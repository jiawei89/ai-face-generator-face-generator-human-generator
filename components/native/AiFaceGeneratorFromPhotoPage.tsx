// The "ai face generator from photo" guide: the approved copy answers the
// search's three questions honestly (yes — photo-guided, not photo-converted;
// via the on-site generator's parameters; free, no upload, no login) and walks
// a reproducible route back to the tool page. Same chrome, type, palette and
// section system as the other guide pages — pure content, no tool, no sign-in.
import { Closing, Faq, Points, Section, inline } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "../../lib/content";

const CLOSING_ID = "try-it";

// The walkthrough's screenshot slot: the guide describes the run in text and
// leaves one visible placeholder where the capture of the embedded tool goes.
function WalkthroughFigure() {
  return (
    <figure
      style={{
        margin: "0",
        padding: "1.25rem",
        background: "var(--surface-alt, rgba(127, 127, 127, 0.12))",
        border: "1px dashed var(--line, rgba(127, 127, 127, 0.4))",
        borderRadius: "var(--radius, 10px)",
        textAlign: "center",
      }}
    >
      <p style={{ margin: 0, color: "var(--text-muted, inherit)", fontSize: "0.875rem", lineHeight: 1.55 }}>
        Screenshot placeholder — the embedded generator right after Generate:
        the finished portrait in the viewport, its seed printed beneath it.
        Replace with a real capture of the tool page before release.
      </p>
    </figure>
  );
}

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
        <Points ordered={section.id === "how-to" || section.id === "walkthrough"}
          items={section.items.map((item) => ({ title: item.title, text: item.body }))} />
      ) : null}
      {section.id === "walkthrough" ? <WalkthroughFigure /> : null}
    </Section>
  );
}

export default function AiFaceGeneratorFromPhotoPage({ route, content, config }: NativeRouteProps) {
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
        <Section id="from-photo-hero" level={1} title={content.h1} lead={content.heroText || undefined}>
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
