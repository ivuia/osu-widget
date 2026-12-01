"use client";

import { SegmentedControl, Select, TextInput } from "@haruhimemoe/ui";
import {
  BACKGROUND_KINDS,
  type Background,
  COLOR_KEYS,
  type ColorKey,
  type Colors,
  isValidImageUrl,
  LIMITS,
  normalizeHexColor,
} from "@owb/config";
import { useEffect, useId, useState } from "react";
import { BACKGROUND_LABELS, COLOR_LABELS } from "./labels";
import { PALETTES, REFRESH_OPTIONS } from "./state";

function sameColors(a: Colors, b: Colors) {
  return COLOR_KEYS.every((k) => a[k] === b[k]);
}

function ColorField({
  name,
  label,
  value,
  onChange,
}: {
  name: ColorKey;
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const valid = normalizeHexColor(text) !== null;

  return (
    <div className="flex items-start gap-2">
      <TextInput
        id={`color-${name}`}
        label={label}
        value={text}
        maxLength={7}
        spellCheck={false}
        autoComplete="off"
        className="font-mono uppercase"
        wrapperClassName="min-w-0 flex-1"
        error={valid ? undefined : "Use 6 hex digits, like #ED4B9B."}
        onChange={(e) => {
          setText(e.target.value);
          if (normalizeHexColor(e.target.value)) onChange(e.target.value);
        }}
        onBlur={() => setText(value)}
      />
      <input
        type="color"
        aria-label={`${label}: color picker`}
        value={value.toLowerCase()}
        onChange={(e) => onChange(e.target.value)}
        className="mt-7 h-9 w-11 shrink-0 cursor-pointer rounded-md border border-b3 bg-b6 p-1 coarse:h-11"
      />
    </div>
  );
}

export function AppearanceSection({
  colors,
  background,
  refreshMinutes,
  onColor,
  onPalette,
  onBackground,
  onRefresh,
}: {
  colors: Colors;
  background: Background;
  refreshMinutes: number;
  onColor: (key: ColorKey, hex: string) => void;
  onPalette: (colors: Colors) => void;
  onBackground: (patch: Partial<Background>) => void;
  onRefresh: (minutes: number) => void;
}) {
  const dimId = useId();
  const urlError =
    background.kind === "image" && background.imageUrl && !isValidImageUrl(background.imageUrl)
      ? `Use an https link to an image, at most ${LIMITS.imageUrlLength} characters.`
      : undefined;

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-bold text-c1 text-sm">Palette</legend>
        <div className="flex flex-wrap gap-2">
          {PALETTES.map((palette) => {
            const active = sameColors(palette.colors, colors);
            return (
              <button
                key={palette.name}
                type="button"
                aria-pressed={active}
                onClick={() => onPalette(palette.colors)}
                className={`flex items-center gap-2 rounded-full border px-3 py-1.5 font-bold text-sm transition-colors coarse:py-2.5 ${
                  active ? "border-h1 bg-b3 text-c1" : "border-b3 text-c2 hover:bg-b4"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="size-4 rounded-full border border-b2"
                  style={{
                    background: `linear-gradient(135deg, ${palette.colors.bg1} 50%, ${palette.colors.accent} 50%)`,
                  }}
                />
                {palette.name}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        {COLOR_KEYS.map((key) => (
          <ColorField
            key={key}
            name={key}
            label={COLOR_LABELS[key]}
            value={colors[key]}
            onChange={(hex) => onColor(key, hex)}
          />
        ))}
      </div>

      <div className="flex flex-col gap-3">
        <SegmentedControl
          label="Background"
          value={background.kind}
          onChange={(kind) => onBackground({ kind })}
          options={BACKGROUND_KINDS.map((kind) => ({
            value: kind,
            label: BACKGROUND_LABELS[kind],
          }))}
        />
        {background.kind === "image" && (
          <TextInput
            id="background-url"
            label="Image link"
            type="url"
            inputMode="url"
            placeholder="https://…"
            hint="A direct https link to a JPEG or PNG. The widget downloads it on your iPad."
            value={background.imageUrl ?? ""}
            onChange={(e) => onBackground({ imageUrl: e.target.value.trim() })}
            error={urlError}
          />
        )}
        {(background.kind === "cover" || background.kind === "image") && (
          <div className="flex flex-col gap-2">
            <label htmlFor={dimId} className="font-bold text-c1 text-sm">
              Darken the image: <output htmlFor={dimId}>{background.dim}%</output>
            </label>
            <input
              id={dimId}
              type="range"
              min={LIMITS.dim.min}
              max={LIMITS.dim.max}
              step={5}
              value={background.dim}
              onChange={(e) => onBackground({ dim: Number(e.target.value) })}
              className="w-full max-w-sm accent-h1"
            />
          </div>
        )}
      </div>

      <Select
        id="refresh"
        label="Refresh every"
        hint="iPadOS decides the exact time; this is the shortest wait the widget asks for."
        value={refreshMinutes}
        onChange={(e) => onRefresh(Number(e.target.value))}
        wrapperClassName="max-w-xs"
      >
        {REFRESH_OPTIONS.map((m) => (
          <option key={m} value={m}>
            {m < 60 ? `${m} minutes` : m === 60 ? "1 hour" : `${m / 60} hours`}
          </option>
        ))}
      </Select>
    </div>
  );
}
