import { X } from 'lucide-react';
import type { MoveRecord, PieceIdentity } from '../shared/types.ts';

interface MovesSheetProps {
  history: MoveRecord[];
  captured: { w: PieceIdentity[]; b: PieceIdentity[] };
  onClose: () => void;
}

const PIECE_SYMBOL: Record<string, string> = {
  p: 'P',
  n: 'N',
  b: 'B',
  r: 'R',
  q: 'Q',
  k: 'K',
};

export function MovesSheet({ history, captured, onClose }: MovesSheetProps) {
  const rows: Array<{ moveNo: number; w?: MoveRecord; b?: MoveRecord }> = [];
  for (let i = 0; i < history.length; i += 2) {
    rows.push({
      moveNo: Math.floor(i / 2) + 1,
      w: history[i],
      b: history[i + 1],
    });
  }

  return (
    <div className="fixed inset-x-0 bottom-[76px] sm:bottom-auto sm:top-20 sm:right-4 sm:left-auto z-30 px-3 sm:px-0 pointer-events-none">
      <div className="gallery-surface-solid pointer-events-auto w-full sm:w-80 max-h-[52dvh] sm:max-h-[calc(100dvh-10rem)] flex flex-col rounded-2xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 className="font-display text-base font-bold text-[#e8c97a]">Moves &amp; Captures</h2>
            <p className="text-[11px] text-[#a89e8e] mt-0.5 tabular-nums">
              {history.length} {history.length === 1 ? 'ply' : 'plies'} played
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close moves panel"
            className="min-h-[40px] min-w-[40px] -mr-2 -mt-2 flex items-center justify-center rounded-lg text-[#c8bfb0] hover:text-[#f4efe6] hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Captured summary */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#c9a24b]/18 text-xs shrink-0">
          <div>
            <div className="text-[11px] text-[#9e9485]">Bone lost ({captured.w.length})</div>
            <div className="font-mono text-[#e8e0d0] mt-0.5 min-h-[18px] tracking-wide">
              {captured.w.length === 0 ? '—' : captured.w.map((p) => PIECE_SYMBOL[p.type]).join(' ')}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#9e9485]">Obsidian lost ({captured.b.length})</div>
            <div className="font-mono text-[#7ecfd3] mt-0.5 min-h-[18px] tracking-wide">
              {captured.b.length === 0 ? '—' : captured.b.map((p) => PIECE_SYMBOL[p.type]).join(' ')}
            </div>
          </div>
        </div>

        {/* Move list */}
        <div className="overflow-y-auto scroll-thin flex-1 pt-2 border-t border-[#c9a24b]/18">
          {rows.length === 0 ? (
            <p className="text-xs text-[#9e9485] py-4 text-center">No moves played yet.</p>
          ) : (
            <table className="w-full text-xs font-mono tabular-nums">
              <thead>
                <tr className="text-left text-[11px] text-[#9e9485]">
                  <th className="pb-1.5 font-normal w-10">#</th>
                  <th className="pb-1.5 font-normal">Bone</th>
                  <th className="pb-1.5 font-normal">Obsidian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#c9a24b]/10">
                {rows.map((r) => (
                  <tr key={r.moveNo}>
                    <td className="py-1.5 text-[#9e9485]">{r.moveNo}.</td>
                    <td className="py-1.5 text-[#f4efe6]">{r.w?.san || ''}</td>
                    <td className="py-1.5 text-[#9ee1e4]">{r.b?.san || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
