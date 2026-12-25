/**
 * The text a player reads in their own language, and the one place that turns a
 * key into it. The words are in content/text.ts.
 *
 * `{name}` in a text is filled in from `vars`. `{one|other}` picks by the
 * character's sex, the masculine form first: Polish past tenses need it, and so
 * do words like "ready" in Spanish.
 */
import { TEXT } from "./content/text.ts";
import { playerSex, type Sex } from "./systems/sex.ts";

export type Lang = "en" | "pl" | "es" | "pt";
/** One text in every language there is. */
export type Bundle = Readonly<Record<Lang, string>>;

export const LANGS: readonly Lang[] = ["en", "pl", "es", "pt"];
export const DEFAULT_LANG: Lang = "en";

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}

const BY_SEX = /\{([^{}|]*)\|([^{}|]*)\}/g;

/** The text under this key, or the key itself when there is none. */
export function t(
  key: string, lang: Lang, vars?: Readonly<Record<string, string | number>>, sex: Sex = playerSex(),
): string {
  const bundle = (TEXT as Readonly<Record<string, Bundle | undefined>>)[key];
  if (!bundle) return key;
  let s = (bundle[lang] || bundle[DEFAULT_LANG])
    .replace(BY_SEX, (_all, masc: string, fem: string) => (sex === "female" ? fem : masc));
  for (const [k, v] of Object.entries(vars ?? {})) s = s.split(`{${k}}`).join(String(v));
  return s;
}
