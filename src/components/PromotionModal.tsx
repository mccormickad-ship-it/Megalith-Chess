import { PROMOTION_META } from '../shared/roster.ts';
import type { PromotionPiece } from '../shared/types.ts';

interface PromotionModalProps {
  onSelect: (piece: PromotionPiece) => void;
  onCancel: () => void;
}

const CHOICES: Array<{ type: PromotionPiece; label: string }> = [
  { type: 'q', label: 'Queen' },
  { type: 'r', label: 'Rook' },
  { type: 'b', label: 'Bishop' },
  { type: 'n', label: 'Knight' },
];

export function PromotionModal({ onSelect, onCancel }: PromotionModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/65 p-3 sm:p-6"
      onClick={onCancel}
    >
      <div
        className="gallery-surface-solid w-full max-w-sm rounded-2xl p-5 space-y-3 safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2 className="font-display text-lg font-bold text-[#e8c97a]">Promote Pawn</h2>
          <p className="text-xs text-[#c8bfb0] mt-0.5">Choose a monument to ascend to the back rank.</p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {CHOICES.map(({ type, label }) => {
            const meta = PROMOTION_META[type];
            return (
              <button
                key={type}
                type="button"
                onClick={() => onSelect(type)}
                className="min-h-[68px] p-3 rounded-xl bg-[#120d0a] border border-[#c9a24b]/35 hover:border-[#c9a24b] hover:bg-[#c9a24b]/15 text-left transition-colors"
              >
                <div className="text-sm font-semibold text-[#f4efe6]">{label}</div>
                <div className="text-[11px] text-[#b5ab9b] line-clamp-1 mt-0.5">{meta.monument}</div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="w-full min-h-[44px] rounded-xl text-xs font-medium text-[#b5ab9b] hover:text-[#f4efe6] hover:bg-white/5"
        >
          Cancel move
        </button>
      </div>
    </div>
  );
}
