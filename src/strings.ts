// Worry Walnuts: this toy's own interface text in five languages (toy-specific, not a shared file).
// The text every toy shares (names for the More menu, Share, About) lives in i18n.ts; the card's text in cards.ts.

const en = {
  name_pan: "Worry Walnuts",
  desc_pan: "A pair of collector's walnuts in a wooden dish on a stone chess table in the park. Circle your finger and they chase each other round, clicking. One lap counts as a day, and over the days they darken and shine for good.",
  hint_pan: "Circle your finger to roll them",
  share_pan: "A pair of walnuts. One lap counts as a day:",
  pan_count: "Polished · {y} yr {d} d",
  pan_l7: "One lap counts as a day. A real pair takes three years.",
  pan_s1: "The colour is coming. Keep going.",
  pan_s2: "One year. Glazed. You can see your face in them.",
  pan_s3: "Three years. Jade. Leave them to a grandchild.",
  pan_fast: "Slower. You are polishing your temper, not the nut.",
  pan_chip1: "Chipped. There goes the grade.",
  pan_chip: "Chipped again.",
  pan_crack: "Do not crack them. This pair is not for eating.",
  pan_d100: "Anything can be polished. Finish this pair first.",
  pan_rival: "Someone is {y} yr {d} d in. Yours are still raw.",
  pan_rival_more: "Someone is {y} yr {d} d in. You are further.",
}

const zhCN: typeof en = {
  name_pan: "盘它",
  desc_pan: "公园石头棋盘桌上，一只木盘，一对文玩核桃。手指画圈，两颗核桃追着转，咔咔响。一圈算一天，盘久了颜色变深、包浆发亮，再也变不回去。",
  hint_pan: "手指画圈，盘起来",
  share_pan: "这儿有对核桃，盘一圈算一天：",
  pan_count: "盘龄 · {y} 年 {d} 天",
  pan_l7: "一圈算一天。正常要盘三年。",
  pan_s1: "上色了。别停。",
  pan_s2: "一年了。挂瓷。能照见人影。",
  pan_s3: "三年。玉化。可以传给孙子了。",
  pan_fast: "慢点。盘的是心性，不是速度。",
  pan_chip1: "磕了。品相没了。",
  pan_chip: "又磕了。",
  pan_crack: "别捏。这对不是吃的。",
  pan_d100: "万物皆可盘。先把这对盘完。",
  pan_rival: "有人盘了 {y} 年 {d} 天。你这对还是白茬。",
  pan_rival_more: "有人盘了 {y} 年 {d} 天。你比 TA 久。",
}

const es: typeof en = {
  name_pan: "Nueces Antiestrés",
  desc_pan: "Un par de nueces de coleccionista en un plato de madera, sobre una mesa de ajedrez de piedra en el parque. Dibuja círculos con el dedo y se persiguen, chasqueando. Cada vuelta cuenta como un día, y con los días se oscurecen y brillan para siempre.",
  hint_pan: "Dibuja círculos con el dedo para hacerlas rodar",
  share_pan: "Un par de nueces. Cada vuelta cuenta como un día:",
  pan_count: "Pulidas · {y} a {d} d",
  pan_l7: "Cada vuelta cuenta como un día. Un par de verdad tarda tres años.",
  pan_s1: "Ya cogen color. No pares.",
  pan_s2: "Un año. Vidriadas. Te ves reflejado en ellas.",
  pan_s3: "Tres años. Jade. Déjaselas a un nieto.",
  pan_fast: "Más despacio. Pules tu paciencia, no la nuez.",
  pan_chip1: "Desportillada. Adiós a la calidad.",
  pan_chip: "Otra desportilladura.",
  pan_crack: "No las partas. Este par no es para comer.",
  pan_d100: "Todo se puede pulir. Termina primero este par.",
  pan_rival: "Alguien lleva {y} a {d} d. Las tuyas siguen crudas.",
  pan_rival_more: "Alguien lleva {y} a {d} d. Tú vas por delante.",
}

const fr: typeof en = {
  name_pan: "Noix Antistress",
  desc_pan: "Une paire de noix de collection dans une coupelle en bois, sur une table d’échecs en pierre, au parc. Faites des cercles du doigt et elles se poursuivent en cliquetant. Un tour compte pour un jour, et au fil des jours elles foncent et brillent pour de bon.",
  hint_pan: "Fais des cercles du doigt pour les faire rouler",
  share_pan: "Une paire de noix. Un tour compte pour un jour :",
  pan_count: "Polies · {y} a {d} j",
  pan_l7: "Un tour compte pour un jour. Une vraie paire demande trois ans.",
  pan_s1: "La couleur arrive. Continuez.",
  pan_s2: "Un an. Vernissées. On s’y voit comme dans un miroir.",
  pan_s3: "Trois ans. Jade. À léguer à un petit-enfant.",
  pan_fast: "Plus lentement. C’est votre calme que vous polissez, pas la noix.",
  pan_chip1: "Ébréchée. Adieu la cote.",
  pan_chip: "Encore ébréchée.",
  pan_crack: "Ne les cassez pas. Cette paire ne se mange pas.",
  pan_d100: "Tout se polit. Finissez d’abord cette paire.",
  pan_rival: "Quelqu’un en est à {y} a {d} j. Les vôtres sont encore brutes.",
  pan_rival_more: "Quelqu’un en est à {y} a {d} j. Vous êtes plus loin.",
}

const ja: typeof en = {
  name_pan: "くるみ回し",
  desc_pan: "公園の石の将棋台に木皿がひとつ、収集用のくるみが二つ。指で円を描くと、二つが追いかけ合ってカチカチ回る。一周で一日。日がたつほど色が深まり、艶が出て、もう元には戻らない。",
  hint_pan: "指で円を描いて回す",
  share_pan: "くるみが二つ。一周で一日：",
  pan_count: "磨き · {y} 年 {d} 日",
  pan_l7: "一周で一日。本物は三年かかる。",
  pan_s1: "色が出てきた。止めないで。",
  pan_s2: "一年。艶が出た。顔が映る。",
  pan_s3: "三年。玉のよう。孫に譲れる。",
  pan_fast: "ゆっくり。磨くのは心。速さじゃない。",
  pan_chip1: "欠けた。格が落ちた。",
  pan_chip: "また欠けた。",
  pan_crack: "割らないで。これは食べる用じゃない。",
  pan_d100: "何でも磨ける。まずこの二つを。",
  pan_rival: "誰かが {y} 年 {d} 日磨いた。あなたのはまだ白いまま。",
  pan_rival_more: "誰かが {y} 年 {d} 日磨いた。あなたの方が長い。",
}

export default { en, 'zh-CN': zhCN, es, fr, ja }
