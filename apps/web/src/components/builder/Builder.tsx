"use client";

import { SectionHeading, SegmentedControl } from "@haruhimemoe/ui";
import { type GameMode, WIDGET_FAMILIES } from "@owb/config";
import { sampleProfile } from "@owb/osu";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { JaLabel } from "@/components/JaLabel";
import { fetchProfile, LookupError, userQuery } from "@/lib/api";
import { API_BASE_URL } from "@/lib/site";
import { AccountSection } from "./AccountSection";
import { AppearanceSection } from "./AppearanceSection";
import { InstallSection } from "./InstallSection";
import { FAMILY_LABELS } from "./labels";
import { PreviewPanel } from "./PreviewPanel";
import { StatsSection } from "./StatsSection";
import { builderReducer, configCode, configFromCode, initialState } from "./state";

const STORAGE_KEY = "osu-widget:last-config";

function Section({
  id,
  title,
  ja,
  children,
}: {
  id: string;
  title: string;
  ja: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div className="flex items-baseline gap-3 border-b3 border-b pb-2">
        <SectionHeading id={id}>{title}</SectionHeading>
        <JaLabel>{ja}</JaLabel>
      </div>
      {children}
    </section>
  );
}

function readStorage(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStorage(code: string) {
  try {
    window.localStorage.setItem(STORAGE_KEY, code);
  } catch {
    // Private mode or blocked storage: the URL still holds the config.
  }
}

export function Builder() {
  const [state, dispatch] = useReducer(builderReducer, initialState);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const { config, profile } = state;

  const lookup = useCallback(async (query: string, mode: GameMode) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError(null);
    try {
      const found = await fetchProfile(API_BASE_URL, query, mode, { signal: controller.signal });
      if (!controller.signal.aborted) dispatch({ type: "profile", profile: found });
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof LookupError ? e.message : "Something went wrong. Try again.");
    } finally {
      if (request.current === controller) setPending(false);
    }
  }, []);

  // Restore from the link (#v1.…) or from the last visit, then load that player.
  useEffect(() => {
    const restored = configFromCode(window.location.hash) ?? configFromCode(readStorage());
    if (!restored) return;
    dispatch({ type: "load", config: restored });
    lookup(String(restored.userId), restored.mode);
  }, [lookup]);

  // Keep the link and the saved copy in step with the config.
  const code = configCode(state);
  useEffect(() => {
    if (!code) return;
    window.history.replaceState(null, "", `#${code}`);
    writeStorage(code);
  }, [code]);

  const onLookup = (input: string) => {
    const query = userQuery(input);
    if (!query) {
      setError("Enter an osu! username, a numeric id or a profile link.");
      return;
    }
    lookup(query, config.mode);
  };

  const onMode = (mode: GameMode) => {
    dispatch({ type: "mode", mode });
    if (profile) lookup(String(profile.id), mode);
  };

  const family = config.family;
  const sample = useMemo(() => sampleProfile(config.mode), [config.mode]);
  const shown = profile ?? sample;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
      <div className="min-w-0 lg:sticky lg:top-6 lg:order-2">
        <PreviewPanel config={config} profile={shown} sample={!profile} />
      </div>

      <div className="flex flex-col gap-10 lg:order-1">
        <Section id="account" title="Account" ja="アカウント">
          <AccountSection
            profile={profile}
            mode={config.mode}
            pending={pending}
            error={error}
            onLookup={onLookup}
            onMode={onMode}
          />
        </Section>

        <Section id="size" title="Size" ja="サイズ">
          <SegmentedControl
            label="Widget size"
            hideLabel
            value={family}
            onChange={(f) => dispatch({ type: "family", family: f })}
            options={WIDGET_FAMILIES.map((f) => ({ value: f, label: FAMILY_LABELS[f] }))}
          />
          <p className="text-c3 text-sm">
            Pick the size you'll put on your home screen. One script works for every size; this
            choice sets what the builder shows and the preview in the Scriptable app.
          </p>
        </Section>

        <Section id="stats" title="Statistics" ja="統計">
          <StatsSection
            family={family}
            slots={config.slots[family]}
            onSlot={(id, value) => dispatch({ type: "slot", family, id, value })}
            onReset={() => dispatch({ type: "resetSlots", family })}
          />
        </Section>

        <Section id="look" title="Look" ja="見た目">
          <AppearanceSection
            colors={config.colors}
            background={config.background}
            refreshMinutes={config.refreshMinutes}
            onColor={(key, value) => dispatch({ type: "color", key, value })}
            onPalette={(colors) => dispatch({ type: "palette", colors })}
            onBackground={(patch) => dispatch({ type: "background", patch })}
            onRefresh={(minutes) => dispatch({ type: "refresh", minutes })}
          />
        </Section>

        <Section id="install" title="Install" ja="インストール">
          <InstallSection code={code} />
          <p className="text-c4 text-xs">
            Your settings are saved in this page's link and in this browser. Bookmark the link to
            come back and change them.
          </p>
        </Section>
      </div>
    </div>
  );
}
