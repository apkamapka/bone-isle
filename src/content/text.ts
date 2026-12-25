/**
 * Everything a player reads in their own language: conversations and the few
 * words of the interface that are translated. Four languages for every entry.
 *
 * `{masc|fem}` picks by the character's sex (text.ts).
 */
import type { Bundle } from "../text.ts";

export const TEXT = {
  "ui.continue": { en: "continue", pl: "dalej", es: "continuar", pt: "continuar" },
  "ui.close": { en: "close", pl: "zamknij", es: "cerrar", pt: "fechar" },

  "altar.awake": {
    en: "This one is already awake in you.",
    pl: "Ten żywioł już się w tobie obudził.",
    es: "Este ya ha despertado en ti.",
    pt: "Este já despertou em você.",
  },

  /* ---- the old sailor, a STAND-IN: one conversation to try the window on ---- */
  "talk.sailor": {
    en: "You came out of the fog, then.\n\nMost do not. The ones who do always ask me the same thing.",
    pl: "A więc {wyszedłeś|wyszłaś} z mgły.\n\nWiększość nie wychodzi. A ci, którym się udało, zawsze pytają mnie o to samo.",
    es: "Así que has salido de la niebla.\n\nLa mayoría no sale. Y los que salen siempre me preguntan lo mismo.",
    pt: "Então você saiu da névoa.\n\nA maioria não sai. E quem sai sempre me pergunta a mesma coisa.",
  },
  "talk.sailor.who": {
    en: "Who was Xebeka?",
    pl: "Kim była Xebeka?",
    es: "¿Quién era Xebeka?",
    pt: "Quem era Xebeka?",
  },
  "talk.sailor.xebeka": {
    en: "The best captain these waters ever had. Whatever she drew on her map became real.\n\nOne night she tore it to pieces and was gone. Then came the fog.",
    pl: "Najlepszą kapitan, jaką widziało to morze. Co narysowała na mapie, stawało się prawdziwe.\n\nPewnej nocy podarła mapę i zniknęła. Potem przyszła mgła.",
    es: "La mejor capitana que han visto estas aguas. Lo que dibujaba en su mapa se hacía real.\n\nUna noche lo rompió en pedazos y desapareció. Después llegó la niebla.",
    pt: "A melhor capitã que estas águas já viram. O que ela desenhava no mapa virava real.\n\nUma noite ela rasgou o mapa e sumiu. Depois veio a névoa.",
  },
  "talk.bye": { en: "Goodbye.", pl: "Do widzenia.", es: "Adiós.", pt: "Até logo." },
} satisfies Record<string, Bundle>;

export type TextKey = keyof typeof TEXT;
