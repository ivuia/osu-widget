import { ButtonLink, Notice, SectionHeading } from "@haruhimemoe/ui";
import { JaLabel } from "@/components/JaLabel";
import { WidgetSizes } from "@/components/WidgetSizes";
import { SITE } from "@/lib/site";

const STEPS = [
  {
    title: "Find your profile",
    text: "Enter your osu! username or id and pick osu!, taiko, catch or mania.",
  },
  {
    title: "Make it yours",
    text: "Choose a size, colors, a background and what each part of the widget shows. The preview follows along.",
  },
  {
    title: "Paste it into Scriptable",
    text: "Copy one script into the free Scriptable app and add the widget to your home screen. It refreshes by itself.",
  },
] as const;

const SHOWS = [
  {
    term: "Numbers",
    detail: "pp, global and country rank, accuracy, playcount, max combo, play time and level",
  },
  { term: "Graphs", detail: "rank history, monthly playcount and grade distribution" },
  { term: "Offline", detail: "keeps showing the last profile it loaded until it can refresh" },
] as const;

export default function Home() {
  return (
    <div className="flex flex-col gap-14">
      <section className="flex max-w-2xl flex-col gap-5" aria-labelledby="intro">
        <p className="flex items-center gap-3 font-bold text-c3 text-sm">
          <span>Scriptable · iPadOS</span>
          <JaLabel>プロフィール</JaLabel>
        </p>
        <h1
          id="intro"
          className="text-balance font-extrabold text-3xl text-c1 leading-tight sm:text-4xl"
        >
          Your osu! profile on your iPad home screen
        </h1>
        <p className="text-c2 text-lg">
          A widget with your pp, ranks and graphs, in four sizes. Set it up here, then install it
          with Scriptable. No osu! password, no account on this site.
        </p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/builder/" size="lg">
            Open the builder
          </ButtonLink>
          <ButtonLink href="#how-it-works" size="lg" variant="secondary">
            How it works
          </ButtonLink>
        </div>
      </section>

      <section className="flex flex-col gap-5" aria-labelledby="sizes">
        <div className="flex items-baseline gap-3">
          <SectionHeading id="sizes">Four sizes</SectionHeading>
          <JaLabel>サイズ</JaLabel>
        </div>
        <WidgetSizes />
      </section>

      <section className="flex flex-col gap-5" aria-labelledby="how-it-works">
        <div className="flex items-baseline gap-3">
          <SectionHeading id="how-it-works">How it works</SectionHeading>
          <JaLabel>使い方</JaLabel>
        </div>
        <ol className="grid gap-6 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex flex-col gap-2 border-b3 border-t pt-4">
              <span className="font-extrabold text-h1 text-sm tabular-nums" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="font-bold text-c1">{step.title}</h3>
              <p className="text-c3 text-sm">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-5" aria-labelledby="shows">
        <div className="flex items-baseline gap-3">
          <SectionHeading id="shows">What it shows</SectionHeading>
          <JaLabel>内容</JaLabel>
        </div>
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-[max-content_1fr]">
          {SHOWS.map((item) => (
            <div key={item.term} className="contents">
              <dt className="font-bold text-c1">{item.term}</dt>
              <dd className="text-c3">{item.detail}</dd>
            </div>
          ))}
        </dl>
        <Notice>
          You need an iPad with{" "}
          <a href={SITE.scriptableAppStoreUrl} className="font-bold text-h1 underline">
            Scriptable
          </a>{" "}
          (free). The widget only reads your public osu! profile.
        </Notice>
      </section>
    </div>
  );
}
