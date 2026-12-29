// The pricing page: tiers side by side with the monthly/yearly toggle, the
// comparison table, then billing questions. Every tier the site sells carries
// its own checkout link (the monthly and the yearly cards alike — the period
// toggle only switches which set shows), and every card keeps the approved
// copy's own sentences.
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
        {/* The paid plans' impression mark: the selling funnel (lib/shipsite-funnel.js)
            reports paywall_shown once this block is on screen, so "saw the paid cards"
            is counted. Each paid card's one action is its own checkout link. */}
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
              name="Pro"
              price={<><span>$1</span> <s className="ss-plan-period">$9.99</s></>}
              period="per month"
              terms="then $9.99/mo — first month $1 for new customers, cancel anytime."
              features={["Sharper, print-ready exports of any face you generate", "Batch ZIP downloads — a whole set in one go", "Reproduce any face later from its seed", "Commercial-use proof with every image"]}
              billing="month"
              action={
                <a className="ss-primary" href="/api/pay/checkout?plan=pro" data-shipsite-cta="true" data-shipsite-moment="pricing" data-shipsite-checkout="true" data-shipsite-offer="pro" data-product="pro">
                  Get Pro — $1 first month
                </a>
              }
            >
              <p className="ss-small" style={{ color: "var(--text-muted, inherit)", margin: "8px 0 0" }}>50 downloads a month · up to 2048 px</p>
            </PlanCard>
            <PlanCard
              name="Pro"
              price="$99"
              period="per year"
              terms="Billed once a year. Everything in Pro monthly on one yearly bill."
              features={["A full year of Pro — every export sharper, every set in one batch", "One bill a year, nothing to renew every month"]}
              billing="year"
              action={
                <a className="ss-primary" href="/api/pay/checkout?plan=pro-annual" data-shipsite-cta="true" data-shipsite-moment="pricing" data-shipsite-checkout="true" data-shipsite-offer="pro-annual" data-product="pro-annual">
                  Get Pro yearly
                </a>
              }
            >
              <p className="ss-small" style={{ color: "var(--text-muted, inherit)", margin: "8px 0 0" }}>About $8.25 a month — two months free against paying monthly</p>
            </PlanCard>
            <PlanCard
              name="Studio"
              price="$19.99"
              period="per month"
              terms="For teams that ship faces daily, cancel anytime."
              features={["Build a face library for every project — four times the downloads", "Favorites and team sharing keep every set organized", "Everything in Pro included: 2048 px exports, batch ZIPs, commercial-use proof"]}
              billing="month"
              action={
                <a className="ss-primary" href="/api/pay/checkout?plan=studio" data-shipsite-cta="true" data-shipsite-moment="pricing" data-shipsite-checkout="true" data-shipsite-offer="studio" data-product="studio">
                  Get Studio
                </a>
              }
            >
              <p className="ss-small" style={{ color: "var(--text-muted, inherit)", margin: "8px 0 0" }}>200 downloads a month · up to 2048 px</p>
            </PlanCard>
            <PlanCard
              name="Studio"
              price="$199"
              period="per year"
              terms="A year at $199 works out to about $16.60 a month for the same monthly download allowance."
              features={["A year of face libraries for every project, shared with your team", "One bill a year — no monthly renewals to track"]}
              billing="year"
              action={
                <a className="ss-primary" href="/api/pay/checkout?plan=studio-annual" data-shipsite-cta="true" data-shipsite-moment="pricing" data-shipsite-checkout="true" data-shipsite-offer="studio-annual" data-product="studio-annual">
                  Get Studio yearly
                </a>
              }
            >
              <p className="ss-small" style={{ color: "var(--text-muted, inherit)", margin: "8px 0 0" }}>Two months free against paying monthly</p>
            </PlanCard>
            <PlanCard
              name="Face Pack - 20"
              price="$19"
              period="once"
              terms="A one-time purchase, no subscription. Good for a single project."
              features={["20 sharp 2048 px downloads for one project", "Pay once, never expires — use them whenever the project needs them"]}
              action={
                <a className="ss-primary" href="/api/pay/checkout?plan=face-pack" data-shipsite-cta="true" data-shipsite-moment="pricing" data-shipsite-checkout="true" data-shipsite-offer="face-pack" data-product="face-pack">
                  Buy Face Pack — $19
                </a>
              }
            >
              <p className="ss-small" style={{ color: "var(--text-muted, inherit)", margin: "8px 0 0" }}>20 downloads · up to 2048 px</p>
            </PlanCard>
          </Plans>
          </div>
        </Section>
        {/* The way to manage or cancel a subscription — the billing portal.
            With no session the Worker's /api/pay/portal first asks for sign-in,
            then opens the payment platform's portal for this buyer. */}
        <Section id="manage" title="Manage your subscription" lead="Already on a paid plan? The billing portal is where you change your payment method or cancel your plan — you keep access until the period you paid for ends.">
          <a className="ss-primary" href="/api/pay/portal" data-shipsite-billing-portal="true">
            Manage or cancel your subscription
          </a>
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
