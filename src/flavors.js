// One entry per entremet. color/deep/glow drive the page theme and the ring
// background; glaze/mousse/insert/crunch/base build the 3D cake and its
// cross-section. Layer names feed the "Inside" story callouts.
export const FLAVORS = [
  {
    id: 'grand-cru-chocolate', name: 'Grand Cru Chocolate', lines: ['GRAND CRU', 'CHOCOLATE'],
    shape: 'dome', collar: { kind: 'pearl', color: '#2a140b' }, insert2: '#8a5a34', insert2Name: 'Praliné crémeux',
    color: '#6b3424', deep: '#2a120a', glow: '#b0674a', ink: '#ffffff', accent: '#e0a458',
    glaze: '#2a120b', finish: 'mirror', mousse: '#5e3626', insert: '#341910', crunch: '#8a5a2e', base: '#2e1a12',
    mousseName: '70% dark chocolate mousse', insertName: 'Dark chocolate crémeux', crunchName: 'Praline feuilletine', baseName: 'Flourless chocolate biscuit',
    ingredients: ['shard', 'curl', 'cocoa', 'gold'], decor: [['shard', 3], ['curl', 2], ['gold', 3]],
    tag: 'Dark, deep and silky. For the chocolate purist.',
  },
  {
    id: 'mango-passion', name: 'Mango Passion', lines: ['MANGO', 'PASSION'],
    shape: 'drum', collar: { kind: 'flake', color: '#f3e7cc' }, insert2: '#ffc24a', insert2Name: 'Mango jelly',
    color: '#f39a16', deep: '#a85300', glow: '#ffc35a', ink: '#ffffff', accent: '#e8283c',
    glaze: '#e98a0b', finish: 'mirror', mousse: '#ffd98a', insert: '#ff7f11', crunch: '#ecd29a', base: '#f3e2b4',
    mousseName: 'Mango white-chocolate mousse', insertName: 'Passion fruit crémeux', crunchName: 'Toasted coconut crumble', baseName: 'Coconut dacquoise',
    ingredients: ['mango', 'passion', 'coconut', 'mint'], decor: [['mango', 5], ['passion', 1], ['mint', 2], ['gold', 2]],
    tag: 'Sunny, tropical and sharp.',
  },
  {
    id: 'salted-caramel', name: 'Salted Caramel', lines: ['SALTED', 'CARAMEL'],
    shape: 'drum', collar: { kind: 'chop', color: '#a8703a' }, insert2: '#5a3018', insert2Name: 'Milk chocolate crémeux',
    color: '#c47a2c', deep: '#663408', glow: '#f0b064', ink: '#ffffff', accent: '#ff6a1a',
    glaze: '#93491a', finish: 'mirror', mousse: '#e2c29c', insert: '#9c5216', crunch: '#8c5c2c', base: '#c99459',
    mousseName: 'Milk chocolate mousse', insertName: 'Soft salted caramel', crunchName: 'Pecan praline crunch', baseName: 'Almond sponge',
    ingredients: ['caramel', 'salt', 'praline', 'hazelnut'], decor: [['praline', 2], ['caramel', 3], ['hazelnut', 3], ['gold', 2]],
    tag: 'Butter, burnt sugar and a pinch of fleur de sel.',
  },
  {
    id: 'matcha-strawberry', name: 'Matcha Strawberry', lines: ['MATCHA', 'STRAWBERRY'],
    shape: 'drum', collar: { kind: 'pearl', color: '#f2ead8' }, insert2: '#f5ecd8', insert2Name: 'Vanilla crémeux',
    color: '#5f9a35', deep: '#24521a', glow: '#a6d46c', ink: '#ffffff', accent: '#ff4b5c',
    glaze: '#6a8c32', finish: 'mirror', mousse: '#c5d4a0', insert: '#de2e3c', crunch: '#eee0c2', base: '#a8c27a',
    mousseName: 'Matcha white-chocolate mousse', insertName: 'Strawberry confit', crunchName: 'Vanilla sablé', baseName: 'Matcha sponge',
    ingredients: ['strawberry', 'matcha', 'matchaMacaron'], decor: [['strawberry', 5], ['matchaMacaron', 1], ['mint', 2], ['gold', 1]],
    tag: 'Grassy matcha, bright strawberry.',
  },
  {
    id: 'raspberry-pistachio', name: 'Raspberry Pistachio', lines: ['RASPBERRY', 'PISTACHIO'],
    shape: 'drum', collar: { kind: 'chop', color: '#8fae4a' }, insert2: '#a8b867', insert2Name: 'Pistachio crémeux',
    color: '#d01f4c', deep: '#730a28', glow: '#ff5a82', ink: '#ffffff', accent: '#ff3d6e',
    glaze: '#b3123d', finish: 'mirror', mousse: '#bcc98a', insert: '#b80f2e', crunch: '#9cae56', base: '#cfc68a',
    mousseName: 'Sicilian pistachio mousse', insertName: 'Raspberry confit', crunchName: 'Pistachio crunch', baseName: 'Pistachio dacquoise',
    ingredients: ['raspberry', 'pistachio', 'mint'], decor: [['raspberry', 6], ['macaron', 1], ['pistachio', 4], ['gold', 2]],
    tag: 'The house favourite. Nutty, tart, glossy.',
  },
  {
    id: 'lemon-yuzu', name: 'Lemon Yuzu', lines: ['LEMON', 'YUZU'],
    shape: 'drum', collar: { kind: 'chop', color: '#e2c48a' }, insert2: '#f7dc5a', insert2Name: 'Lemon curd',
    color: '#efc51b', deep: '#9c7a00', glow: '#ffe56a', ink: '#ffffff', accent: '#3d5afe',
    glaze: '#efd04e', finish: 'velvet', mousse: '#fff2b4', insert: '#44337f', crunch: '#e6cd92', base: '#f3e2a6',
    mousseName: 'Yuzu mousse', insertName: 'Blueberry compote', crunchName: 'Sablé breton', baseName: 'Lemon almond sponge',
    ingredients: ['lemon', 'yuzu', 'blueberry'], decor: [['lemon', 2], ['blueberry', 7], ['mint', 2]],
    tag: 'Velvet-sprayed, zesty and cool.',
  },
  {
    id: 'cassis-violette', name: 'Cassis Violette', lines: ['CASSIS', 'VIOLETTE'],
    shape: 'dome', collar: { kind: 'pearl', color: '#d9b45e', metal: true }, insert2: '#b07ad0', insert2Name: 'Violet crémeux',
    color: '#7a3cae', deep: '#3e1468', glow: '#b986ea', ink: '#ffffff', accent: '#ff7a1a',
    glaze: '#4c1e6c', finish: 'mirror', mousse: '#d3b0e0', insert: '#3a0e4a', crunch: '#e8d6b4', base: '#e0cfa8',
    mousseName: 'Blackcurrant mousse', insertName: 'Violet & cassis confit', crunchName: 'Almond sablé', baseName: 'Almond dacquoise',
    ingredients: ['blackcurrant', 'flower'], decor: [['blackcurrant', 9], ['flower', 3], ['gold', 2]],
    tag: 'A Parisian classic: dark berry, floral finish.',
  },
  {
    id: 'black-forest', name: 'Black Forest', lines: ['BLACK', 'FOREST'],
    shape: 'drum', collar: { kind: 'chop', color: '#3a1d12' }, insert2: '#3a1d12', insert2Name: 'Dark chocolate crémeux',
    color: '#8c1230', deep: '#2c0610', glow: '#e04a6c', ink: '#ffffff', accent: '#ff3d55',
    glaze: '#2b0d10', finish: 'velvet', mousse: '#f4ece0', insert: '#8a0e22', crunch: '#2e160e', base: '#3a1d12',
    mousseName: 'Kirsch chantilly mousse', insertName: 'Griotte cherry compote', crunchName: 'Cocoa nib crunch', baseName: 'Chocolate sponge',
    ingredients: ['cherry', 'curl', 'shard'], decor: [['cherry', 4], ['curl', 3], ['shard', 2]],
    tag: 'Cherries, cream and dark chocolate velvet.',
  },
  {
    id: 'hazelnut-praline', name: 'Hazelnut Praliné', lines: ['HAZELNUT', 'PRALINÉ'],
    shape: 'drum', collar: { kind: 'chop', color: '#b98546' }, insert2: '#c9a06a', insert2Name: 'Hazelnut crémeux',
    color: '#a5672e', deep: '#4c280b', glow: '#e2a868', ink: '#ffffff', accent: '#ff7a1a',
    glaze: '#a36c2c', finish: 'mirror', mousse: '#caa47c', insert: '#7a4a22', crunch: '#a8743c', base: '#b98b56',
    mousseName: 'Gianduja mousse', insertName: 'Praliné crémeux', crunchName: 'Hazelnut feuilletine', baseName: 'Hazelnut dacquoise',
    ingredients: ['hazelnut', 'praline', 'gold'], decor: [['praline', 2], ['hazelnut', 5], ['gold', 3]],
    tag: 'Roasted hazelnut, all the way down.',
  },
];

export const DEFAULT_FLAVOR = 4; // Raspberry Pistachio
export const CAKE_PRICE = 68;      // 8-inch (20 cm) entremet, serves 8–10
export const CAKE_SIZE = '8" · SERVES 8–10';
export const PIECE_PRICE = 9.5;    // petit gâteau, serves 1
export const BOX_PRICE = 24;       // box of 3 petits gâteaux
