import { ButtonLink, Notice, PageHeader, SectionHeading, TextLink } from "@haruhimemoe/ui";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { JaLabel } from "@/components/JaLabel";
import { SCRIPT_NAME, SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Install",
  description: "How to install the osu! widget with Scriptable on an iPad, step by step.",
};

function Section({
  id,
  title,
  ja,
  children,
}: {
  id: string;
  title: string;
  ja?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div className="flex items-baseline gap-3">
        <SectionHeading id={id} anchor>
          {title}
        </SectionHeading>
        {ja && <JaLabel>{ja}</JaLabel>}
      </div>
      {children}
    </section>
  );
}

function Steps({ items }: { items: readonly ReactNode[] }) {
  return (
    <ol className="flex flex-col gap-3">
      {items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list of steps.
        <li key={i} className="flex gap-3">
          <span className="w-6 shrink-0 font-extrabold text-h1 text-sm tabular-nums">
            {String(i + 1).padStart(2, "0")}
          </span>
          <span className="text-c2">{item}</span>
        </li>
      ))}
    </ol>
  );
}

const b = (text: string) => <strong className="text-c1">{text}</strong>;

const PROBLEMS: readonly { says: string; fix: ReactNode }[] = [
  {
    says: "No config code…",
    fix: "The script has no settings. Copy the script again from the builder, or paste your config code into the widget's Parameter field.",
  },
  {
    says: "Config code: …",
    fix: "The code is damaged or incomplete. Copy it again from the builder; it must be one line starting with v1.",
  },
  {
    says: "This config code needs a newer version of the widget script.",
    fix: "Copy the script again from the builder to get the latest version.",
  },
  {
    says: "osu! user not found…",
    fix: "Check the account and game mode in the builder. Restricted accounts can't be shown.",
  },
  {
    says: "Too many requests / osu! is unavailable / The widget server has a problem",
    fix: "Nothing to do: the widget tries again by itself in about 15 minutes.",
  },
  {
    says: "The Internet connection appears to be offline. (or another network error from iPadOS, in your device's language)",
    fix: "The widget shows a network error only when it has never loaded your profile. Once it has, it keeps showing the last copy while offline.",
  },
  {
    says: "Use a Home Screen widget size.",
    fix: "Lock Screen widgets aren't supported. Add the widget to the home screen.",
  },
];

export default function InstallPage() {
  return (
    <div className="flex max-w-3xl flex-col gap-12">
      <PageHeader
        title="Install the widget"
        lead="About five minutes on your iPad. You need Scriptable, which is free, and your settings from the builder."
        actions={<ButtonLink href="/builder/">Open the builder</ButtonLink>}
      />

      <Section id="copy" title="Install by copying" ja="コピー">
        <p className="text-c3">The simplest way, done entirely on the iPad.</p>
        <Steps
          items={[
            <>
              Install <TextLink href={SITE.scriptableAppStoreUrl}>Scriptable</TextLink> from the App
              Store.
            </>,
            <>
              In the <TextLink href="/builder/">builder</TextLink>, pick your account and settings,
              then tap {b("Copy script")} under Install.
            </>,
            <>
              Open Scriptable, tap {b("+")} for a new script and paste. Tap the title at the top and
              name it {b(SCRIPT_NAME)}.
            </>,
            <>Tap {b("▶")} at the bottom: you'll see a preview of the widget.</>,
          ]}
        />
      </Section>

      <Section id="files" title="Install with a file" ja="ファイル">
        <p className="text-c3">Useful when you set things up on a computer.</p>
        <Steps
          items={[
            <>
              In the <TextLink href="/builder/">builder</TextLink>, tap {b("Download .js")}. You get{" "}
              {b(`${SCRIPT_NAME}.js`)}.
            </>,
            <>
              Put it in {b("iCloud Drive → Scriptable")}. Scripts in that folder appear in
              Scriptable by themselves (if Scriptable syncs with iCloud).
            </>,
            <>
              No Scriptable folder? Open the file in the Files app on the iPad, select all the text,
              copy it, and paste it into a new script as above.
            </>,
          ]}
        />
      </Section>

      <Section id="home-screen" title="Add it to the home screen" ja="ホーム画面">
        <Steps
          items={[
            <>
              Touch and hold an empty spot on the home screen, then tap {b("Edit")} →{" "}
              {b("Add Widget")}.
            </>,
            <>
              Find {b("Scriptable")}, choose the size you picked in the builder and tap{" "}
              {b("Add Widget")}.
            </>,
            <>
              Touch and hold the new widget, tap {b("Edit Widget")}, and set {b("Script")} to{" "}
              {b(SCRIPT_NAME)}. Leave {b("Parameter")} empty.
            </>,
          ]}
        />
        <p className="text-c3 text-sm">
          The first load takes a few seconds. After that, iPadOS refreshes the widget on its own
          schedule, never sooner than the interval you chose.
        </p>
      </Section>

      <Section id="several" title="Several widgets" ja="複数">
        <p className="text-c2">
          One script can drive any number of widgets. Each widget's {b("Parameter")} field can hold
          its own config code: copy it from the builder (the {b("Config code")} field under Install)
          and paste it there. A widget with an empty Parameter uses the code inside the script.
        </p>
      </Section>

      <Section id="change" title="Changing settings later" ja="変更">
        <p className="text-c2">
          Open the builder again: it remembers your last settings in this browser, and the page link
          holds them too. Change what you like, then either paste the new config code into the
          widget's Parameter field, or copy the whole script again and replace the old one. Copying
          the script again also gets you the latest version.
        </p>
      </Section>

      <Section id="problems" title="If something's wrong" ja="トラブル">
        <dl className="flex flex-col gap-4">
          {PROBLEMS.map((p) => (
            <div key={p.says} className="flex flex-col gap-1 border-b3 border-t pt-3">
              <dt className="font-bold text-c1">“{p.says}”</dt>
              <dd className="text-c3">{p.fix}</dd>
            </div>
          ))}
        </dl>
        <p className="text-c3 text-sm">
          Layout cut off or sized wrong on your iPad? Widget sizes come from a table per screen
          class, and some models may differ. Please{" "}
          <TextLink href={SITE.issuesUrl}>open an issue</TextLink> with your iPad model and a
          screenshot.
        </p>
      </Section>

      <Section id="privacy" title="What the widget sends" ja="プライバシー">
        <p className="text-c2">
          The widget asks the osu-widget server for your public osu! profile by id and game mode,
          and downloads your avatar (and cover or background image, if you chose one). The server
          asks the osu! API with its own credentials and keeps a copy for about ten minutes. There
          are no accounts, no passwords and no tracking. On your iPad, the widget keeps the last
          profile and images in Scriptable's own folder so it can work offline.
        </p>
        <Notice>
          osu-widget is a community project, not affiliated with osu! or ppy Pty Ltd. The source is
          on <TextLink href={SITE.repoUrl}>GitHub</TextLink>.
        </Notice>
      </Section>
    </div>
  );
}
