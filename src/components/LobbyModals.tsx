import { useEffect, useState } from 'react';
import { Check, Copy, RefreshCw, Users, X } from 'lucide-react';
import { CHARACTERS, CHARACTER_BY_ID } from '../../shared/characters';
import type { RoomPublicState } from '../../shared/types';
import { createPrivateRoom, fetchRooms, type PublicRoomSummary } from '../services/wsClient';
import { CircleEmblem } from './CircleEmblem';

export function CharacterAvatar({
  characterId,
  size = 'md',
}: {
  characterId: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const c = CHARACTER_BY_ID[characterId] ?? CHARACTERS[0];
  const dim = size === 'sm' ? 'w-8 h-8 text-xs' : size === 'lg' ? 'w-14 h-14 text-lg' : 'w-10 h-10 text-sm';
  const initials = c.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2);
  return (
    <div
      className={`${dim} rounded-full flex items-center justify-center font-display font-semibold shrink-0 border`}
      style={{
        backgroundColor: c.appearance.suitColor,
        borderColor: c.appearance.accentColor,
        color: '#f5efe2',
      }}
    >
      {initials}
    </div>
  );
}

export function PlayRoomModal({
  initialCode,
  onClose,
  onJoin,
  onExploreSolo,
}: {
  initialCode?: string;
  onClose: () => void;
  onJoin: (roomCode: string, playerName: string, characterId: string) => void;
  onExploreSolo: (playerName: string, characterId: string) => void;
}) {
  const [name, setName] = useState('Guest ' + Math.floor(10 + Math.random() * 89));
  const [charId, setCharId] = useState(CHARACTERS[0].id);
  const [roomCode, setRoomCode] = useState(initialCode ?? '');
  const [roomTitle, setRoomTitle] = useState('Blackwood Gathering');
  const [rooms, setRooms] = useState<PublicRoomSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const refresh = async () => {
    setLoading(true);
    try {
      const list = await fetchRooms();
      setRooms(list);
    } catch {
      // ignore offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const handleCreate = async () => {
    if (!name.trim()) {
      setErr('Enter your display name.');
      return;
    }
    setErr('');
    try {
      const created = await createPrivateRoom(roomTitle.trim() || 'Blackwood Gathering');
      onJoin(created.code, name.trim(), charId);
    } catch {
      setErr('Could not create room. Please retry.');
    }
  };

  const handleJoin = () => {
    if (!name.trim()) {
      setErr('Enter your display name.');
      return;
    }
    const clean = roomCode.trim().toUpperCase();
    if (!clean) {
      setErr('Enter a 6-character room code.');
      return;
    }
    setErr('');
    onJoin(clean, name.trim(), charId);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-2xl bg-[#121318] border border-[#c9a255]/40 rounded-lg shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#c9a255]/20">
          <div>
            <h2 className="font-display text-2xl tracking-wide text-[#f3efe6]">Enter Blackwood Manor</h2>
            <p className="text-xs text-[#a6a29a] mt-0.5">
              Walk the Solo Mansion Tour immediately or host a 100% real-player online match (zero NPCs).
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-[#a6a29a] hover:text-[#f3efe6]" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#c8c4bc] mb-1.5">Your Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={24}
                className="w-full bg-[#191a21] border border-white/15 rounded px-3 py-2 text-sm text-[#f3efe6] focus:outline-none focus:border-[#c9a255]"
                placeholder="Enter name"
              />
            </div>
            <div>
              <label className="block text-xs text-[#c8c4bc] mb-1.5">Guest Persona</label>
              <select
                value={charId}
                onChange={(e) => setCharId(e.target.value)}
                className="w-full bg-[#191a21] border border-white/15 rounded px-3 py-2 text-sm text-[#f3efe6] focus:outline-none focus:border-[#c9a255]"
              >
                {CHARACTERS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {err && <p className="text-sm text-[#d96c7e]">{err}</p>}

          <div className="bg-[#1b1914] border border-[#c9a255]/50 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base text-[#e0be76]">Solo Mansion Tour (Zero NPCs)</h3>
              <p className="text-xs text-[#bfb9ae] mt-0.5">
                Tour all 12 wings, test A1 weapons on live range targets, and execute multi-step Mafia contracts.
              </p>
            </div>
            <button
              onClick={() => onExploreSolo(name.trim() || 'Guest', charId)}
              className="px-5 py-2.5 bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] font-semibold text-sm rounded transition-colors whitespace-nowrap"
            >
              Start Solo Tour
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-[#17181f] border border-white/10 rounded p-4 space-y-3">
              <div className="text-sm font-medium text-[#e0be76]">Host Private Room</div>
              <input
                value={roomTitle}
                onChange={(e) => setRoomTitle(e.target.value)}
                maxLength={36}
                placeholder="Gathering Name"
                className="w-full bg-[#111217] border border-white/15 rounded px-3 py-2 text-sm text-[#f3efe6] focus:outline-none focus:border-[#c9a255]"
              />
              <button
                onClick={handleCreate}
                className="w-full py-2.5 border border-[#c9a255]/70 text-[#e0be76] hover:bg-[#c9a255]/15 font-semibold text-sm rounded transition-colors"
              >
                Create & Enter Room
              </button>
            </div>

            <div className="bg-[#17181f] border border-white/10 rounded p-4 space-y-3">
              <div className="text-sm font-medium text-[#e0be76]">Join by Room Code</div>
              <input
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                maxLength={8}
                placeholder="e.g. A7K9P2"
                className="w-full bg-[#111217] border border-white/15 rounded px-3 py-2 text-sm font-mono tracking-widest uppercase text-[#f3efe6] focus:outline-none focus:border-[#c9a255]"
              />
              <button
                onClick={handleJoin}
                className="w-full py-2.5 border border-[#c9a255]/70 text-[#e0be76] hover:bg-[#c9a255]/15 font-semibold text-sm rounded transition-colors"
              >
                Join Room
              </button>
            </div>
          </div>

          {rooms.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#a6a29a]">
                <span>Open Gatherings</span>
                <button
                  onClick={() => void refresh()}
                  className="flex items-center gap-1 hover:text-[#e0be76]"
                >
                  <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> Refresh
                </button>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {rooms.map((r) => (
                  <div
                    key={r.code}
                    className="flex items-center justify-between bg-[#17181f] border border-white/10 rounded px-3 py-2 text-sm"
                  >
                    <div>
                      <span className="text-[#f3efe6] font-medium">{r.name}</span>
                      <span className="ml-2 font-mono text-xs text-[#c9a255]">{r.code}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-[#a6a29a] flex items-center gap-1 tabular-nums">
                        <Users size={12} /> {r.playerCount}/{r.maxPlayers}
                      </span>
                      {r.phase === 'lobby' && (
                        <button
                          onClick={() => {
                            if (!name.trim()) {
                              setErr('Enter your display name first.');
                              return;
                            }
                            onJoin(r.code, name.trim(), charId);
                          }}
                          className="text-xs text-[#e0be76] hover:underline whitespace-nowrap"
                        >
                          Join
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function LobbyScreen({
  room,
  selfId,
  onSelectCharacter,
  onToggleReady,
  onStartMatch,
  onLeave,
  errorText,
}: {
  room: RoomPublicState;
  selfId: string;
  onSelectCharacter: (charId: string) => void;
  onToggleReady: (ready: boolean) => void;
  onStartMatch: () => void;
  onLeave: () => void;
  errorText: string;
}) {
  const [copied, setCopied] = useState(false);
  const selfPlayer = room.players.find((p) => p.id === selfId);
  const isHost = room.hostId === selfId;
  const readyCount = room.players.filter((p) => p.ready || p.isHost).length;
  const canStart = isHost && room.players.length >= 1 && readyCount === room.players.length;

  const copyInvite = () => {
    const url = `${window.location.origin}/?room=${room.code}`;
    void navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0c0c0f]/94 p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-[#13141a] border border-[#c9a255]/35 rounded-lg p-6 shadow-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#c9a255]/20 pb-4">
          <div className="flex items-center gap-4">
            <CircleEmblem size={44} />
            <div>
              <h2 className="font-display text-2xl text-[#f3efe6]">{room.name}</h2>
              <div className="flex flex-wrap items-center gap-3 text-xs text-[#a6a29a] mt-0.5">
                <span>
                  Room Code: <strong className="font-mono text-[#e0be76] tracking-wider">{room.code}</strong>
                </span>
                <button
                  onClick={copyInvite}
                  className="inline-flex items-center gap-1 text-[#c9a255] hover:underline"
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied Invite' : 'Copy Invite Link'}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-[#bfb9ae] tabular-nums">
              {room.players.length} / {room.requiredPlayers} Guests
            </span>
            <button
              onClick={onLeave}
              className="px-4 py-2 text-xs border border-white/20 text-[#c8c4bc] hover:text-[#f3efe6] rounded"
            >
              Leave Room
            </button>
          </div>
        </div>

        {errorText && (
          <div className="bg-[#3a161d] border border-[#a8394c] text-[#f3efe6] text-xs px-4 py-2.5 rounded">
            {errorText}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-2.5">
            <h3 className="font-display text-sm tracking-wider text-[#e0be76] uppercase">Arrived Guests</h3>
            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between px-3 py-2.5 rounded border ${
                    p.id === selfId ? 'bg-[#1f1c16] border-[#c9a255]/55' : 'bg-[#181920] border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CharacterAvatar characterId={p.characterId} size="sm" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#f3efe6] truncate">
                        {p.name}
                        {p.id === selfId ? ' (You)' : ''}
                      </div>
                      <div className="text-xs text-[#a6a29a] truncate">
                        {CHARACTER_BY_ID[p.characterId]?.name ?? 'Guest'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium whitespace-nowrap ${
                      p.isHost ? 'text-[#e0be76]' : p.ready ? 'text-[#55b593]' : 'text-[#8f8b83]'
                    }`}
                  >
                    {p.isHost ? 'Host' : p.ready ? 'Ready' : 'Waiting'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2 space-y-2.5">
            <h3 className="font-display text-sm tracking-wider text-[#e0be76] uppercase">Select Guest Persona</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[360px] overflow-y-auto pr-1">
              {CHARACTERS.map((c) => {
                const takenBy = room.players.find((p) => p.characterId === c.id);
                const selected = selfPlayer?.characterId === c.id;
                const locked = Boolean(takenBy && takenBy.id !== selfId);
                return (
                  <button
                    key={c.id}
                    disabled={locked}
                    onClick={() => onSelectCharacter(c.id)}
                    className={`text-left p-3 rounded border transition-colors flex items-start gap-3 ${
                      selected
                        ? 'bg-[#221e16] border-[#e0be76]'
                        : locked
                          ? 'bg-[#14151a] border-white/5 opacity-50 cursor-not-allowed'
                          : 'bg-[#181920] border-white/10 hover:border-[#c9a255]/50'
                    }`}
                  >
                    <CharacterAvatar characterId={c.id} size="md" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#f3efe6] truncate">{c.name}</div>
                      <div className="text-xs text-[#c9a255] truncate">{c.title}</div>
                      <div className="text-xs text-[#9c978d] mt-1 line-clamp-2">{c.personality}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#c9a255]/20 pt-4">
          <p className="text-xs text-[#a6a29a]">
            {room.players.length < room.requiredPlayers
              ? `100% Real-Player Multiplayer (No NPCs). Share your room code or begin with ${room.players.length} real player${room.players.length === 1 ? '' : 's'}.`
              : 'All 10 seats occupied by real players. Secret loyalties are assigned when the host begins.'}
          </p>
          <div className="flex items-center gap-3">
            {!isHost && selfPlayer && (
              <button
                onClick={() => onToggleReady(!selfPlayer.ready)}
                className={`px-6 py-2.5 text-sm font-semibold rounded transition-colors ${
                  selfPlayer.ready
                    ? 'bg-[#2e7d63] text-[#f3efe6]'
                    : 'border border-[#c9a255] text-[#e0be76] hover:bg-[#c9a255]/15'
                }`}
              >
                {selfPlayer.ready ? 'Ready' : 'Mark Ready'}
              </button>
            )}
            {isHost && (
              <button
                onClick={onStartMatch}
                disabled={!canStart}
                className={`px-7 py-2.5 text-sm font-semibold rounded transition-colors ${
                  canStart
                    ? 'bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f]'
                    : 'bg-[#2b2c34] text-[#7c7974] cursor-not-allowed'
                }`}
              >
                Begin Gathering ({readyCount}/{room.players.length})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HowToPlayModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-2xl bg-[#121318] border border-[#c9a255]/35 rounded-lg p-6 max-h-[88vh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between border-b border-[#c9a255]/20 pb-3">
          <h2 className="font-display text-2xl text-[#f3efe6]">Rules of Blackwood Manor</h2>
          <button onClick={onClose} className="p-2 text-[#a6a29a] hover:text-[#f3efe6]" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4 text-sm text-[#d4cfc4] leading-relaxed">
          <div>
            <h3 className="font-display text-base text-[#e0be76] mb-1">01. Enclosed Estate & Zero NPCs</h3>
            <p>
              All 12 wings, the glass-roofed Winter Conservatory, and the Restricted Basement Vault are sealed inside
              Blackwood Manor. Online rooms contain 100% real players with zero NPCs, and Solo Tour provides an
              unpopulated estate tour with live shooting range targets and multi-stage Mafia contracts.
            </p>
          </div>
          <div>
            <h3 className="font-display text-base text-[#e0be76] mb-1">02. Factions, Secrecy & Mafia Contracts</h3>
            <ul className="space-y-1 list-disc pl-5 text-[#bfb9ae]">
              <li>
                <strong className="text-[#f3efe6]">The Circle:</strong> Rival factions are completely hidden. Execute
                multi-step Syndicate contracts and eliminate infiltrators via Council votes or combat.
              </li>
              <li>
                <strong className="text-[#f3efe6]">The Resistance:</strong> Full intelligence dossier — Resistance
                operatives know every guest&apos;s secret identity at match start, sabotage Circle ops, and recruit
                Independents.
              </li>
              <li>
                <strong className="text-[#f3efe6]">Independents:</strong> Identity stays hidden. Complete high-risk
                freelance Mafia contracts, broker secret deals, or survive unaligned.
              </li>
            </ul>
          </div>
          <div>
            <h3 className="font-display text-base text-[#e0be76] mb-1">03. GTA Third-Person & A1 Weapon Controls</h3>
            <p>
              <span className="font-mono text-[#e0be76]">WASD</span> Move ·{' '}
              <span className="font-mono text-[#e0be76]">Shift</span> Sprint ·{' '}
              <span className="font-mono text-[#e0be76]">Ctrl / V</span> Crouch ·{' '}
              <span className="font-mono text-[#e0be76]">Space</span> Dodge ·{' '}
              <span className="font-mono text-[#e0be76]">Right-Click / F</span> Over-the-Shoulder ADS ·{' '}
              <span className="font-mono text-[#e0be76]">Left-Click / G</span> Fire / Melee ·{' '}
              <span className="font-mono text-[#e0be76]">1–4</span> Weapons ·{' '}
              <span className="font-mono text-[#e0be76]">R</span> Reload ·{' '}
              <span className="font-mono text-[#e0be76]">Hold E</span> Lockpick / Hack / Interact.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CharacterDossierModal({ onClose }: { onClose: () => void }) {
  const [selected, setSelected] = useState(CHARACTERS[0]);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-4xl bg-[#121318] border border-[#c9a255]/35 rounded-lg p-6 max-h-[88vh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between border-b border-[#c9a255]/20 pb-3">
          <div>
            <h2 className="font-display text-2xl text-[#f3efe6]">Guest Dossiers</h2>
            <p className="text-xs text-[#a6a29a]">
              Public biographies only · Actual match loyalties are randomized secretly each gathering.
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-[#a6a29a] hover:text-[#f3efe6]" aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-1.5 max-h-[55vh] overflow-y-auto pr-1">
            {CHARACTERS.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelected(c)}
                className={`w-full text-left flex items-center gap-3 p-2.5 rounded border transition-colors ${
                  selected.id === c.id
                    ? 'bg-[#1c1a15] border-[#c9a255]/70 text-[#f3efe6]'
                    : 'bg-[#16171d] border-transparent hover:border-white/15 text-[#c8c4bc]'
                }`}
              >
                <CharacterAvatar characterId={c.id} size="sm" />
                <div className="min-w-0">
                  <div className="text-sm font-medium truncate">{c.name}</div>
                  <div className="text-xs text-[#a6a29a] truncate">{c.title}</div>
                </div>
              </button>
            ))}
          </div>

          <div className="md:col-span-2 bg-[#16171d] border border-white/10 rounded-lg p-6 space-y-4">
            <div className="flex items-center gap-4">
              <CharacterAvatar characterId={selected.id} size="lg" />
              <div>
                <h3 className="font-display text-2xl text-[#e0be76]">{selected.name}</h3>
                <p className="text-sm text-[#a6a29a]">{selected.title}</p>
              </div>
            </div>
            <div className="space-y-3 text-sm text-[#d4cfc4] leading-relaxed">
              <div>
                <span className="text-xs text-[#a6a29a] block mb-0.5">Background</span>
                <p>{selected.backstory}</p>
              </div>
              <div>
                <span className="text-xs text-[#a6a29a] block mb-0.5">Appearance</span>
                <p>{selected.appearanceSummary}</p>
              </div>
              <div>
                <span className="text-xs text-[#a6a29a] block mb-0.5">Demeanor</span>
                <p>
                  {selected.personality} {selected.behavior}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  muted,
  masterVol,
  musicVol,
  sfxVol,
  sensitivity,
  subtitles,
  onChange,
  onClose,
}: {
  muted: boolean;
  masterVol: number;
  musicVol: number;
  sfxVol: number;
  sensitivity: number;
  subtitles: boolean;
  onChange: (
    patch: Partial<{
      muted: boolean;
      masterVol: number;
      musicVol: number;
      sfxVol: number;
      sensitivity: number;
      subtitles: boolean;
    }>
  ) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-md bg-[#121318] border border-[#c9a255]/35 rounded-lg p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-[#c9a255]/20 pb-3">
          <h2 className="font-display text-xl text-[#f3efe6]">Settings</h2>
          <button onClick={onClose} className="p-1.5 text-[#a6a29a] hover:text-[#f3efe6]" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 text-sm">
          <label className="flex items-center justify-between">
            <span>Mute All Audio</span>
            <input
              type="checkbox"
              checked={muted}
              onChange={(e) => onChange({ muted: e.target.checked })}
              className="accent-[#c9a255] w-4 h-4"
            />
          </label>
          <label className="block">
            <div className="flex justify-between mb-1">
              <span>Master Volume</span>
              <span className="tabular-nums text-[#c9a255]">{Math.round(masterVol * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={masterVol}
              onChange={(e) => onChange({ masterVol: Number(e.target.value) })}
              className="w-full accent-[#c9a255]"
            />
          </label>
          <label className="block">
            <div className="flex justify-between mb-1">
              <span>Music & Ambience</span>
              <span className="tabular-nums text-[#c9a255]">{Math.round(musicVol * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={musicVol}
              onChange={(e) => onChange({ musicVol: Number(e.target.value) })}
              className="w-full accent-[#c9a255]"
            />
          </label>
          <label className="block">
            <div className="flex justify-between mb-1">
              <span>Sound Effects</span>
              <span className="tabular-nums text-[#c9a255]">{Math.round(sfxVol * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={sfxVol}
              onChange={(e) => onChange({ sfxVol: Number(e.target.value) })}
              className="w-full accent-[#c9a255]"
            />
          </label>
          <label className="block">
            <div className="flex justify-between mb-1">
              <span>Camera Sensitivity</span>
              <span className="tabular-nums text-[#c9a255]">{sensitivity.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.0}
              step={0.1}
              value={sensitivity}
              onChange={(e) => onChange({ sensitivity: Number(e.target.value) })}
              className="w-full accent-[#c9a255]"
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Cinematic Subtitles</span>
            <input
              type="checkbox"
              checked={subtitles}
              onChange={(e) => onChange({ subtitles: e.target.checked })}
              className="accent-[#c9a255] w-4 h-4"
            />
          </label>
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] font-semibold text-sm rounded"
        >
          Done
        </button>
      </div>
    </div>
  );
}
