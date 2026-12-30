// Every theme is one line:  name | group | background | background 2 | card | text | accent
(function (root) {
  const LIST = `
Marshmallow|Sweet|#ffe3ec|#e6ecff|#fffafc|#4a3340|#d6457a
Marshmallow Yellow|Sweet|#fff0b8|#ffe0c7|#fffdf3|#4d3d1c|#b36b00
Marshmallow Mint|Sweet|#d2f5e3|#e4f0ff|#fafffc|#21433a|#12805f
Marshmallow Sky|Sweet|#d3ebff|#ece2ff|#fafdff|#243c56|#2c74c9
Toasted Marshmallow|Sweet|#f0d9bd|#d9b48f|#fffaf3|#4a3018|#a4561c
Cotton Candy|Sweet|#ffc9e3|#bfe3ff|#fff9fd|#47304f|#b83fa0
Bubblegum|Sweet|#ff9fc7|#ffc2dc|#fff5fa|#51203a|#c81e6e
Strawberry Milk|Sweet|#ffd3d3|#fff1ea|#fffafa|#552a2f|#cf3d52
Lemon Sorbet|Sweet|#fdf3a6|#eafac0|#fffff5|#45431a|#7d7300
Peach Fizz|Sweet|#ffd0b3|#ffe6d6|#fffaf6|#542f1e|#c9501c
Grape Soda|Sweet|#d9c3ff|#f1cdfb|#fcf9ff|#3b2659|#7a3fd1
Blueberry Muffin|Sweet|#c5cffa|#f0e2cf|#fbfbff|#2a3160|#4453c4
Caramel|Sweet|#f3c98b|#f7e0b8|#fffaf0|#4b2e0c|#a35a08
Macaron|Sweet|#d8f0dc|#ffdcea|#fffdfd|#3f3a45|#a34a86
Matcha Latte|Sweet|#cfe0ae|#efe9d2|#fcfdf5|#33401f|#55761b
Light|Light|#e9ebef|#e9ebef|#ffffff|#22252b|#2f6fed
Paper|Light|#ece7db|#ece7db|#fdfbf5|#38332a|#9b4a2a
Snow|Light|#eef4f9|#f8fbfd|#ffffff|#25323d|#1f7a9c
Cloud|Light|#dfe6ee|#f3f1f7|#ffffff|#333b48|#5b67c7
Porcelain|Light|#e4e9ea|#e4e9ea|#fbfdfd|#1f3034|#0c7a83
Linen|Light|#eee4da|#f6efe8|#fffdfa|#43352b|#a14f5a
Newspaper|Light|#e2e2df|#e2e2df|#f8f8f5|#1b1b1b|#b01e1e
Dark|Dark|#17181c|#17181c|#24262c|#eceef2|#7aa7ff
Midnight|Dark|#0c1226|#141b38|#1b2446|#e4e9ff|#8fa6ff
True Black|Dark|#000000|#000000|#131313|#ededed|#ffffff
Charcoal|Dark|#232323|#2b2b2b|#353535|#f0f0f0|#ffb454
Slate|Dark|#1d262e|#24303a|#2c3a46|#e3ebf1|#6fc3df
Espresso|Dark|#1f1612|#2a1d17|#36271f|#f4e8de|#e6a66b
Plum Night|Dark|#1d1226|#2a1838|#36224a|#f3e8fb|#d58cff
Dark Cherry|Dark|#220c14|#33101e|#401a2a|#ffe7ee|#ff7a9e
Deep Forest|Dark|#0e1c16|#152a20|#1e382b|#e2f3e9|#74d79a
Deep Sea|Dark|#04202b|#062f3c|#0d3f4e|#dcf5fa|#4fd6dc
Dark Marshmallow|Dark|#2a2029|#25243a|#383045|#fdeef5|#ff9dc0
Dark Matcha|Dark|#191e12|#232a18|#2f3821|#eef3df|#b6d46a
Forest|Nature|#bfd8c0|#dfe9cd|#f8fcf6|#20382a|#2a7a45
Ocean|Nature|#a9dbea|#c3eadf|#f5fcfd|#113c49|#07758f
Desert|Nature|#efc99f|#e7a98b|#fff8f0|#4e2a1a|#b0431e
Lavender Field|Nature|#cfc6f2|#dbe6cf|#fbfaff|#332c55|#6b52bf
Sunflower|Nature|#ffd54a|#ffe99a|#fffcef|#443200|#8f5e00
Cherry Blossom|Nature|#fbd1dc|#f3e6df|#fffafb|#4b2b33|#c2486b
Rainy Day|Nature|#b3c0cc|#cbd3d8|#f6f8fa|#28343f|#3d6787
Autumn|Nature|#e8b06a|#d98757|#fff7ec|#47220f|#a63c10
Glacier|Nature|#c5e8f0|#e6f3f7|#fbfeff|#1c3d4a|#157a94
Moss|Nature|#26301d|#34422a|#435236|#eef4e2|#c1dd7c
Volcano|Nature|#201514|#40160f|#4b231b|#ffeae3|#ff7f50
Aurora|Nature|#0b2430|#2a1a4a|#1f3550|#e6fbf4|#5ff0b4
Sunset|Sky|#ffb68a|#ff93ad|#fff7f4|#532033|#c22c56
Sunrise|Sky|#ffdf9e|#ffbfa8|#fffaf3|#53301f|#c2521a
Dusk|Sky|#3a2c58|#7a4365|#4b3763|#fdebf1|#ffb08a
Galaxy|Sky|#120b2e|#3a1552|#2d1c52|#efe7ff|#b794ff
Moonlight|Sky|#1c2333|#38435c|#333e55|#eef2fb|#ffe08a
Northern Night|Sky|#0a1a2f|#0d3b4f|#143a52|#e3f3fb|#7ee0ff
Neon|Bold|#0d0221|#1b0a3a|#25104d|#f6f0ff|#ff3ea5
Cyber Lime|Bold|#0f1410|#16201a|#202c23|#eaffe9|#a6ff3d
Arcade|Bold|#1a1040|#40106a|#341a63|#fff4d6|#ffd23f
Vaporwave|Bold|#ff9ae0|#8ce0ff|#fdf5ff|#3a1d5c|#a02bbd
Tangerine|Bold|#ff9a3c|#ffb765|#fff8ef|#4a2300|#b34700
Cherry Pop|Bold|#f0476a|#ff7d8f|#fff5f6|#4d0c1b|#c4163d
Electric Blue|Bold|#2f5bff|#5f8dff|#f3f6ff|#0f1e57|#2549e0
Banana|Bold|#ffe135|#ffe135|#fffdea|#3c3500|#806000
Retro Terminal|Retro|#07130a|#07130a|#10231a|#a6f5b5|#4dff7c
Amber Terminal|Retro|#170f02|#170f02|#2a1d08|#ffd38a|#ffb000
Windows 95|Retro|#008080|#008080|#d8d8d8|#111111|#000080
Game Handheld|Retro|#9bbc0f|#8bac0f|#dbe8a4|#0f380f|#306230
Seventies|Retro|#d98e4a|#c9653b|#fbeed6|#43210f|#8f3d14
Polaroid|Retro|#e9e2d0|#d4dcd8|#fffef8|#37342e|#c0533a
Typewriter|Retro|#d9d2c1|#d9d2c1|#f7f2e6|#2b2620|#7a2f2f
Synth Sunset|Retro|#2b1055|#d53a7d|#431b66|#ffeaf6|#ffcf56
Event Horizon|Space|#08080c|#241206|#221a17|#fbeee2|#ff9a3d
Black Hole|Space|#000000|#0b0b12|#101017|#f0ecff|#ffb35c
Supernova|Space|#2a0a2e|#7a1f3d|#3d1236|#ffeaf4|#ffc857
Nebula|Space|#1a1140|#0f3a5c|#231d52|#eeeaff|#ff8fd8
Milky Way|Space|#10142b|#2d2850|#202447|#eef0ff|#c9d2ff
Mars|Space|#c1532f|#8f3420|#fff3ec|#43160a|#a93a18
Saturn|Space|#e8cf9b|#c9a66b|#fffaee|#453311|#8a5f14
Neptune|Space|#1b3fa0|#2f6fd6|#eff5ff|#0d2255|#2456cf
Moon Dust|Space|#c9c9cf|#e2e2e6|#fafafb|#2b2b33|#5a5a78
Solar Flare|Space|#ff7a18|#ffcf33|#fffaec|#4a2000|#b84300
Deep Field|Space|#030711|#0a1a2e|#0d1b2c|#dfeeff|#66c7ff
Eclipse|Space|#16161a|#3a2a10|#232227|#fff6e0|#ffcc4d
Tokyo Night|Coder|#16161e|#1a1b26|#24283b|#c8d3f5|#82aaff
Dracula Style|Coder|#1e1f29|#282a36|#343746|#f8f8f2|#ff79c6
Nordic|Coder|#2e3440|#3b4252|#434c5e|#eceff4|#88c0d0
Warm Terminal|Coder|#282828|#32302f|#3c3836|#ebdbb2|#fabd2f
Solar Light|Coder|#eee8d5|#e4ddc8|#fdf6e3|#3b4f56|#2075a8
Solar Dark|Coder|#002b36|#073642|#0a3d4a|#dbe4e4|#2fb8ab
Monokai Mood|Coder|#1f201b|#272822|#34352d|#f8f8f2|#a6e22e
Rose Pine Mood|Coder|#191724|#1f1d2e|#2a273f|#e8e4f8|#ebbcba
Mocha Cat|Coder|#181825|#1e1e2e|#313244|#dbe2fb|#cba6f7
Matrix|Coder|#000500|#001a08|#06200f|#b6ffc6|#00ff66
Blueprint|Coder|#0f3d7a|#0f3d7a|#164a90|#eaf3ff|#9fd0ff
Latte|Cozy|#e2cdb4|#efe0cc|#fffaf3|#43301e|#87572a
Hot Cocoa|Cozy|#3a231a|#53352a|#472d22|#ffeedd|#ffb48a
Fireplace|Cozy|#2b1310|#5a2415|#3a1b14|#ffe9dc|#ff9252
Blanket|Cozy|#c9b6c9|#dccfd4|#fdfafc|#3e2f3e|#7e4f7e
Library|Cozy|#3b2a20|#4d3a2b|#f6ecd9|#33241a|#8a4b1f
Rainy Cafe|Cozy|#6b7f86|#8a9a94|#f7f8f5|#26343a|#2f6673
Autumn Sweater|Cozy|#b5603a|#d79a52|#fff7ea|#43210f|#96431c
Honey Toast|Cozy|#f2c14e|#f7dc9a|#fffbee|#46330a|#8a5a00
Gingerbread|Cozy|#a5683b|#c98f5d|#fff6ea|#3f220d|#8b4513
Pistachio|Cozy|#c5d8a4|#e2ebc9|#fcfef6|#2f3d1a|#54752a
Racing Red|Gaming|#120507|#2b060b|#24090e|#ffe9ec|#ff2e4d
Team Blue|Gaming|#04101f|#062a4f|#0a2340|#e4f2ff|#2ea8ff
Toxic|Gaming|#0b1204|#1c2b05|#19240a|#f2ffdc|#b9ff1a
Ultraviolet|Gaming|#12041f|#2f0a5c|#230d3d|#f6eaff|#c45cff
Gold Rank|Gaming|#171204|#3b2c07|#2a210b|#fff6da|#ffd034
Ice Rank|Gaming|#d8f1ff|#b7dcf5|#f8fdff|#16364d|#1777b0
Pixel Plumber|Gaming|#5c94fc|#5c94fc|#fff8f0|#2a1508|#c8280f
Block World|Gaming|#79b851|#8a5a34|#f7f3ea|#2d2414|#3f7a1f
Purple Stream|Gaming|#0e0e10|#1f1235|#1f1f27|#efeff1|#b48cff
Sakura|Places|#f8c8d8|#e8e0f0|#fffbfc|#4a2836|#b83e68
Santorini|Places|#2f78c4|#dbeaf6|#ffffff|#143250|#1f66b3
Sahara|Places|#e6b36a|#d98a4e|#fff8ec|#4a2a10|#a84a14
Amazonia|Places|#0f3b2a|#1f5c3a|#174733|#e6f8ea|#8be28f
Iceland|Places|#8fb3bf|#cfe0e2|#f8fbfb|#1f343c|#2b6e80
Lagoon|Places|#1fb5b0|#8be0cf|#f3fdfb|#0b3a3a|#0a7672
Alps|Places|#a9c4e0|#eef4f8|#ffffff|#22364d|#2f68a5
Havana|Places|#ff8c69|#5bc8c0|#fffaf2|#40241c|#b8401f
Kyoto|Places|#6d2e2e|#a8483c|#fdf4ea|#3b1717|#a5301f
Black and White|Simple|#ffffff|#ffffff|#ffffff|#000000|#000000
Ink|Simple|#1a1a1a|#1a1a1a|#fafafa|#111111|#333333
Fog|Simple|#d4d7da|#d4d7da|#f6f7f8|#2a2d31|#50606e
Graphite|Simple|#2d2f33|#2d2f33|#3a3d42|#f1f2f4|#b9c4d0
Sand|Simple|#e8dfd0|#e8dfd0|#fcf9f3|#3a3225|#7a6237
Mono Rose|Simple|#f2dede|#f2dede|#fffafa|#4a2a2a|#a14545
Mono Sea|Simple|#d9ecec|#d9ecec|#f9fdfd|#1d3a3a|#1f7373
Office Silver|Retro|#c3c3c3|#c3c3c3|#ffffff|#101010|#000082
Rolling Hills|Retro|#2a5fd8|#4c8cf0|#f4f3e8|#13233f|#1f7a1f
Gel Drops|Retro|#dfe6ee|#c7d3e2|#ffffff|#1c2733|#1d6fd6
Night Glass|Retro|#1b3a57|#3f7ea8|#f3f8fc|#14283a|#1c6ea4
Home Page 1999|Retro|#1a0066|#5b00a8|#000033|#e9ff70|#ff6ee0
Phosphor|Retro|#06130a|#06130a|#0a1c10|#8dffb0|#3ddc74
Pocket Phone|Retro|#46502a|#5e6b38|#b5c78a|#1f2611|#36451a
Mixtape|Retro|#f26b38|#f7c548|#fff6e3|#33202a|#a63a50
Groovy Kitchen|Retro|#a4521f|#d98b24|#fbeccb|#3d2210|#7a5c12
Newsprint 1931|Retro|#e7dfcd|#e7dfcd|#f7f2e6|#1d1a16|#8a1c1c
Save Point|Gaming|#22264b|#3c2f6e|#181b36|#f3f0ff|#ffb648
Milk Chrome|Bold|#cfd4de|#f1dcec|#fafbfe|#242838|#7a3fd0
Sketchbook|Cozy|#efe9dc|#efe9dc|#fffdf7|#2a2a2e|#33518f`;
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const themes = LIST.trim().split('\n').map((l) => {
    const [name, group, bg, bg2, card, text, accent] = l.split('|');
    return { id: slug(name), name, group, bg, bg2, card, text, accent };
  });
  // 24 colours, each in four moods.
  const HUES = 'Cherry 350,Coral 8,Pumpkin 22,Apricot 32,Amber 42,Lemon 54,Olive 68,Lime 84,Fern 108,Clover 134,Jade 152,Mint 166,Teal 178,Lagoon Blue 190,Sky 202,Azure 214,Cobalt 226,Indigo 242,Violet 260,Grape 276,Orchid 292,Magenta 308,Fuchsia 322,Rose 338'.split(',').map((x) => [x.slice(0, x.lastIndexOf(' ')), +x.slice(x.lastIndexOf(' ') + 1)]);
  const hsl = (h, s, l) => { const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
  // Moves lightness until the colour is readable on its background.
  const fit = (h, s, l, on, step) => { let c = hsl(h, s, l); while (contrast(c, on) < 4.6 && l > 0.05 && l < 0.95) c = hsl(h, s, (l += step)); return c; };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const readable = (bg, bg2 = bg) => Math.min(contrast('#ffffff', bg), contrast('#ffffff', bg2)) > Math.min(contrast('#1a1318', bg), contrast('#1a1318', bg2)) ? '#ffffff' : '#1a1318';
  const isDark = (t) => lum(t.card) < 0.2;
  const valid = (t) => t && typeof t.name === 'string' && ['bg', 'bg2', 'card', 'text', 'accent'].every((k) => /^#[0-9a-f]{6}$/i.test(t[k]));
  const find = (s) => [...(s.customThemes || []), ...themes].find((t) => t.id === s.theme) || themes[0];
  const vars = (t) => {
    // Text on the coloured frame: use the theme's own text when it reads well, else black or white.
    const frame = Math.min(contrast(t.text, t.bg), contrast(t.text, t.bg2)) >= 4.5 ? t.text : readable(t.bg, t.bg2);
    return { '--bg': t.bg, '--bg2': t.bg2, '--card': t.card, '--text': t.text, '--accent': t.accent, '--frame': frame, '--on-accent': contrast('#ffffff', t.accent) >= 4 ? '#ffffff' : '#1a1318' };
  };
  function apply(s, el) {
    const t = s.bg ? s : find(s);
    el = el || document.documentElement;
    for (const [k, v] of Object.entries(vars(t))) el.style.setProperty(k, v);
    el.style.colorScheme = isDark(t) ? 'dark' : 'light';
    if (!s.bg) {
      el.style.setProperty('--r', s.radius + 'px');
      el.dataset.motion = s.animations ? 'on' : 'off';
      el.dataset.pattern = s.pattern; el.dataset.shape = s.shape; el.dataset.effect = s.effect;
      el.style.setProperty('--font', (FONTS[s.font] || FONTS.system)[1]);
      el.dataset.compact = s.compact;
    }
  }
  for (const [name, h] of HUES) {
    const add = (mood, bg, bg2, card, text, s, l, step) => themes.push({ id: slug(name + '-' + mood), name: name + ' ' + mood, group: mood, bg, bg2, card, text, accent: fit(h, s, l, card, step) });
    add('Pastel', hsl(h, 0.72, 0.86), hsl((h + 40) % 360, 0.65, 0.91), hsl(h, 0.6, 0.99), hsl(h, 0.35, 0.18), 0.6, 0.42, -0.02);
    add('Vivid', hsl(h, 0.82, 0.56), hsl((h + 28) % 360, 0.85, 0.62), hsl(h, 0.7, 0.98), hsl(h, 0.55, 0.14), 0.8, 0.4, -0.02);
    add('Velvet', hsl(h, 0.42, 0.13), hsl((h + 30) % 360, 0.45, 0.2), hsl(h, 0.34, 0.2), hsl(h, 0.5, 0.94), 0.85, 0.7, 0.02);
    add('Ink', '#0a0a0c', '#0a0a0c', '#17171b', '#eeeef2', 0.85, 0.66, 0.02);
  }
  const FONTS = { system: ['Standard', '"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif'], round: ['Soft', '"Comic Neue","Trebuchet MS","Segoe UI",sans-serif'], serif: ['Bookish', 'Georgia,Cambria,serif'], slab: ['Classic', '"Palatino Linotype","Book Antiqua",serif'], mono: ['Code', '"Cascadia Code",Consolas,monospace'], wide: ['Wide', 'Verdana,"Segoe UI",sans-serif'], slim: ['Slim', '"Bahnschrift SemiCondensed",Bahnschrift,"Segoe UI",sans-serif'], comic: ['Handmade', '"Ink Free","Segoe Print","Comic Sans MS",cursive'], type: ['Typewriter', '"Courier New",monospace'], office: ['Office', 'Tahoma,"MS Sans Serif",Geneva,sans-serif'], pixel: ['Terminal', '"Lucida Console","Cascadia Mono",Consolas,monospace'], glossy: ['Rounded screen', '"Lucida Sans Unicode","Lucida Grande",Tahoma,sans-serif'], news: ['Newspaper', '"Book Antiqua","Times New Roman",serif'], bold: ['Poster', '"Bahnschrift","Arial Black",sans-serif'] };
  const PATTERNS = [['none', 'Plain'], ['dots', 'Dots'], ['grid', 'Grid'], ['stripes', 'Stripes'], ['stars', 'Stars'], ['bubbles', 'Bubbles'], ['checker', 'Checkers'], ['waves', 'Waves'], ['rays', 'Rays'], ['glow', 'Glow'], ['paper', 'Notebook'], ['blobs', 'Colour clouds'], ['plaid', 'Plaid'], ['diamonds', 'Diamonds'], ['bricks', 'Bricks'], ['scales', 'Scales'], ['zigzag', 'Zigzag'], ['triangles', 'Triangles'], ['rings', 'Rings'], ['confetti', 'Confetti'], ['pixels', 'Pixels'], ['horizon', 'Horizon grid'], ['aurora', 'Northern lights'], ['rain', 'Rain'], ['weave', 'Woven'], ['sunrise', 'Sunrise'], ['cross', 'Little crosses'], ['tiles', 'Old bathroom'], ['hills', 'Hills']];
  const EFFECTS = [['none', 'Smooth'], ['flat', 'One colour'], ['glass', 'Glass'], ['outline', 'Outlined'], ['neon', 'Neon edge'], ['shadow', 'Floating'], ['retro', 'Raised'], ['gel', 'Glossy'], ['pixel', 'Pixel edges'], ['sketch', 'Drawn by hand'], ['titlebar', 'Title bar']];
  // Whole looks: theme, font, tab shape, corners, pattern and window style together.
  const LOOKS = [
    ['Singularity', 'black-hole', 'system', 'pill', 18, 'stars', 'neon'], ['Sticker Book', 'marshmallow-yellow', 'comic', 'pill', 24, 'dots', 'outline'], ['Hacker', 'matrix', 'mono', 'line', 0, 'grid', 'outline'],
    ['Paperback', 'paper', 'serif', 'attached', 4, 'paper', 'flat'], ['Frosted', 'glacier', 'slim', 'pill', 20, 'glow', 'glass'], ['Office 1995', 'windows-95', 'type', 'attached', 0, 'none', 'retro'],
    ['Arcade Cabinet', 'arcade', 'bold', 'box', 6, 'checker', 'neon'], ['Soft Serve', 'cotton-candy', 'round', 'pill', 28, 'bubbles', 'shadow'], ['Newsroom', 'newspaper', 'slab', 'line', 0, 'none', 'flat'],
    ['Drafting Table', 'blueprint', 'mono', 'box', 2, 'grid', 'outline'], ['Night Drive', 'synth-sunset', 'wide', 'line', 10, 'rays', 'neon'], ['Tea House', 'matcha-latte', 'serif', 'pill', 12, 'waves', 'shadow'],
    ['Minimal', 'black-and-white', 'system', 'line', 8, 'none', 'flat'], ['Deep Space', 'nebula', 'slim', 'pill', 22, 'stars', 'glass'], ['Picnic', 'strawberry-milk', 'round', 'attached', 14, 'checker', 'none'], ['Cosy Desk', 'hot-cocoa', 'slab', 'box', 10, 'glow', 'shadow'],
    ['Office Silver 1995', 'office-silver', 'office', 'attached', 0, 'none', 'retro'], ['Family Computer 2001', 'rolling-hills', 'office', 'attached', 7, 'hills', 'titlebar'], ['Gel Buttons 2000', 'gel-drops', 'glossy', 'pill', 16, 'stripes', 'gel'],
    ['See-through 2007', 'night-glass', 'system', 'attached', 7, 'aurora', 'glass'], ['My Home Page 1999', 'home-page-1999', 'comic', 'box', 0, 'stars', 'retro'], ['Green Screen 1983', 'phosphor', 'pixel', 'box', 0, 'grid', 'pixel'],
    ['Pocket Phone 1998', 'pocket-phone', 'pixel', 'box', 4, 'pixels', 'pixel'], ['Mixtape 1986', 'mixtape', 'wide', 'pill', 10, 'zigzag', 'outline'], ['Groovy Kitchen 1974', 'groovy-kitchen', 'round', 'pill', 26, 'rings', 'flat'],
    ['Front Page 1931', 'newsprint-1931', 'news', 'line', 0, 'none', 'flat'], ['Save Point', 'save-point', 'pixel', 'box', 0, 'confetti', 'pixel'], ['Millennium Chrome', 'milk-chrome', 'glossy', 'pill', 22, 'diamonds', 'gel'],
    ['Sketchbook', 'sketchbook', 'comic', 'attached', 12, 'cross', 'sketch'], ['Outrun', 'synth-sunset', 'wide', 'line', 6, 'horizon', 'neon'], ['Swimming Pool', 'lagoon', 'slim', 'box', 8, 'tiles', 'shadow'], ['Cabin Blanket', 'blanket', 'serif', 'box', 8, 'plaid', 'none'],
  ].map(([name, theme, font, shape, radius, pattern, effect]) => ({ name, theme, font, shape, radius, pattern, effect }));
  const api = { FONTS, PATTERNS, EFFECTS, LOOKS, themes, find, apply, vars, isDark, valid, contrast, lum };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Themes = api;
})(this);
