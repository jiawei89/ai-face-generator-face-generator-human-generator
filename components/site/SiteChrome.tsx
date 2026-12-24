"use client";
// The site's shared chrome: the header and footer every page renders. The
// brand carries the way home; the nav is the visitor's jobs; the footer
// lists every page of the site in columns. The header's right end carries the
// visitor's account: the Sign in with Google control when signed out, the
// account menu when signed in.
import { usePathname } from "next/navigation";
import { Brand, Footer, Header } from "../Layout";
import { AccountArea } from "../AccountArea";
import { uiStringsFor } from "../../lib/ui-strings";

export function SiteHeader({
  config,
  currentPath,
}: {
  config: {
    nav?: { label: string; href: string }[];
    brandLogo?: string | null;
    brandName?: string;
  };
  currentPath?: string;
}) {
  const ui = uiStringsFor();
  const pathname = usePathname();
  const path = currentPath ?? pathname ?? "";
  const nav = config.nav ?? [];
  const brandName = config.brandName ?? "AI Face Generator";
  return (
    <>
      <a className="ss-skip" href="#main">
        {ui.skipToContent}
      </a>
      <Header
        brand={
          <Brand
            name={brandName}
            logo={
              config.brandLogo ? (
                <img src={config.brandLogo} alt="" width={28} height={28} />
              ) : undefined
            }
          />
        }
        links={nav.map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={path === item.href ? "page" : undefined}
          >
            {item.label}
          </a>
        ))}
        menuLabel={ui.menuOpen}
        actions={<AccountArea />}
      />
    </>
  );
}

export function SiteFooter({
  config,
}: {
  config: {
    footerGroups?: { title: string; links: { label: string; href: string }[] }[];
    footerNote?: string | null;
    contactEmail?: string | null;
  };
}) {
  const groups = config.footerGroups ?? [];
  const contactEmail = config.contactEmail;
  return (
    <Footer
      smallprint={
        <>
          {config.footerNote}
          {contactEmail ? (
            <>
              {" · "}
              <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
            </>
          ) : null}
        </>
      }
    >
      {groups.map((group) => (
        <div key={group.title} className="ss-footer-col">
          <h2 className="ss-footer-head">{group.title}</h2>
          <ul className="ss-footer-links">
            {group.links.map((link) => (
              <li key={link.href}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Footer>
  );
}
