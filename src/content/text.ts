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
    en: "What is Xebeka?",
    pl: "Czym jest Xebeka?",
    es: "¿Qué es Xebeka?",
    pt: "O que é Xebeka?",
  },
  "talk.sailor.xebeka": {
    en: "A ship as big as an island. She sails the fog, never comes to shore, and carries the greatest treasure of all the seas.\n\nMy crew found her once, and we drew a map. Then we fell out over the treasure, tore the map up, and each of us ran off with a piece.",
    pl: "Statek wielki jak wyspa. Pływa we mgle, nigdy nie przybija do brzegu i wiezie największy skarb wszystkich mórz.\n\nMoja ekipa kiedyś ją znalazła i narysowaliśmy mapę. Potem pokłóciliśmy się o skarb, podarliśmy ją i każdy uciekł ze swoją częścią.",
    es: "Un barco tan grande como una isla. Navega en la niebla, nunca toca la orilla y lleva el mayor tesoro de todos los mares.\n\nMi tripulación lo encontró una vez y dibujamos un mapa. Luego peleamos por el tesoro, lo rompimos y cada uno huyó con su parte.",
    pt: "Um navio do tamanho de uma ilha. Navega na névoa, nunca chega à costa e leva o maior tesouro de todos os mares.\n\nMinha tripulação o encontrou uma vez e desenhamos um mapa. Depois brigamos pelo tesouro, rasgamos o mapa e cada um fugiu com a sua parte.",
  },
  "talk.sailor.piece": {
    en: "And your piece?",
    pl: "A twoja część?",
    es: "¿Y tu parte?",
    pt: "E a sua parte?",
  },
  "talk.sailor.take": {
    en: "Take it. I am too old to go looking.\n\nIt shows the way to the nearest island. One of ours went there. Find him, and find the others.",
    pl: "Weź ją. Ja jestem za stary na szukanie.\n\nPokazuje drogę na najbliższą wyspę. Popłynął tam jeden z naszych. Znajdź jego, a potem resztę.",
    es: "Tómala. Yo ya soy viejo para buscar.\n\nMuestra el camino a la isla más cercana. Uno de los nuestros fue allí. Encuéntralo, y encuentra a los demás.",
    pt: "Pegue. Estou velho demais para procurar.\n\nEla mostra o caminho para a ilha mais próxima. Um dos nossos foi para lá. Encontre-o, e encontre os outros.",
  },
  "talk.thanks": { en: "Thank you.", pl: "Dziękuję.", es: "Gracias.", pt: "{Obrigado|Obrigada}." },
  "talk.bye": { en: "Goodbye.", pl: "Do widzenia.", es: "Adiós.", pt: "Até logo." },
} satisfies Record<string, Bundle>;

export type TextKey = keyof typeof TEXT;
