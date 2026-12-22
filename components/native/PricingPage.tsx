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
  caption?: string;
};

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  const ui = uiStringsFor();
  const sections = content.sections ?? [];
  const plans = sections.find((section) => section.id === "plans");
  const comparison = sections.find((section) => section.id === "comparison");
  const billingQuestions = sections.find((section) => section.id === "faq");
  const table = (comparison as unknown as { table?: PlanTable } | undefined)?.table;
  const faq = content.faq ?? [];
  const soon = <span className="ss-plan-rec">Coming soon</span>;

  return (
    <>
      <SiteHeader config={config} currentPath={route.path} />
      <main id="main">
        <Section id="pricing-hero" level={1} title={content.h1} lead={content.heroText} />
        {content.updated ? (
          <p className="ss-updated">
            <time dateTime={content.updatedISO}>{`Last updated ${content.updated}`}</time>
          </p>
        ) : null}
        <Section id="plans" title={plans?.title} lead={plans?.body}>
          <p className="ss-plans-note">{ui.plansPending}</p>
        {/* The paid plans' impression mark: the selling funnel (lib/shipsite-funnel.js)
            reports paywall_shown once this block is on screen, so "saw the paid cards"
            is counted. Measurement only: no card here carries a checkout control. */}
        <div data-shipsite-paywall data-shipsite-moment="pricing">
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
              name={<>Pro {soon}</>}
              price="$9.99"
              period="per month"
              terms="First month $1 for new customers, then the regular monthly price, cancel anytime."
              features={["50 downloads a month", "Up to 2048 px"]}
              billing="month"
            />
            <PlanCard
              name={<>Pro {soon}</>}
              price="$99"
              period="per year"
              terms="Billed once a year. Everything in Pro monthly on one yearly bill."
              features={["Up to 2048 px", "One yearly bill"]}
              billing="year"
            />
            <PlanCard
              name={<>Studio {soon}</>}
              price="$19.99"
              period="per month"
              terms="For teams that ship faces daily, cancel anytime."
              features={["200 downloads a month", "Up to 2048 px"]}
              billing="month"
            />
            <PlanCard
              name={<>Studio {soon}</>}
              price="$199"
              period="per year"
              terms="A year at $199 works out to about $16.60 a month for the same monthly download allowance."
              features={["Up to 2048 px", "Billed once a year"]}
              billing="year"
            />
            <PlanCard
              name={<>Face Pack - 20 {soon}</>}
              price="$19"
              period="once"
              terms="A one-time purchase, no subscription. Good for a single project."
              features={["20 downloads", "Up to 2048 px"]}
            />
          </Plans>
          </div>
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
          </Section>
        ) : null}
        {billingQuestions && faq.length ? (
          <Section id="faq" title={billingQuestions.title} lead={billingQuestions.body}>
            <Faq items={faq.map((item) => ({ question: item.question, answer: item.answer }))} />
          </Section>
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
