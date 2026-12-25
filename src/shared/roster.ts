import type { PieceColor, PieceIdentity, PieceType, PromotionPiece } from './types.ts';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export const SIDE_LABEL: Record<PieceColor, string> = {
  w: 'Bone & Gold',
  b: 'Obsidian & Turquoise',
};

interface BackRankMeta {
  type: PieceType;
  variant: string;
  rank: string;
  monument: string;
  location: string;
  coords: string;
  era: string;
  desc: string;
}

export const BACK_RANK_ROSTER: readonly BackRankMeta[] = [
  {
    type: 'r',
    variant: 'el_castillo',
    rank: 'Queenside Rook',
    monument: 'Temple of Kukulcán (El Castillo)',
    location: 'Chichén Itzá, Yucatán, Mexico',
    coords: '20.6829° N, 88.5686° W',
    era: 'Late Classic / Terminal Maya',
    desc: 'A 9-tiered stepped pyramid with four steep central staircases designed so the equinox sun casts a descending feathered serpent shadow.',
  },
  {
    type: 'n',
    variant: 'palace_jaguars',
    rank: 'Queenside Knight',
    monument: 'Palace of the Jaguars',
    location: 'Teotihuacán, State of Mexico',
    coords: '19.6925° N, 98.8438° W',
    era: 'Classic Teotihuacán',
    desc: 'Guardian jaguar-warrior motif inspired by the vibrant murals and carved stone reliefs surrounding the ancient highland metropolis.',
  },
  {
    type: 'b',
    variant: 'palenque',
    rank: 'Queenside Bishop',
    monument: 'Temple of the Inscriptions',
    location: 'Palenque, Chiapas, Mexico',
    coords: '17.4848° N, 92.0459° W',
    era: 'Classic Maya',
    desc: 'Slender priestly stele figure holding a ceremonial serpent bar, echoing the carved limestone reliefs of Kʼinich Janaabʼ Pakal’s tomb.',
  },
  {
    type: 'q',
    variant: 'uxmal',
    rank: 'Queen',
    monument: 'House of the Governor',
    location: 'Uxmal, Yucatán, Mexico',
    coords: '20.3594° N, 89.7714° W',
    era: 'Puuc Classic Maya',
    desc: 'Ornate royal figure adorned with a broad collar pectoral, circular medallion, and flaring double-plumed headdress honoring Maya royalty.',
  },
  {
    type: 'k',
    variant: 'tikal',
    rank: 'King',
    monument: 'Temple I (Temple of the Great Jaguar)',
    location: 'Tikal, Petén, Guatemala',
    coords: '17.2220° N, 89.6237° W',
    era: 'Classic Maya',
    desc: 'Tallest commanding figure on the board, crowned in towering tiered quetzal plumes representing the divine ruler (Ajaw) of Tikal.',
  },
  {
    type: 'b',
    variant: 'copan',
    rank: 'Kingside Bishop',
    monument: 'Great Plaza Stelae',
    location: 'Copán, Honduras',
    coords: '14.8400° N, 89.1400° W',
    era: 'Classic Maya',
    desc: 'High priest figure echoing the deeply sculpted limestone stelae and glyphic panels standing across Copán’s Great Plaza.',
  },
  {
    type: 'n',
    variant: 'ballcourt_jaguars',
    rank: 'Kingside Knight',
    monument: 'Temple of the Jaguars (Great Ballcourt)',
    location: 'Chichén Itzá, Yucatán, Mexico',
    coords: '20.6844° N, 88.5697° W',
    era: 'Terminal Classic Maya',
    desc: 'Crouching jaguar military order totem with geometric shield crest and protruding fangs overlooking the Great Ballcourt.',
  },
  {
    type: 'r',
    variant: 'pyramid_sun',
    rank: 'Kingside Rook',
    monument: 'Pyramid of the Sun',
    location: 'Teotihuacán, State of Mexico',
    coords: '19.6923° N, 98.8435° W',
    era: 'Classic Teotihuacán',
    desc: 'A broad, monumental 5-tiered stepped pyramid anchoring the Avenue of the Dead with a wide footprint and commanding central staircase.',
  },
];

interface PawnMeta {
  monument: string;
  location: string;
  coords: string;
  era: string;
  desc: string;
  hScale: number;
  capTilt: number;
  wideFactor: number;
}

export const PAWN_ROSTER: readonly PawnMeta[] = [
  {
    monument: 'San Lorenzo Monument 1 (El Rey)',
    location: 'San Lorenzo Tenochtitlán, Veracruz',
    coords: '17.7528° N, 94.7564° W',
    era: 'Olmec (c. 1200–900 BCE)',
    desc: 'Colossal basalt head featuring a classic smooth domed helmet and bold brow ridge.',
    hScale: 1.0,
    capTilt: 0.0,
    wideFactor: 1.02,
  },
  {
    monument: 'San Lorenzo Monument 4',
    location: 'San Lorenzo Tenochtitlán, Veracruz',
    coords: '17.7528° N, 94.7564° W',
    era: 'Olmec (c. 1200–900 BCE)',
    desc: 'Carved monolithic head distinguished by an asymmetric rope-band trim across the forehead.',
    hScale: 0.96,
    capTilt: 0.06,
    wideFactor: 0.98,
  },
  {
    monument: 'San Lorenzo Monument 5',
    location: 'San Lorenzo Tenochtitlán, Veracruz',
    coords: '17.7528° N, 94.7564° W',
    era: 'Olmec (c. 1200–900 BCE)',
    desc: 'Slightly narrower jawline flanked by vertical earflare bars in volcanic stone.',
    hScale: 0.99,
    capTilt: -0.04,
    wideFactor: 0.95,
  },
  {
    monument: 'San Lorenzo Monument 7',
    location: 'San Lorenzo Tenochtitlán, Veracruz',
    coords: '17.7528° N, 94.7564° W',
    era: 'Olmec (c. 1200–900 BCE)',
    desc: 'Flattened crest cap with broad cheekbones and a stern, weathered gaze.',
    hScale: 0.94,
    capTilt: 0.02,
    wideFactor: 1.05,
  },
  {
    monument: 'San Lorenzo Monument 8',
    location: 'San Lorenzo Tenochtitlán, Veracruz',
    coords: '17.7528° N, 94.7564° W',
    era: 'Olmec (c. 1200–900 BCE)',
    desc: 'Deep-set eyes and slightly parted lips carved into dense Gulf Coast basalt.',
    hScale: 1.02,
    capTilt: -0.03,
    wideFactor: 1.0,
  },
  {
    monument: 'San Lorenzo Monument 10',
    location: 'San Lorenzo Tenochtitlán, Veracruz',
    coords: '17.7528° N, 94.7564° W',
    era: 'Olmec (c. 1200–900 BCE)',
    desc: 'Distinct diagonal strap ridge running down the temples of its close-fitting helmet.',
    hScale: 0.97,
    capTilt: 0.05,
    wideFactor: 0.97,
  },
  {
    monument: 'La Venta Monument 1',
    location: 'La Venta, Tabasco, Mexico',
    coords: '18.1031° N, 94.0414° W',
    era: 'Olmec (c. 900–400 BCE)',
    desc: 'Taller crown profile with a raised frontal headband notch excavated at La Venta.',
    hScale: 1.05,
    capTilt: 0.0,
    wideFactor: 0.99,
  },
  {
    monument: 'La Venta Monument 4',
    location: 'La Venta, Tabasco, Mexico',
    coords: '18.1031° N, 94.0414° W',
    era: 'Olmec (c. 900–400 BCE)',
    desc: 'Squarer, heavy boulder silhouette featuring a recessed chin line and thick earflares.',
    hScale: 0.95,
    capTilt: -0.05,
    wideFactor: 1.06,
  },
];

export const PROMOTION_META: Record<PromotionPiece, BackRankMeta> = {
  q: BACK_RANK_ROSTER[3],
  r: BACK_RANK_ROSTER[0],
  b: BACK_RANK_ROSTER[2],
  n: BACK_RANK_ROSTER[1],
};

export function createInitialPiecesBySquare(): Record<string, PieceIdentity> {
  const map: Record<string, PieceIdentity> = {};

  for (let col = 0; col < 8; col++) {
    const file = FILES[col];
    const backMeta = BACK_RANK_ROSTER[col];
    const pawnMeta = PAWN_ROSTER[col];

    // White (Bone & Gold) — Rank 1 & Rank 2
    map[`${file}1`] = {
      id: `w_back_${file}`,
      color: 'w',
      initialType: backMeta.type,
      type: backMeta.type,
      variant: backMeta.variant,
      rank: backMeta.rank,
      monument: backMeta.monument,
      location: backMeta.location,
      coords: backMeta.coords,
      era: backMeta.era,
      desc: backMeta.desc,
    };
    map[`${file}2`] = {
      id: `w_pawn_${file}`,
      color: 'w',
      initialType: 'p',
      type: 'p',
      variant: 'olmec_head',
      rank: `Pawn (${file.toUpperCase()}-File)`,
      monument: pawnMeta.monument,
      location: pawnMeta.location,
      coords: pawnMeta.coords,
      era: pawnMeta.era,
      desc: pawnMeta.desc,
      hScale: pawnMeta.hScale,
      capTilt: pawnMeta.capTilt,
      wideFactor: pawnMeta.wideFactor,
    };

    // Black (Obsidian & Turquoise) — Rank 8 & Rank 7
    map[`${file}8`] = {
      id: `b_back_${file}`,
      color: 'b',
      initialType: backMeta.type,
      type: backMeta.type,
      variant: backMeta.variant,
      rank: backMeta.rank,
      monument: backMeta.monument,
      location: backMeta.location,
      coords: backMeta.coords,
      era: backMeta.era,
      desc: backMeta.desc,
    };
    map[`${file}7`] = {
      id: `b_pawn_${file}`,
      color: 'b',
      initialType: 'p',
      type: 'p',
      variant: 'olmec_head',
      rank: `Pawn (${file.toUpperCase()}-File)`,
      monument: pawnMeta.monument,
      location: pawnMeta.location,
      coords: pawnMeta.coords,
      era: pawnMeta.era,
      desc: pawnMeta.desc,
      hScale: pawnMeta.hScale,
      capTilt: pawnMeta.capTilt,
      wideFactor: pawnMeta.wideFactor,
    };
  }

  return map;
}

/**
 * Computes piece identities and captured lists by replaying moves deterministically
 * from the starting position so identities stay accurate across castling, en passant,
 * promotions, undos, and reconnects.
 */
export function replayPieceIdentities(
  moves: Array<{ from: string; to: string; flags: string; color: PieceColor; promotion?: PromotionPiece }>
): {
  piecesBySquare: Record<string, PieceIdentity>;
  captured: { w: PieceIdentity[]; b: PieceIdentity[] };
} {
  const piecesBySquare = createInitialPiecesBySquare();
  const captured: { w: PieceIdentity[]; b: PieceIdentity[] } = { w: [], b: [] };

  for (const m of moves) {
    const moving = piecesBySquare[m.from];
    if (!moving) continue;

    // Handle en passant capture (captured pawn sits on destination file & source rank)
    if (m.flags.includes('e')) {
      const epSquare = `${m.to[0]}${m.from[1]}`;
      const epTarget = piecesBySquare[epSquare];
      if (epTarget) {
        captured[epTarget.color].push(epTarget);
        delete piecesBySquare[epSquare];
      }
    } else if (piecesBySquare[m.to]) {
      const target = piecesBySquare[m.to];
      captured[target.color].push(target);
    }

    delete piecesBySquare[m.from];

    if (m.promotion) {
      const promoMeta = PROMOTION_META[m.promotion];
      piecesBySquare[m.to] = {
        ...moving,
        type: m.promotion,
        variant: promoMeta.variant,
        rank: `Promoted ${promoMeta.rank}`,
        monument: promoMeta.monument,
        location: promoMeta.location,
        coords: promoMeta.coords,
        era: promoMeta.era,
        desc: `Elevated from an Olmec colossal head: ${promoMeta.desc}`,
        promoted: true,
      };
    } else {
      piecesBySquare[m.to] = moving;
    }

    // Handle castling rook movement
    if (m.flags.includes('k')) {
      const rank = m.from[1];
      const rook = piecesBySquare[`h${rank}`];
      if (rook) {
        piecesBySquare[`f${rank}`] = rook;
        delete piecesBySquare[`h${rank}`];
      }
    } else if (m.flags.includes('q')) {
      const rank = m.from[1];
      const rook = piecesBySquare[`a${rank}`];
      if (rook) {
        piecesBySquare[`d${rank}`] = rook;
        delete piecesBySquare[`a${rank}`];
      }
    }
  }

  return { piecesBySquare, captured };
}
