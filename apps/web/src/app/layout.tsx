import { GitHubIcon, PageShell, SiteFooter, SiteHeader } from "@haruhimemoe/ui";
import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { SITE } from "@/lib/site";
import "./globals.css";

const nunito = Nunito({ subsets: ["latin"], variable: "--font-nunito", display: "swap" });

export const metadata: Metadata = {
  title: { default: `${SITE.name}: osu! profile widget for iPad`, template: `%s · ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
};

export const viewport: Viewport = {
  themeColor: "#232029",
  colorScheme: "dark",
};

function Brand() {
  return (
    <Link href="/" className="flex items-baseline gap-2 font-extrabold text-c1 text-lg">
      <span>
        osu<span className="text-h1">-</span>widget
      </span>
      <span lang="ja" aria-hidden="true" className="hidden font-bold text-c4 text-xs sm:inline">
        ウィジェット
      </span>
    </Link>
  );
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={nunito.variable}>
      <body className="bg-b5 font-sans text-c2 antialiased">
        <PageShell
          mainClassName="max-w-6xl"
          header={
            <SiteHeader
              brand={<Brand />}
              links={[
                { label: "Builder", href: "/builder/" },
                { label: "Install", href: "/install/" },
              ]}
              actions={
                <a
                  href={SITE.repoUrl}
                  aria-label="osu-widget on GitHub"
                  className="text-c3 transition-colors hover:text-c1"
                >
                  <GitHubIcon />
                </a>
              }
            />
          }
          footer={
            <SiteFooter
              columns={[
                {
                  title: "Widget",
                  items: [
                    { label: "Builder", href: "/builder/" },
                    { label: "Install guide", href: "/install/" },
                    { label: "Source code", href: SITE.repoUrl },
                    { label: "Report a problem", href: SITE.issuesUrl },
                  ],
                },
                {
                  title: "Elsewhere",
                  items: [
                    { label: "osu!", href: SITE.osuUrl },
                    { label: "Scriptable", href: SITE.scriptableUrl },
                    { label: "Scriptable on the App Store", href: SITE.scriptableAppStoreUrl },
                  ],
                },
              ]}
              sortLinks={false}
              parentLink={false}
              githubHref={SITE.repoUrl}
              githubLabel="osu-widget on GitHub"
              finePrint="Open source, MIT licensed. Not affiliated with osu! or ppy Pty Ltd."
            />
          }
        >
          {children}
        </PageShell>
      </body>
    </html>
  );
}
