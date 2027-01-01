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

  /* ---------------- the harbour ---------------- */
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
  "talk.harbourMaster": {
    en: "Harbour master, and captain of the ferry as well. There is nobody else to do it.\n\nYour own ship takes you out. If she ever sails home without you, look for my ferry at the shore. I bring everybody back, and I ask no questions.",
    pl: "Kapitan portu, a przy okazji promu. Nie ma komu innemu.\n\nNa morze płyniesz własnym statkiem. Gdyby kiedyś wrócił bez ciebie, szukaj przy brzegu mojego promu. Zabieram każdego i o nic nie pytam.",
    es: "Capitán del puerto, y también del ferri. No hay nadie más que lo haga.\n\nTu propio barco te lleva mar adentro. Si alguna vez vuelve sin ti, busca mi ferri en la orilla. Traigo de vuelta a todo el mundo y no hago preguntas.",
    pt: "Capitão do porto, e da balsa também. Não há mais ninguém para isso.\n\nO seu próprio navio leva você para o mar. Se um dia ele voltar sem você, procure a minha balsa na margem. Trago todo mundo de volta e não faço perguntas.",
  },
  "talk.deckhand": {
    en: "First voyage? Keep a boathook at hand: crates and barrels drift by, and what is in them is yours.\n\nAnd keep your sword on. Things climb aboard out there.",
    pl: "Pierwszy rejs? Miej bosak pod ręką: obok statku dryfują skrzynie i beczki, a co w nich jest, to twoje.\n\nI nie odkładaj miecza. Na morzu różne rzeczy włażą na pokład.",
    es: "¿Primer viaje? Ten el bichero a mano: pasan cajas y barriles a la deriva, y lo que llevan dentro es tuyo.\n\nY no sueltes la espada. Ahí fuera hay cosas que suben a bordo.",
    pt: "Primeira viagem? Tenha o croque à mão: passam caixas e barris à deriva, e o que há dentro é seu.\n\nE não largue a espada. Lá fora há coisas que sobem a bordo.",
  },
  "talk.deckhand.things": {
    en: "Where do I keep my things?",
    pl: "Gdzie mam trzymać swoje rzeczy?",
    es: "¿Dónde guardo mis cosas?",
    pt: "Onde guardo as minhas coisas?",
  },
  "talk.deckhand.cabin": {
    en: "In your cabin. The chest in there never fills up, and nobody but you gets in, not even the friends you take aboard.\n\nThere is a straw dummy and a target in your Build window, too. Put them on deck wherever you like, and move them when they are in the way.",
    pl: "W swojej kajucie. Tamta skrzynia nigdy się nie zapełni, a wejść możesz tylko ty, nawet przyjaciele zaproszeni na pokład nie.\n\nW oknie Build czeka też manekin i tarcza. Ustaw je na pokładzie, gdzie chcesz, i przestaw, jak będą zawadzać.",
    es: "En tu camarote. El cofre de allí nunca se llena, y nadie más que tú puede entrar, ni siquiera los amigos que lleves a bordo.\n\nEn la ventana Build tienes también un muñeco de paja y una diana. Ponlos en la cubierta donde quieras y cámbialos de sitio cuando estorben.",
    pt: "Na sua cabine. O baú de lá nunca enche, e ninguém além de você entra, nem os amigos que você leva a bordo.\n\nNa janela Build há também um boneco de palha e um alvo. Coloque-os no convés onde quiser e mude-os de lugar quando atrapalharem.",
  },
  "talk.fisherman": {
    en: "Shh. You will scare them off.\n\nTwenty years I have fished here. Some nights something goes by in the fog, as long as the whole harbour, and the water does not even move. I do not cast my line on those nights.",
    pl: "Cii. Spłoszysz mi ryby.\n\nDwadzieścia lat tu łowię. W niektóre noce coś przepływa we mgle, długie jak cały port, a woda nawet nie drgnie. Wtedy nie zarzucam wędki.",
    es: "Chist. Los vas a espantar.\n\nLlevo veinte años pescando aquí. Algunas noches pasa algo entre la niebla, tan largo como todo el puerto, y el agua ni se mueve. Esas noches no echo la caña.",
    pt: "Psiu. Vai espantar os peixes.\n\nPesco aqui há vinte anos. Em certas noites passa uma coisa na névoa, do tamanho do porto inteiro, e a água nem se mexe. Nessas noites eu não lanço a linha.",
  },

  /* ---------------- the gates: where one goes from here, and when ---------------- */
  "talk.guardNorth": {
    en: "North gate. Past the lake the land climbs to the heath: snakes in the heather, boars in the east, wolves right up on the summit.\n\nThe old mine has two mouths up there. Nobody digs in it any more, and nobody wants to say why.",
    pl: "Brama północna. Za jeziorem teren idzie w górę, na wrzosowiska: we wrzosach węże, na wschodzie dziki, a na samym szczycie wilki.\n\nStara kopalnia ma tam dwa wejścia. Nikt już w niej nie kopie i nikt nie chce powiedzieć dlaczego.",
    es: "Puerta norte. Pasado el lago, la tierra sube hasta los brezales: serpientes entre el brezo, jabalíes al este y lobos en la misma cima.\n\nLa vieja mina tiene allí dos bocas. Ya nadie cava en ella, y nadie quiere decir por qué.",
    pt: "Portão norte. Depois do lago, a terra sobe até as charnecas: cobras entre as urzes, javalis a leste e lobos lá no topo.\n\nA velha mina tem duas bocas por lá. Ninguém mais cava nela, e ninguém quer dizer por quê.",
  },
  "talk.guardEast": {
    en: "East gate, and the farms behind it. If you are new, start there: the corn is full of rats, and a rat runs the moment it is badly hurt.\n\nThe orchard past the corn belongs to the hornets. And keep out of the wood in the north-east for now. Those spiders shoot.",
    pl: "Brama wschodnia, za nią pola. Jak dopiero zaczynasz, idź tam: w zbożu roi się od szczurów, a mocno ranny szczur od razu ucieka.\n\nSad za zbożem należy do szerszeni. A lasu na północnym wschodzie na razie unikaj. Tamte pająki strzelają.",
    es: "Puerta este, y detrás las granjas. Si empiezas ahora, ve allí: el trigo está lleno de ratas, y una rata malherida sale corriendo.\n\nEl huerto de más allá es de los avispones. Y de momento no entres en el bosque del noreste. Esas arañas disparan.",
    pt: "Portão leste, e atrás dele as fazendas. Se está começando, vá para lá: o trigo está cheio de ratos, e um rato muito ferido foge na hora.\n\nO pomar depois do trigo é dos vespões. E por enquanto não entre no bosque a nordeste. Aquelas aranhas atiram.",
  },
  "talk.guardSouth": {
    en: "South gate. Down there is the harbour, and as long as I stand here nothing with teeth gets in.\n\nTalk to the old sailor on the quay. If it is a fight you want, follow the beach east: crabs, all the way to the wreck. The ruined watchtower in the west is full of snakes.",
    pl: "Brama południowa. Na dole jest port i dopóki tu stoję, nic z zębami się tam nie dostanie.\n\nPogadaj ze starym żeglarzem na nabrzeżu. A jak szukasz walki, idź plażą na wschód: kraby aż po wrak. W ruinach strażnicy na zachodzie siedzą węże.",
    es: "Puerta sur. Ahí abajo está el puerto, y mientras yo esté aquí no entra nada con dientes.\n\nHabla con el viejo marinero del muelle. Si buscas pelea, sigue la playa hacia el este: cangrejos hasta el naufragio. La atalaya en ruinas, al oeste, está llena de serpientes.",
    pt: "Portão sul. Lá embaixo fica o porto, e enquanto eu estiver aqui nada com dentes entra.\n\nFale com o velho marinheiro no cais. Se quer briga, siga a praia para leste: caranguejos até o naufrágio. A torre de vigia em ruínas, a oeste, está cheia de cobras.",
  },
  "talk.guardWest": {
    en: "West gate. Straight on are the oaks, and the boars have them. North of the oaks it is wolves, all the way to the coast.\n\nSouth of the road the ground goes soft: toads in the bog, snakes where it is dry. Just starting? Try the slimes by the old drain. They are slow.",
    pl: "Brama zachodnia. Prosto są dęby, a w nich dziki. Na północ od dębów już tylko wilki, aż po samo wybrzeże.\n\nNa południe od drogi robi się bagno: w mokradle ropuchy, gdzie sucho węże. Dopiero zaczynasz? Idź na szlamy przy starym odpływie. Są powolne.",
    es: "Puerta oeste. Todo recto están los robles, y son de los jabalíes. Al norte de los robles solo hay lobos, hasta la costa.\n\nAl sur del camino el suelo se ablanda: sapos en la ciénaga, serpientes donde está seco. ¿Empiezas ahora? Prueba con los limos del viejo desagüe. Son lentos.",
    pt: "Portão oeste. Em frente ficam os carvalhos, e eles são dos javalis. Ao norte dos carvalhos só há lobos, até a costa.\n\nAo sul da estrada o chão amolece: sapos no brejo, cobras onde é seco. Está começando agora? Tente as gosmas do velho esgoto. São lentas.",
  },

  /* ---------------- the town ---------------- */
  "talk.priest": {
    en: "Are you the one who keeps waking up on my steps? No? Then you will be.\n\nWhoever falls wakes here. A little of what they have learned is gone, and their backpack stays where they fell, for half an hour. So remember the way.",
    pl: "To ty ciągle budzisz się na moich schodach? Nie? To jeszcze będziesz.\n\nKto padnie, budzi się tutaj. Trochę tego, czego się nauczył, przepada, a plecak leży tam, gdzie padł, przez pół godziny. Zapamiętaj więc drogę.",
    es: "¿Eres tú quien se despierta siempre en mis escalones? ¿No? Pues ya lo harás.\n\nQuien cae despierta aquí. Pierde un poco de lo aprendido, y su mochila se queda donde cayó durante media hora. Así que recuerda el camino.",
    pt: "É você que vive acordando nos meus degraus? Não? Então ainda vai.\n\nQuem cai acorda aqui. Perde um pouco do que aprendeu, e a mochila fica onde caiu por meia hora. Por isso, lembre-se do caminho.",
  },
  "talk.bard": {
    en: "Buy me a drink and I will sing you the one about the king. He has a crown, a court and a throne. He also has a tail.\n\nThree floors down, right under your feet. People laugh at that song. The ones who have been down there do not.",
    pl: "Postaw mi coś do picia, a zaśpiewam o królu. Ma koronę, dwór i tron. Ma też ogon.\n\nTrzy piętra w dół, prosto pod twoimi nogami. Ludzie śmieją się z tej piosenki. Ci, którzy tam byli, nie.",
    es: "Invítame a un trago y te canto la del rey. Tiene corona, corte y trono. También tiene cola.\n\nTres pisos más abajo, justo bajo tus pies. La gente se ríe con esa canción. Los que han bajado, no.",
    pt: "Pague-me uma bebida e eu canto a do rei. Ele tem coroa, corte e trono. Também tem rabo.\n\nTrês andares abaixo, bem debaixo dos seus pés. As pessoas riem dessa canção. Quem já desceu lá não ri.",
  },
  "talk.baker": {
    en: "Fresh bread! Well, half of it is fresh. The other half has been tasted.\n\nThey come up through the drains at night and they know exactly which sack is the good flour. Somebody down there gives the orders, if you ask me.",
    pl: "Świeży chleb! No, połowa świeża. Druga połowa już nadgryziona.\n\nNocą wyłażą z kanałów i dobrze wiedzą, w którym worku jest lepsza mąka. Jak dla mnie, ktoś tam na dole wydaje rozkazy.",
    es: "¡Pan fresco! Bueno, la mitad. La otra mitad ya la ha probado alguien.\n\nDe noche suben por los desagües y saben muy bien en qué saco está la harina buena. Para mí que alguien da las órdenes ahí abajo.",
    pt: "Pão fresco! Bem, metade. A outra metade já foi provada.\n\nÀ noite eles sobem pelos ralos e sabem direitinho em que saco está a farinha boa. Para mim, alguém lá embaixo dá as ordens.",
  },
  "talk.sewerKeeper": {
    en: "Thirty years I kept these sewers. Now they keep themselves.\n\nFirst floor, old brick: rats, bats, slime. Anybody can manage that. The next one is under water, and the toads are as big as dogs. And below that...",
    pl: "Trzydzieści lat pilnowałem tych kanałów. Teraz pilnują się same.\n\nPierwsze piętro, stara cegła: szczury, nietoperze, szlam. Z tym da się żyć. Następne stoi w wodzie, a ropuchy są tam wielkie jak psy. A jeszcze niżej...",
    es: "Treinta años cuidé de estas cloacas. Ahora se cuidan solas.\n\nPrimer piso, ladrillo viejo: ratas, murciélagos, limo. Eso lo puede cualquiera. El siguiente está bajo el agua, y los sapos son grandes como perros. Y más abajo...",
    pt: "Cuidei destes esgotos por trinta anos. Agora eles se cuidam sozinhos.\n\nPrimeiro andar, tijolo velho: ratos, morcegos, gosma. Isso qualquer um enfrenta. O seguinte está debaixo d'água, e os sapos são do tamanho de cães. E mais abaixo...",
  },
  "talk.sewerKeeper.how": { en: "How do I get down there?", pl: "Jak tam zejść?", es: "¿Cómo se baja?", pt: "Como se desce até lá?" },
  "talk.sewerKeeper.ways": {
    en: "Straight from the street. Every round hole and every open grate in town is a way down, and there is one right beside me. The cellar over the canal will do as well, and so will the arch in the quay wall.\n\nStep on it and you are down. The old drain outside the western wall skips a floor. Leave that one for later.",
    pl: "Prosto z ulicy. Każda okrągła studzienka i każda odsunięta krata w mieście to zejście, jedna jest tuż obok mnie. Nada się też piwnica za kanałem i łuk w murze nabrzeża.\n\nWystarczy na nią wejść i jesteś na dole. Stary odpływ za zachodnim murem prowadzi od razu piętro niżej. Ten zostaw na później.",
    es: "Directo desde la calle. Cada agujero redondo y cada reja abierta de la ciudad es una bajada, y hay una justo a mi lado. También sirven el sótano al otro lado del canal y el arco en el muro del muelle.\n\nPísala y ya estás abajo. El viejo desagüe, fuera de la muralla oeste, se salta un piso. Déjalo para más adelante.",
    pt: "Direto da rua. Cada buraco redondo e cada grade aberta da cidade é uma descida, e há uma bem ao meu lado. Também servem o porão do outro lado do canal e o arco no muro do cais.\n\nPise nela e você já está lá embaixo. O velho esgoto, fora da muralha oeste, pula um andar. Deixe esse para depois.",
  },
  "talk.sewerKeeper.below": { en: "And below that?", pl: "A jeszcze niżej?", es: "¿Y más abajo?", pt: "E mais abaixo?" },
  "talk.sewerKeeper.king": {
    en: "Below that it is all theirs. They have streets, beds, a flag. In the deepest hall sits the one with the crown.\n\nDo not go there alone before level fifteen. And when he falls apart, run: that is not him dying.",
    pl: "Niżej wszystko jest ich. Mają ulice, legowiska, flagę. W najgłębszej sali siedzi ten w koronie.\n\nNie idź tam {sam|sama} przed piętnastym poziomem. A jak zacznie się rozpadać, uciekaj: to nie znaczy, że umiera.",
    es: "Más abajo todo es suyo. Tienen calles, camas, una bandera. En la sala más profunda está el de la corona.\n\nNo vayas {solo|sola} antes del nivel quince. Y cuando se deshaga, corre: no es que se esté muriendo.",
    pt: "Mais abaixo é tudo deles. Têm ruas, camas, uma bandeira. No salão mais fundo está o da coroa.\n\nNão vá {sozinho|sozinha} antes do nível quinze. E quando ele se desmanchar, corra: não é que esteja morrendo.",
  },

  /* ---------------- outside the walls ---------------- */
  "talk.farmer": {
    en: "Good corn this year. A pity it is not me who eats it.\n\nThe rats have the field down the road, and the hornets have taken my orchard. Every one you kill is a loaf of bread for somebody. The board in town pays for it, too.",
    pl: "Dobre zboże w tym roku. Szkoda, że nie ja je zjem.\n\nPole przy drodze zajęły szczury, a sad szerszenie. Każdy ubity to dla kogoś bochenek chleba. W mieście z tablicy też za to płacą.",
    es: "Buen trigo este año. Lástima que no me lo coma yo.\n\nLas ratas tienen el campo junto al camino, y los avispones me han quitado el huerto. Cada bicho que mates es una hogaza para alguien. Además, el tablón del pueblo lo paga.",
    pt: "Bom trigo este ano. Pena que não sou eu quem vai comê-lo.\n\nOs ratos tomaram o campo junto à estrada, e os vespões ficaram com o pomar. Cada bicho que você mata é um pão para alguém. E o quadro da cidade paga por isso.",
  },
  "talk.lumberjack": {
    en: "Mind the trees I have marked. No, I have marked none. Cut what you like.\n\nThe shipwright needs wood for every ship. But stay out of the oaks if you cannot handle a boar. They charge at anybody with an axe.",
    pl: "Uważaj na drzewa, które oznaczyłem. Albo nie, żadnego nie oznaczyłem. Rąb, co chcesz.\n\nSzkutnik potrzebuje drewna na każdy statek. Tylko nie zapuszczaj się w dęby, jak nie dasz rady dzikowi. Rzucają się na każdego z siekierą.",
    es: "Cuidado con los árboles que he marcado. No, no he marcado ninguno. Tala lo que quieras.\n\nEl carpintero del puerto necesita madera para cada barco. Pero no te metas entre los robles si no puedes con un jabalí. Embisten a todo el que lleva un hacha.",
    pt: "Cuidado com as árvores que marquei. Não, não marquei nenhuma. Corte o que quiser.\n\nO carpinteiro do porto precisa de madeira para cada navio. Mas não entre nos carvalhos se não dá conta de um javali. Eles investem contra qualquer um com machado.",
  },
  "talk.miner": {
    en: "We dug good stone here until the lamps started going out. Bats, we thought.\n\nIt was not only bats. If you go in, keep to the rails. What hangs in the far galleries has eight legs, and it waits.",
    pl: "Kopaliśmy tu dobry kamień, póki lampy nie zaczęły gasnąć. Myśleliśmy, że to nietoperze.\n\nNie tylko nietoperze. Jak wejdziesz, trzymaj się torów. To, co wisi w dalekich chodnikach, ma osiem nóg i czeka.",
    es: "Sacábamos buena piedra hasta que empezaron a apagarse las lámparas. Murciélagos, pensamos.\n\nNo eran solo murciélagos. Si entras, sigue los raíles. Lo que cuelga en las galerías del fondo tiene ocho patas y espera.",
    pt: "Tirávamos boa pedra daqui até as lamparinas começarem a se apagar. Morcegos, pensamos.\n\nNão eram só morcegos. Se entrar, siga os trilhos. O que pende nas galerias do fundo tem oito pernas e espera.",
  },
  "talk.cartographer": {
    en: "Do you see this? Two years of drawing, and the coast still does not close.\n\nIn the far north there is a cove you cannot see from the path, and in the west, behind the oaks, a sandbank. In your place I would have a look.",
    pl: "Widzisz to? Dwa lata rysowania, a brzeg nadal się nie domyka.\n\nNa dalekiej północy jest zatoczka, której nie widać ze ścieżki, a na zachodzie, za dębami, piaszczysta łacha. Na twoim miejscu zajrzałabym tam.",
    es: "¿Ves esto? Dos años dibujando, y la costa sigue sin cerrarse.\n\nEn el extremo norte hay una cala que no se ve desde el sendero, y al oeste, detrás de los robles, un banco de arena. Yo que tú echaría un vistazo.",
    pt: "Está vendo isto? Dois anos desenhando, e a costa ainda não se fecha.\n\nNo extremo norte há uma enseada que não se vê da trilha, e a oeste, atrás dos carvalhos, um banco de areia. No seu lugar, eu daria uma olhada.",
  },

  "talk.thanks": { en: "Thank you.", pl: "Dziękuję.", es: "Gracias.", pt: "{Obrigado|Obrigada}." },
  "talk.bye": { en: "Goodbye.", pl: "Do widzenia.", es: "Adiós.", pt: "Até logo." },
} satisfies Record<string, Bundle>;

export type TextKey = keyof typeof TEXT;
