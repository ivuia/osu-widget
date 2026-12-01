"use client";

import {
  Button,
  ButtonLink,
  CopyButton,
  CopyField,
  linkClasses,
  Notice,
  TextLink,
} from "@haruhimemoe/ui";
import { withConfigCode } from "@owb/widget";
import { type ReactNode, useMemo, useState } from "react";
import { SCRIPT_NAME, SCRIPT_PATH, SCRIPTABLE_NEW_SCRIPT_URL, SITE } from "@/lib/site";
import { BASE_PATH, useWidgetScript } from "@/lib/useWidgetScript";

function download(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-4 border-b3 border-t pt-4">
      <span className="font-extrabold text-h1 text-sm tabular-nums" aria-hidden="true">
        {String(n).padStart(2, "0")}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h3 className="font-bold text-c1">{title}</h3>
        {children}
      </div>
    </li>
  );
}

export function InstallSection({ code }: { code: string | null }) {
  const script = useWidgetScript();
  const [failed, setFailed] = useState(false);

  const personal = useMemo(() => {
    if (!code || script.status !== "ready") return null;
    try {
      return withConfigCode(script.source, code);
    } catch {
      return null;
    }
  }, [code, script]);

  if (!code) {
    return <Notice>Pick an account above first. The script is made for one osu! player.</Notice>;
  }
  if (script.status === "error") {
    return (
      <Notice tone="error">
        Couldn't load the widget script. Reload the page, or{" "}
        {/* A plain <a>: the path already has the base path, which next/link would add again. */}
        <a href={`${BASE_PATH}${SCRIPT_PATH}`} className={linkClasses()}>
          open it directly
        </a>{" "}
        and put your config code in its empty <code>CONFIG_CODE</code> line.
      </Notice>
    );
  }

  const kb = personal ? Math.round(new Blob([personal]).size / 1024) : null;
  const version = script.status === "ready" ? script.version : null;
  const meta = [version && `osu-widget ${version}`, kb && `${kb} KB`].filter(Boolean).join(", ");

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-col gap-5">
        <Step n={1} title="Get Scriptable">
          <p className="text-c3 text-sm">
            Install{" "}
            <TextLink href={SITE.scriptableAppStoreUrl}>Scriptable from the App Store</TextLink> on
            your iPad. It's free.
          </p>
        </Step>
        <Step n={2} title="Copy your script">
          <p className="text-c3 text-sm">
            One script with your settings in it{meta ? ` (${meta})` : ""}. It holds your osu! id and
            choices, no passwords.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton
              text={personal ?? ""}
              disabled={!personal}
              label={personal ? "Copy script" : "Preparing script…"}
              copiedMessage="Copied."
              variant="primary"
            />
            <Button
              variant="secondary"
              disabled={!personal}
              onClick={() => {
                if (!personal) return;
                try {
                  download(personal, `${SCRIPT_NAME}.js`);
                } catch {
                  setFailed(true);
                }
              }}
            >
              Download .js
            </Button>
          </div>
          {failed && (
            <Notice tone="error">The download didn't start. Use "Copy script" instead.</Notice>
          )}
        </Step>
        <Step n={3} title="Paste it into a new script">
          <p className="text-c3 text-sm">
            On your iPad, open Scriptable, tap <strong className="text-c1">+</strong>, paste, and
            name the script <strong className="text-c1">{SCRIPT_NAME}</strong> (tap the title at the
            top). Tap <strong className="text-c1">▶</strong> to see the widget.
          </p>
          <div>
            <ButtonLink href={SCRIPTABLE_NEW_SCRIPT_URL} variant="secondary" size="sm">
              Open Scriptable (iPad only)
            </ButtonLink>
          </div>
        </Step>
        <Step n={4} title="Add it to your home screen">
          <p className="text-c3 text-sm">
            Touch and hold the home screen, tap <strong className="text-c1">Edit</strong> →{" "}
            <strong className="text-c1">Add Widget</strong>, pick{" "}
            <strong className="text-c1">Scriptable</strong> and the size you chose. Then touch and
            hold the new widget, tap <strong className="text-c1">Edit Widget</strong> and choose{" "}
            <strong className="text-c1">{SCRIPT_NAME}</strong> as the script.
          </p>
        </Step>
      </ol>

      <CopyField
        label="Config code"
        value={code}
        copyLabel="Copy code"
        hint={
          <>
            Already have the script? Paste this into the widget's <em>Parameter</em> field (Edit
            Widget) to use these settings without copying the script again. Different codes in
            different widgets show different players or layouts.
          </>
        }
      />

      <p className="text-c3 text-sm">
        Trouble, or a computer instead of an iPad? See the{" "}
        <TextLink href="/install/">full install guide</TextLink>.
      </p>
    </div>
  );
}
