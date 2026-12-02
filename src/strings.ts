// Worry Walnuts: this toy's own interface text in five languages (toy-specific, not a shared file).
// The text every toy shares (names for the More menu, Share, About) lives in i18n.ts; the card's text in cards.ts.

const en = {
  name_pan: "Worry Walnuts",
  desc_pan: "A pair of collector's walnuts in a wooden dish on a stone chess table in the park. Circle your finger and they chase each other round, clicking. One lap counts as a day, and over the days they darken and shine for good.",
  hint_pan: "Circle your finger to roll them",
  share_pan: "A pair of walnuts. One lap counts as a day:",
  pan_count: "Polished · {y} yr {d} d",
}

const zhCN: typeof en = {
  name_pan: "盘它",
  desc_pan: "公园石头棋盘桌上，一只木盘，一对文玩核桃。手指画圈，两颗核桃追着转，咔咔响。一圈算一天，盘久了颜色变深、包浆发亮，再也变不回去。",
  hint_pan: "手指画圈，盘起来",
  share_pan: "这儿有对核桃，盘一圈算一天：",
  pan_count: "盘龄 · {y} 年 {d} 天",
}

const es: typeof en = {
  name_pan: "Nueces Antiestrés",
  desc_pan: "Un par de nueces de coleccionista en un plato de madera, sobre una mesa de ajedrez de piedra en el parque. Dibuja círculos con el dedo y se persiguen, chasqueando. Cada vuelta cuenta como un día, y con los días se oscurecen y brillan para siempre.",
  hint_pan: "Dibuja círculos con el dedo para hacerlas rodar",
  share_pan: "Un par de nueces. Cada vuelta cuenta como un día:",
  pan_count: "Pulidas · {y} a {d} d",
}

const fr: typeof en = {
  name_pan: "Noix Antistress",
  desc_pan: "Une paire de noix de collection dans une coupelle en bois, sur une table d’échecs en pierre, au parc. Faites des cercles du doigt et elles se poursuivent en cliquetant. Un tour compte pour un jour, et au fil des jours elles foncent et brillent pour de bon.",
  hint_pan: "Fais des cercles du doigt pour les faire rouler",
  share_pan: "Une paire de noix. Un tour compte pour un jour :",
  pan_count: "Polies · {y} a {d} j",
}

const ja: typeof en = {
  name_pan: "くるみ回し",
  desc_pan: "公園の石の将棋台に木皿がひとつ、収集用のくるみが二つ。指で円を描くと、二つが追いかけ合ってカチカチ回る。一周で一日。日がたつほど色が深まり、艶が出て、もう元には戻らない。",
  hint_pan: "指で円を描いて回す",
  share_pan: "くるみが二つ。一周で一日：",
  pan_count: "磨き · {y} 年 {d} 日",
}

export default { en, 'zh-CN': zhCN, es, fr, ja }
