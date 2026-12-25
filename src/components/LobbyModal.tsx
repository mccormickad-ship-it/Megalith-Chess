import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowRight, Check, Copy, Download, Plus, QrCode, Smartphone, Users, X } from 'lucide-react';
import type { ColorPreference } from '../shared/types.ts';

interface LobbyModalProps {
  initialJoinCode: string;
  defaultName: string;
  connecting: boolean;
  error: string | null;
  onCreateOnline: (name: string, colorPreference: ColorPreference) => void;
  onJoinOnline: (roomCode: string, name: string) => void;
  onStartLocal: () => void;
  onClearError: () => void;
}

export function LobbyModal({
  initialJoinCode,
  defaultName,
  connecting,
  error,
  onCreateOnline,
  onJoinOnline,
  onStartLocal,
  onClearError,
}: LobbyModalProps) {
  const [tab, setTab] = useState<'create' | 'join'>(initialJoinCode ? 'join' : 'create');
  const [name, setName] = useState(defaultName);
  const [colorPref, setColorPref] = useState<ColorPreference>('w');
  const [roomCode, setRoomCode] = useState(initialJoinCode);
  const [showAppQr, setShowAppQr] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const appUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = appUrl;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onClearError();
    if (tab === 'create') {
      onCreateOnline(name.trim(), colorPref);
    } else {
      onJoinOnline(roomCode.trim().toUpperCase(), name.trim());
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-3 sm:p-6 pointer-events-none">
      <div className="gallery-surface-solid pointer-events-auto w-full max-w-md rounded-2xl p-5 sm:p-6 safe-bottom">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-wide text-[#e8c97a]">
              Mesoamerican Chess
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#c8bfb0]">
              {showAppQr
                ? 'Scan with your phone camera to open this app.'
                : 'Play phone to phone in real time or pass one device around the table.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAppQr((v) => !v)}
            aria-label={showAppQr ? 'Close QR code' : 'Open QR code for this app'}
            className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
              showAppQr
                ? 'bg-[#c9a24b]/20 border-[#c9a24b] text-[#f4efe6]'
                : 'bg-[#120d0a] border-[#c9a24b]/30 text-[#e8c97a] hover:border-[#c9a24b]'
            }`}
          >
            {showAppQr ? <X className="w-5 h-5" /> : <QrCode className="w-5 h-5" />}
          </button>
        </div>

        {showAppQr ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center justify-center py-5 rounded-xl bg-[#f4efe6]">
              <QRCodeSVG value={appUrl || 'https://example.com'} size={200} bgColor="#f4efe6" fgColor="#16110e" level="M" />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="flex-1 min-h-[46px] rounded-xl bg-[#c9a24b] text-[#16110e] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#d8b461] transition-colors"
              >
                {copiedUrl ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedUrl ? 'Link Copied' : 'Copy Link'}
              </button>
              <button
                type="button"
                onClick={() => setShowAppQr(false)}
                className="min-h-[46px] px-4 rounded-xl border border-[#c9a24b]/30 text-xs sm:text-sm font-medium text-[#d8cfc0] hover:bg-white/5 transition-colors"
              >
                Back
              </button>
            </div>
          </div>
        ) : (
        <>

        {/* Mode Segmented Control */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#120d0a] border border-[#c9a24b]/20 mb-4">
          <button
            type="button"
            onClick={() => {
              setTab('create');
              onClearError();
            }}
            className={`min-h-[44px] rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
              tab === 'create'
                ? 'bg-[#c9a24b]/22 text-[#f4efe6] border border-[#c9a24b]/55'
                : 'text-[#b5ab9b] hover:text-[#f4efe6] border border-transparent'
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            New Game
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('join');
              onClearError();
            }}
            className={`min-h-[44px] rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 whitespace-nowrap ${
              tab === 'join'
                ? 'bg-[#2fa3a8]/25 text-[#f4efe6] border border-[#2fa3a8]/60'
                : 'text-[#b5ab9b] hover:text-[#f4efe6] border border-transparent'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            Join Code
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="player-name" className="block text-xs font-medium text-[#c8bfb0] mb-1.5">
              Your name
            </label>
            <input
              id="player-name"
              type="text"
              maxLength={20}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Alex"
              autoComplete="nickname"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#120d0a] border border-[#c9a24b]/25 text-sm text-[#f4efe6] placeholder:text-[#7c7264] focus:outline-none focus:border-[#c9a24b]"
            />
          </div>

          {tab === 'create' ? (
            <div>
              <span className="block text-xs font-medium text-[#c8bfb0] mb-1.5">Choose side</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'w', label: 'Bone', swatch: '#e8e0d0' },
                    { id: 'b', label: 'Obsidian', swatch: '#2fa3a8' },
                    { id: 'random', label: 'Random', swatch: '#c9a24b' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setColorPref(opt.id)}
                    className={`min-h-[44px] px-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors whitespace-nowrap ${
                      colorPref === opt.id
                        ? 'bg-[#c9a24b]/20 border-[#c9a24b] text-[#f4efe6]'
                        : 'bg-[#120d0a] border-[#c9a24b]/20 text-[#b5ab9b] hover:border-[#c9a24b]/50'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: opt.swatch }}
                    />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <label htmlFor="room-code" className="block text-xs font-medium text-[#c8bfb0] mb-1.5">
                4-character room code
              </label>
              <input
                id="room-code"
                type="text"
                maxLength={4}
                value={roomCode}
                onChange={(e) => {
                  const cleaned = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
                  setRoomCode(cleaned);
                  if (error) onClearError();
                }}
                placeholder="K9T4"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                className="w-full min-h-[50px] px-4 rounded-xl bg-[#120d0a] border border-[#2fa3a8]/40 font-mono text-lg tracking-[0.28em] text-center uppercase text-[#f4efe6] placeholder:text-[#635b50] focus:outline-none focus:border-[#2fa3a8]"
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs text-[#f08b7d] bg-[#4a1c17]/60 border border-[#e05a47]/40 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={connecting || (tab === 'join' && roomCode.trim().length !== 4)}
            className="w-full min-h-[48px] rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors bg-[#c9a24b] text-[#16110e] hover:bg-[#d8b461] disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {connecting ? 'Connecting...' : tab === 'create' ? 'Create Room & Invite' : 'Join Match'}
            {!connecting && <ArrowRight className="w-4 h-4 shrink-0" />}
          </button>
        </form>

        <div className="mt-4 pt-3.5 border-t border-[#c9a24b]/18 space-y-2">
          <button
            type="button"
            onClick={onStartLocal}
            className="w-full min-h-[44px] rounded-xl border border-[#c9a24b]/25 bg-transparent hover:bg-[#c9a24b]/12 text-xs sm:text-sm font-medium text-[#d8cfc0] flex items-center justify-center gap-2 transition-colors"
          >
            <Smartphone className="w-4 h-4 shrink-0 text-[#c9a24b]" />
            Play on this device (Pass &amp; Play)
          </button>
          <a
            href="/mesoamerican-3d-chess.html"
            download="index.html"
            className="w-full min-h-[40px] rounded-xl text-xs text-[#a89e8e] hover:text-[#e8c97a] flex items-center justify-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Download single-file HTML for GitHub Pages
          </a>
        </div>
        </>
        )}
      </div>
    </div>
  );
}
