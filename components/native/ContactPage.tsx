// The contact page: the form lands where the eye does, directly under the
// page's title; the approved sections (what to write, what is out of scope)
// follow it. The form is the site's real way in — no address promises.
import { Points, Section, inline } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import { ContactForm } from "./ContactForm";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "../../lib/content";

function ContactSection({ section }: { section: PageSection }) {
  const hasList = Boolean(section.items?.length || section.steps?.length);
  const asTable = section.id === "what-to-write" && Boolean(section.items?.length);
  return (
    <Section id={section.id} title={section.title} lead={section.body && (hasList || asTable) ? section.body : undefined}>
      {section.body && !hasList && !asTable ? <p>{inline(section.body)}</p> : null}
      {asTable ? (
        // A screen's worth of prose reads as a scan problem: the same facts,
        // one row per kind of message, aligned where the eye can land on them.
        <table>
          <thead>
            <tr>
              <th scope="col">What you are writing about</th>
              <th scope="col">What makes it answerable</th>
            </tr>
          </thead>
          <tbody>
            {section.items?.map((item) => (
              <tr key={item.title}>
                <th scope="row">{item.title}</th>
                <td>{inline(item.body)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {!asTable && section.items?.length ? (
        <Points items={section.items.map((item) => ({ title: item.title, text: item.body }))} />
      ) : null}
    </Section>
  );
}

export default function ContactPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor();
  const sections = content.sections ?? [];
  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <Section id="contact-hero" level={1} title={content.h1} lead={content.heroText || undefined} />
        {content.updated ? (
          <p className="ss-updated">
            <time dateTime={content.updatedISO}>{`Last updated ${content.updated}`}</time>
          </p>
        ) : null}
        <Section id="write-to-us" title={ui.contactFormTitle}>
          <ContactForm />
          {config.contactEmail ? (
            <p>
              The form sends text only — it takes no attachments. To point at a broken result, link to a screenshot or describe what you saw in your message.
            </p>
          ) : null}
        </Section>
        {sections.map((section) => (
          <ContactSection key={section.id} section={section} />
        ))}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
