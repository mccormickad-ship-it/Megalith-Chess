import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, Share2, X } from 'lucide-react';
import { SIDE_LABEL } from '../shared/roster.ts';
import type { PieceColor } from '../shared/types.ts';

interface ShareModalProps {
  roomCode: string;
  yourRole: PieceColor | 'spectator';
  opponentJoined: boolean;
  onClose: () => void;
}

export function ShareModal({ roomCode, yourRole, opponentJoined, onClose }: ShareModalProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${roomCode}`
      : '';

  const copyText = async (text: string, which: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    if (which === 'code') {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Mesoamerican 3D Chess',
          text: `Join my chess game. Room code: ${roomCode}`,
          url: inviteUrl,
        });
        return;
      } catch {
        // User cancelled or share failed; fall back to copy
      }
    }
    await copyText(inviteUrl, 'link');
  };

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/65 p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="gallery-surface-solid w-full max-w-sm rounded-2xl p-5 space-y-4 safe-bottom"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#e8c97a]">Invite Opponent</h2>
            <p className="text-xs text-[#c8bfb0] mt-0.5">
              {opponentJoined
                ? 'Both players are seated. Share the link to invite a spectator.'
                : 'Scan with another phone or share the invite link below.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite modal"
            className="min-h-[40px] min-w-[40px] -mr-1 -mt-1 flex items-center justify-center rounded-lg text-[#c8bfb0] hover:text-[#f4efe6] hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scannable QR code */}
        <div className="flex flex-col items-center justify-center py-4 rounded-xl bg-[#f4efe6]">
          <QRCodeSVG value={inviteUrl || roomCode} size={172} bgColor="#f4efe6" fgColor="#16110e" level="M" />
          <span className="mt-2 font-mono text-xs text-[#4b3e34] tabular-nums">
            {yourRole === 'spectator' ? 'Spectating room' : `You play ${SIDE_LABEL[yourRole]}`}
          </span>
        </div>

        {/* Room Code Copy Row */}
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#120d0a] border border-[#c9a24b]/25">
          <div>
            <div className="text-[11px] text-[#9e9485]">Room code</div>
            <div className="font-mono text-xl font-semibold tracking-[0.22em] text-[#f4efe6] tabular-nums">
              {roomCode}
            </div>
          </div>
          <button
            type="button"
            onClick={() => copyText(roomCode, 'code')}
            className="min-h-[42px] px-3 rounded-lg bg-[#c9a24b]/15 border border-[#c9a24b]/40 text-xs font-medium text-[#e8c97a] flex items-center gap-1.5 hover:bg-[#c9a24b]/25 whitespace-nowrap"
          >
            {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedCode ? 'Copied' : 'Copy'}
          </button>
        </div>

        {/* Share / Copy Link Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => copyText(inviteUrl, 'link')}
            className="min-h-[46px] rounded-xl border border-[#2fa3a8]/50 bg-[#2fa3a8]/15 text-[#9ee1e4] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#2fa3a8]/25 whitespace-nowrap"
          >
            {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedLink ? 'Link Copied' : 'Copy Link'}
          </button>
          <button
            type="button"
            onClick={handleNativeShare}
            className="min-h-[46px] rounded-xl bg-[#c9a24b] text-[#16110e] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#d8b461] whitespace-nowrap"
          >
            <Share2 className="w-4 h-4" />
            {canNativeShare ? 'Share Link' : 'Send Invite'}
          </button>
        </div>
      </div>
    </div>
  );
}
