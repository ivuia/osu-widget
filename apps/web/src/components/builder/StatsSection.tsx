"use client";

import { Button, Select } from "@haruhimemoe/ui";
import { allowedSlotValues, LAYOUT_SLOTS, type Slots, type WidgetFamily } from "@owb/config";
import { FAMILY_LABELS, SLOT_LABELS, VALUE_LABELS } from "./labels";

export function StatsSection({
  family,
  slots,
  onSlot,
  onReset,
}: {
  family: WidgetFamily;
  slots: Slots;
  onSlot: (id: string, value: string) => void;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-c3 text-sm">
        What each part of the {FAMILY_LABELS[family].toLowerCase()} widget shows. Each size keeps
        its own choices.
      </p>
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        {LAYOUT_SLOTS[family].map((def) => (
          <Select
            key={`${family}-${def.id}`}
            id={`slot-${family}-${def.id}`}
            label={SLOT_LABELS[family][def.id] ?? def.id}
            value={slots[def.id] ?? def.default}
            onChange={(e) => onSlot(def.id, e.target.value)}
          >
            {allowedSlotValues(def.kind).map((value) => (
              <option key={value} value={value}>
                {VALUE_LABELS[value] ?? value}
              </option>
            ))}
          </Select>
        ))}
      </div>
      <div>
        <Button variant="ghost" size="sm" onClick={onReset}>
          Reset this size
        </Button>
      </div>
    </div>
  );
}
