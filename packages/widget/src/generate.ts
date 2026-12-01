/**
 * Personalizing the universal script: everyone runs the same dist/osu-widget.js; only its
 * `const CONFIG_CODE = "";` line changes. The code is validated first and written with
 * JSON.stringify, so the result is always valid JavaScript.
 */
import { decodeConfig, describeIssues } from "@owb/config";

/** The exact line the build banner writes. */
export const CONFIG_LINE = /^const CONFIG_CODE = "[^"\\\n]*";$/m;

export class ScriptError extends Error {
  override name = "ScriptError";
}

/** The script with `code` in its config line. Throws ScriptError for a bad code or script. */
export function withConfigCode(script: string, code: string): string {
  const decoded = decodeConfig(code);
  if (!decoded.ok) throw new ScriptError(`Invalid config code: ${describeIssues(decoded.issues)}`);

  const matches = script.match(new RegExp(CONFIG_LINE.source, "gm")) ?? [];
  if (matches.length !== 1) {
    throw new ScriptError("This doesn't look like the osu-widget script (no single config line).");
  }
  const line = `const CONFIG_CODE = ${JSON.stringify(code.trim())};`;
  // A function replacement, so "$" sequences in the code can never be interpreted.
  return script.replace(CONFIG_LINE, () => line);
}

/** The version in the script header (`// osu-widget 4.0.0. …`), if any. */
export function scriptVersion(script: string): string | null {
  return /^\/\/ osu-widget (\d+\.\d+\.\d+[\w.-]*)\./m.exec(script)?.[1] ?? null;
}
