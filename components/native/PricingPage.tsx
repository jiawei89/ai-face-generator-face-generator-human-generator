// The pricing page: tiers side by side with the monthly/yearly toggle, the
// comparison table, then billing questions. Checkout is not connected at
// launch, so no card carries a buy action; the page says so in one line and
// every card keeps the approved copy's own sentences.
import { Faq, PlanCard, Plans, Section, inline } from "../Layout";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { uiStringsFor } from "../../lib/ui-strings";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "../../lib/content";

type PlanTable = {
  columns: readonly string[];
  rows: ReadonlyArray<{ cells: readonly string[] }>;
  lastCheckedAt?: string;
  caption?: string;
};

const CHECKED_PREFIX = "Prices checked";

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor();
  const sections = content.sections ?? [];
  const plans = sections.find((section) => section.id === "plans");
  const comparison = sections.find((section) => section.id === "comparison");
  const billingQuestions = sections.find((section) => section.id === "faq");
  const table = (comparison as unknown as { table?: PlanTable } | undefined)?.table;
  const faq = content.faq ?? [];

  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <Section id="pricing-hero" level={1} title={content.h1} lead={content.heroText} />
        <Section id="plans" title={plans?.title} lead={plans?.body}>
          <p className="ss-plans-note">{ui.plansPending}</p>
          <Plans
            periods={{ month: ui.billingMonthly, year: ui.billingYearly, label: ui.billingPeriodsLabel }}
            defaultPeriod="month"
          >
            <PlanCard
              name="Free"
              price="$0"
              terms="The generator as you already know it: free, no sign-up, runs in your browser."
              features={["Watermark-free PNG downloads", "Start from the homepage"]}
              featured
            />
            <PlanCard
              name="Pro"
              price="$1"
              period="first month"
              terms="New customers pay $1 for the first month, then $9.99/month, cancel anytime."
              features={["50 downloads a month", "Up to 2048 px"]}
              billing="month"
            />
            <PlanCard
              name="Pro yearly"
              price="$8.25"
              period="per month"
              terms="Billed $99 yearly. Save 17% against the monthly plan."
              features={["50 downloads a month", "Up to 2048 px", "One yearly bill"]}
              billing="year"
            />
            <PlanCard
              name="Studio"
              price="$19.99"
              period="per month"
              terms="For teams that ship faces daily, cancel anytime."
              features={["200 downloads a month", "Up to 2048 px"]}
              billing="month"
            />
            <PlanCard
              name="Studio yearly"
              price="$16.58"
              period="per month"
              terms="Billed $199 yearly. Save 17% against monthly."
              features={["200 downloads a month", "Up to 2048 px", "Billed once a year"]}
              billing="year"
            />
            <PlanCard
              name="Face Pack – 20"
              price="$19"
              period="once"
              terms="A one-time purchase, no subscription. Good for a single project."
              features={["20 downloads", "Up to 2048 px"]}
            />
          </Plans>
        </Section>
        {comparison && table ? (
          <Section id="comparison" title={comparison.title} lead={comparison.body}>
            <div className="ss-scroll">
              <table>
                {table.caption ? <caption>{table.caption}</caption> : null}
                <thead>
                  <tr>
                    <th scope="col">{table.columns[0]}</th>
                    {table.columns.slice(1).map((column) => (
                      <th scope="col" key={column}>
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row, index) => (
                    <tr key={row.cells[0] ?? index}>
                      <th scope="row">{row.cells[0]}</th>
                      {table.columns.slice(1).map((_, cellIndex) => (
                        <td key={cellIndex}>{row.cells[cellIndex + 1] ?? "—"}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {table.lastCheckedAt ? (
              <p className="ss-plans-note">
                {CHECKED_PREFIX} <time dateTime={table.lastCheckedAt}>19 December 2026</time>.
              </p>
            ) : null}
          </Section>
        ) : null}
        {billingQuestions && faq.length ? (
          <Section id="billing-questions" title={billingQuestions.title} lead={billingQuestions.body}>
            <Faq items={faq.map((item) => ({ question: item.question, answer: item.answer }))} />
          </Section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
