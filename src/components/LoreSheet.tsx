import { X } from 'lucide-react';
import { SIDE_LABEL } from '../shared/roster.ts';
import type { PieceIdentity } from '../shared/types.ts';

interface LoreSheetProps {
  piece: PieceIdentity | null;
  square: string | null;
  onClose: () => void;
}

export function LoreSheet({ piece, square, onClose }: LoreSheetProps) {
  return (
    <div className="fixed inset-x-0 bottom-[76px] sm:bottom-auto sm:top-20 sm:right-4 sm:left-auto z-30 px-3 sm:px-0 pointer-events-none">
      <div className="gallery-surface-solid pointer-events-auto w-full sm:w-80 max-h-[52dvh] sm:max-h-[calc(100dvh-10rem)] overflow-y-auto scroll-thin rounded-2xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] text-[#7ecfd3]">Archaeological Lore</div>
            <h2 className="font-display text-base font-bold text-[#e8c97a] leading-snug mt-0.5">
              {piece ? piece.monument : 'Select a Piece'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lore panel"
            className="min-h-[40px] min-w-[40px] -mr-2 -mt-2 flex items-center justify-center rounded-lg text-[#c8bfb0] hover:text-[#f4efe6] hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!piece ? (
          <div className="space-y-2 text-xs text-[#c8bfb0] leading-relaxed">
            <p>Every carved monument on this board maps to a real Mesoamerican archaeological site.</p>
            <p className="text-[#a89e8e]">
              Bone &amp; Gold: Classic Maya &amp; Gulf Coast
              <br />
              Obsidian &amp; Turquoise: Highland &amp; Valley of Mexico
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="text-xs text-[#c8bfb0] flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{SIDE_LABEL[piece.color]}</span>
              <span aria-hidden="true">·</span>
              <span>{piece.rank}</span>
              {square && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#e8c97a]">{square.toUpperCase()}</span>
                </>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-[#c9a24b]/18 text-xs">
              <div>
                <div className="text-[11px] text-[#9e9485]">Site &amp; Location</div>
                <div className="text-[#f4efe6] font-medium mt-0.5">{piece.location}</div>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                <div>
                  <div className="text-[11px] text-[#9e9485]">Coordinates</div>
                  <div className="font-mono text-[11px] text-[#7ecfd3] tabular-nums mt-0.5">
                    {piece.coords}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#9e9485]">Era</div>
                  <div className="text-[#e8c97a] mt-0.5">{piece.era}</div>
                </div>
              </div>
            </div>

            <p className="text-xs text-[#d6cec0] leading-relaxed">{piece.desc}</p>
          </div>
        )}
      </div>
    </div>
  );
}
