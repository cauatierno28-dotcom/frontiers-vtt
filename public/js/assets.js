/* Frontiers VTT — pacote de assets de mesa (arte própria em SVG).
   Ícones de condição/magia (objetos de mesa ficam para depois, a pedido do Cauã).
   Só o necessário: um toque põe a peça na mesa, sem poluir a navegação. */
const FrontiersAssets = (() => {
  const INK = '#241433';
  const ct = ' stroke="' + INK + '" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"';


  const GLIFOS = {
    fogo: '<path d="M100 34 Q134 76 120 114 Q110 138 100 138 Q90 138 80 114 Q66 76 100 34 Z" fill="#f28c3c"/>' +
      '<path d="M100 76 Q118 98 110 120 Q104 132 100 132 Q96 132 90 120 Q82 98 100 76 Z" fill="#fbe3a1"/>',
    gelo: '<g stroke="#9fd8f2" stroke-width="10" stroke-linecap="round">' +
      '<line x1="100" y1="36" x2="100" y2="164"/><line x1="44" y1="68" x2="156" y2="132"/>' +
      '<line x1="156" y1="68" x2="44" y2="132"/></g>' +
      '<g stroke="#d9f2fd" stroke-width="6" stroke-linecap="round">' +
      '<path d="M100 36 l-16 16 M100 36 l16 16 M100 164 l-16-16 M100 164 l16-16"/></g>',
    raio: '<path d="M112 26 L58 112 L94 112 L82 176 L146 84 L108 84 Z" fill="#f6d67c"/>',
    cura: '<path d="M84 44 h32 v40 h40 v32 h-40 v40 h-32 v-40 h-40 v-32 h40 Z" fill="#7fc97f"/>',
    veneno: '<circle cx="100" cy="92" r="40" fill="#e8f3e2"/>' +
      '<circle cx="84" cy="90" r="10" fill="#241433"/><circle cx="116" cy="90" r="10" fill="#241433"/>' +
      '<path d="M100 100 l-8 16 h16 Z" fill="#241433"/>' +
      '<rect x="78" y="126" width="44" height="24" rx="8" fill="#e8f3e2"/>' +
      '<path d="M90 128 v20 M100 128 v20 M110 128 v20" stroke="#241433" stroke-width="4"/>' +
      '<circle cx="146" cy="52" r="12" fill="#7fc97f"/><circle cx="58" cy="44" r="9" fill="#7fc97f"/>',
    sono: '<path d="M132 38 a66 66 0 1 0 30 92 a54 54 0 0 1-30-92 Z" fill="#c4a8ff"/>' +
      '<text x="128" y="66" font-size="42" font-weight="800" fill="#f6d67c" font-family="sans-serif">z</text>' +
      '<text x="150" y="42" font-size="30" font-weight="800" fill="#f6d67c" font-family="sans-serif">z</text>',
    invisivel: '<path d="M28 100 Q100 34 172 100 Q100 166 28 100 Z" fill="none" stroke="#a79cc4" stroke-width="10"/>' +
      '<circle cx="100" cy="100" r="24" fill="#a79cc4" opacity="0.55"/>' +
      '<line x1="44" y1="156" x2="156" y2="44" stroke="#e0655a" stroke-width="11" stroke-linecap="round"/>',
    caido: '<circle cx="66" cy="128" r="24" fill="#f6c88f"/>' +
      '<path d="M88 140 Q140 118 168 140 L160 160 Q116 166 84 156 Z" fill="#8b5cf6"/>' +
      '<path d="M56 122 l12 12 M68 122 l-12 12" stroke="#241433" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M52 74 l4 9 10 1.4 -7.2 6.8 1.8 9.8 -8.6-4.8 -8.6 4.8 1.8-9.8 -7.2-6.8 10-1.4 Z" fill="#f6d67c"/>' +
      '<path d="M132 52 l3 7 7.6 1 -5.5 5.3 1.3 7.6 -6.4-3.4 -6.4 3.4 1.3-7.6 -5.5-5.3 7.6-1 Z" fill="#f6d67c"/>',
    escudo: '<path d="M100 30 L156 50 V104 Q156 150 100 176 Q44 150 44 104 V50 Z" fill="#6d43b8"/>' +
      '<path d="M100 46 L140 60 V102 Q140 136 100 158 Q60 136 60 102 V60 Z" fill="#8b5cf6"/>' +
      '<circle cx="100" cy="102" r="17" fill="#f6d67c"/>',
    coracao: '<path d="M100 164 C40 118 36 66 66 48 Q88 36 100 58 Q112 36 134 48 C164 66 160 118 100 164 Z" fill="#e0655a"/>' +
      '<ellipse cx="72" cy="74" rx="14" ry="9" fill="#ffffff" opacity="0.45" transform="rotate(-24 72 74)"/>',
    estrela: '<path d="M100 28 l20 44 48 6 -35 33 9 48 -42-24 -42 24 9-48 -35-33 48-6 Z" fill="#f6d67c"/>',
    alvo: '<circle cx="100" cy="100" r="68" fill="#f7f3fb"/><circle cx="100" cy="100" r="48" fill="#e0655a"/>' +
      '<circle cx="100" cy="100" r="28" fill="#f7f3fb"/><circle cx="100" cy="100" r="12" fill="#e0655a"/>',
  };

  const ICONES = [
    { id: 'fogo', nome: 'Fogo / queimando' }, { id: 'gelo', nome: 'Gelo / congelado' },
    { id: 'raio', nome: 'Raio / choque' }, { id: 'cura', nome: 'Cura' },
    { id: 'veneno', nome: 'Veneno' }, { id: 'sono', nome: 'Sono' },
    { id: 'invisivel', nome: 'Invisível' }, { id: 'caido', nome: 'Caído' },
    { id: 'escudo', nome: 'Escudo / protegido' }, { id: 'coracao', nome: 'Vida' },
    { id: 'estrela', nome: 'Estrela / destaque' }, { id: 'alvo', nome: 'Alvo / marcado' },
  ];

  function svgIcone(id) {
    const g = GLIFOS[id];
    if (!g) return '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img">' +
      '<circle cx="100" cy="100" r="92" fill="#1a1030"/>' +
      '<circle cx="100" cy="100" r="92" fill="none" stroke="#8b5cf6" stroke-width="6"/>' + g + '</svg>';
  }
  const dataUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

  return { ICONES, svgIcone, dataUrl };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = FrontiersAssets;
if (typeof window !== 'undefined') window.FrontiersAssets = FrontiersAssets;
