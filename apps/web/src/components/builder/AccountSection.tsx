"use client";

import { Button, Notice, PlayerCard, SegmentedControl, StatList, TextInput } from "@haruhimemoe/ui";
import { GAME_MODES, type GameMode } from "@owb/config";
import type { WidgetProfile } from "@owb/osu";
import { type FormEvent, useState } from "react";
import { MODE_LABELS } from "./labels";

const fmt = (n: number | null, prefix = "") =>
  n === null ? "—" : `${prefix}${Math.round(n).toLocaleString("en-US")}`;

export function AccountSection({
  profile,
  mode,
  pending,
  error,
  onLookup,
  onMode,
}: {
  profile: WidgetProfile | null;
  mode: GameMode;
  pending: boolean;
  error: string | null;
  onLookup: (query: string) => void;
  onMode: (mode: GameMode) => void;
}) {
  const [query, setQuery] = useState("");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!pending) onLookup(query);
  };

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} className="flex flex-col items-start gap-3" noValidate>
        <TextInput
          id="account-query"
          label="osu! username or id"
          hint="Your name, your numeric id, or a link to your osu! profile."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          wrapperClassName="w-full"
          error={error ?? undefined}
        />
        <Button type="submit" aria-disabled={pending || undefined}>
          {pending ? "Looking up…" : "Find"}
        </Button>
      </form>

      <SegmentedControl
        label="Game mode"
        value={mode}
        onChange={onMode}
        options={GAME_MODES.map((m) => ({ value: m, label: MODE_LABELS[m] }))}
      />

      {profile ? (
        <div className="flex flex-col gap-3">
          <PlayerCard
            username={profile.username}
            userId={profile.id}
            countryCode={profile.countryCode ?? undefined}
            coverUrl={profile.coverUrl ?? undefined}
            avatarUrl={profile.avatarUrl ?? undefined}
            statusText={`${MODE_LABELS[profile.mode]} · id ${profile.id}`}
          />
          <StatList
            items={[
              { label: "Performance", value: `${fmt(profile.stats.pp)}pp` },
              { label: "Global rank", value: fmt(profile.stats.globalRank, "#") },
              { label: "Country rank", value: fmt(profile.stats.countryRank, "#") },
              {
                label: "Accuracy",
                value:
                  profile.stats.accuracy === null ? "—" : `${profile.stats.accuracy.toFixed(2)}%`,
              },
            ]}
          />
        </div>
      ) : (
        <Notice>
          Until you pick an account, the preview shows a sample player. Only public profile data is
          used; nothing asks for your osu! password.
        </Notice>
      )}
    </div>
  );
}
