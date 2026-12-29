import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type {
  MatchResult,
  MeetingState,
  PrivateKnowledgeState,
  PublicPlayerState,
  RecruitmentOffer,
  RoomPublicState,
} from '../../shared/types';
import { CircleEmblem } from './CircleEmblem';
import { CharacterAvatar } from './LobbyModals';

export function RoleRevealOverlay({
  privateState,
  players,
  onContinue,
}: {
  privateState: PrivateKnowledgeState;
  players: PublicPlayerState[];
  onContinue: () => void;
}) {
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? 'Guest';
  const config =
    privateState.faction === 'circle'
      ? {
          title: 'THE CIRCLE',
          accent: '#c9a255',
          quote: 'Your responsibility is to protect the organisation.',
          brief:
            'Your rivals are hidden. Complete your multi-step Syndicate contracts across the estate, watch player behavior, and remove Resistance operatives through Council votes or combat.',
        }
      : privateState.faction === 'resistance'
        ? {
            title: 'THE RESISTANCE',
            accent: '#a8394c',
            quote: 'The organisation must fall.',
            brief:
              'Your intelligence dossier identifies every guest in Blackwood Manor. Coordinate secretly with your partner, recruit Independents, sabotage Circle systems, and trigger the final exposure.',
          }
        : {
            title: 'INDEPENDENT',
            accent: '#2e7d63',
            quote: 'Your loyalty belongs to nobody.',
            brief:
              'Your identity is hidden from The Circle. Complete high-stakes freelance Mafia contracts across the estate, broker secret deals, or survive unaligned to win individually.',
          };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
      <div
        className="w-full max-w-lg bg-[#121318] rounded-lg p-8 text-center space-y-5 shadow-2xl"
        style={{ border: `1px solid ${config.accent}` }}
      >
        <div className="flex justify-center">
          <CircleEmblem size={64} />
        </div>
        <div className="space-y-1">
          <p className="text-xs tracking-[0.25em] text-[#a6a29a]">YOUR SECRET IDENTITY</p>
          <h2 className="font-display text-4xl tracking-wider" style={{ color: config.accent }}>
            {config.title}
          </h2>
        </div>
        <p className="font-display text-base italic text-[#f3efe6]">“{config.quote}”</p>
        <p className="text-sm text-[#bfb9ae] leading-relaxed">{config.brief}</p>

        {privateState.knownPlayers.length > 0 && (
          <div className="bg-[#181920] border border-white/10 rounded p-4 text-left space-y-2 max-h-44 overflow-y-auto">
            <p className="text-xs text-[#e0be76] tracking-wide uppercase">
              {privateState.faction === 'resistance'
                ? 'Resistance Intelligence Dossier · All Identities Known'
                : 'Authorized Intelligence'}
            </p>
            {privateState.knownPlayers.map((k) => (
              <div key={k.playerId} className="flex items-center justify-between text-sm">
                <span className="text-[#f3efe6]">{nameOf(k.playerId)}</span>
                <span
                  className={
                    k.faction === 'resistance'
                      ? 'text-[#d96c7e]'
                      : k.faction === 'independent'
                        ? 'text-[#55b593]'
                        : 'text-[#c9a255]'
                  }
                >
                  {k.faction === 'resistance'
                    ? 'Resistance Operative'
                    : k.faction === 'independent'
                      ? 'Independent'
                      : 'The Circle'}
                </span>
              </div>
            ))}
          </div>
        )}

        <button
          onClick={onContinue}
          className="px-8 py-3 bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] font-semibold text-sm rounded transition-colors"
        >
          Enter the Mansion
        </button>
      </div>
    </div>
  );
}

export function RecruitmentModal({
  offer,
  onRespond,
}: {
  offer: RecruitmentOffer;
  onRespond: (offerId: string, accept: boolean) => void;
}) {
  const [confirming, setConfirming] = useState<'accept' | 'refuse' | null>(null);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4">
      <div className="w-full max-w-md bg-[#13141a] border border-[#a8394c]/70 rounded-lg p-6 space-y-4 shadow-2xl">
        <div className="space-y-1">
          <p className="text-xs tracking-widest text-[#d96c7e]">PRIVATE RECRUITMENT INVITATION</p>
          <h3 className="font-display text-2xl text-[#f3efe6]">An Offer from {offer.fromPlayerName}</h3>
        </div>
        <p className="text-sm text-[#d4cfc4] bg-[#1b1c24] border border-white/10 rounded p-3 italic">
          “{offer.message}”
        </p>
        <p className="text-xs text-[#a6a29a] leading-relaxed">
          Accepting moves you secretly into <strong className="text-[#f3efe6]">The Resistance</strong> — granting
          access to their private channel and missions. Refusing keeps you Independent, though refusal carries
          strategic risk.
        </p>

        {confirming ? (
          <div className="space-y-3 pt-2 border-t border-white/10">
            <p className="text-sm text-[#e0be76]">
              Confirm: {confirming === 'accept' ? 'Join The Resistance permanently?' : 'Decline and remain Independent?'}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => onRespond(offer.id, confirming === 'accept')}
                className="flex-1 py-2.5 bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] font-semibold text-sm rounded"
              >
                Confirm
              </button>
              <button
                onClick={() => setConfirming(null)}
                className="flex-1 py-2.5 border border-white/20 text-[#c8c4bc] text-sm rounded"
              >
                Back
              </button>
            </div>
          </div>
        ) : (
          <div className="flex gap-3 pt-2">
            <button
              onClick={() => setConfirming('accept')}
              className="flex-1 py-2.5 bg-[#7c2635] hover:bg-[#a8394c] text-[#f3efe6] font-semibold text-sm rounded transition-colors"
            >
              Accept Offer
            </button>
            <button
              onClick={() => setConfirming('refuse')}
              className="flex-1 py-2.5 border border-white/25 hover:border-[#c9a255] text-[#f3efe6] text-sm rounded transition-colors"
            >
              Refuse
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function CaptureModal({
  room,
  privateState,
  selfId,
  onCaptiveChoice,
  onCircleVote,
}: {
  room: RoomPublicState;
  privateState: PrivateKnowledgeState;
  selfId: string;
  onCaptiveChoice: (eventId: string, choice: 'loyal' | 'defect') => void;
  onCircleVote: (eventId: string, decision: 'accept' | 'conditional' | 'reject') => void;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const cap = room.activeCapture;
  if (!cap) return null;
  const remaining = Math.max(0, Math.ceil((cap.expiresAt - now) / 1000));

  if (privateState.capturePrompt) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4">
        <div className="w-full max-w-lg bg-[#13141a] border border-[#a8394c] rounded-lg p-7 space-y-5 shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="text-xs tracking-widest text-[#d96c7e] flex items-center gap-1.5">
              <ShieldAlert size={14} /> YOU HAVE BEEN DETAINED BY THE CIRCLE
            </span>
            <span className="font-mono text-sm text-[#e0be76] tabular-nums">{remaining}s</span>
          </div>
          <h2 className="font-display text-2xl text-[#f3efe6]">Loyalty or Betrayal</h2>
          <p className="text-sm text-[#c8c4bc] leading-relaxed">
            Your Resistance affiliation has been uncovered. Choose whether to stay loyal to your partner or offer a
            private defection deal to The Circle.
          </p>
          <div className="grid grid-cols-1 gap-3">
            <button
              onClick={() => onCaptiveChoice(cap.id, 'loyal')}
              className="text-left p-4 bg-[#191a22] border border-[#a8394c]/50 hover:border-[#a8394c] rounded transition-colors"
            >
              <div className="font-display text-base text-[#f3efe6]">Remain Loyal to the Resistance</div>
              <p className="text-xs text-[#a6a29a] mt-1">
                Refuse to betray your partner. You will likely face removal from the estate.
              </p>
            </button>
            <button
              onClick={() => onCaptiveChoice(cap.id, 'defect')}
              className="text-left p-4 bg-[#191a22] border border-[#c9a255]/50 hover:border-[#c9a255] rounded transition-colors"
            >
              <div className="font-display text-base text-[#e0be76]">Offer to Defect to The Circle</div>
              <p className="text-xs text-[#a6a29a] mt-1">
                Privately reveal your Resistance partner to authorized Circle members. Defection does not guarantee
                safety.
              </p>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (privateState.circleCaptureDecision) {
    const dec = privateState.circleCaptureDecision;
    const myVote = dec.votes[selfId];
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
        <div className="w-full max-w-lg bg-[#13141a] border border-[#c9a255] rounded-lg p-7 space-y-5 shadow-2xl">
          <div>
            <p className="text-xs tracking-widest text-[#e0be76]">AUTHORIZED CIRCLE INQUIRY</p>
            <h2 className="font-display text-2xl text-[#f3efe6] mt-1">Fate of {dec.capturedPlayerName}</h2>
          </div>
          {dec.offeredDefection ? (
            <div className="bg-[#1b1915] border border-[#c9a255]/40 rounded p-4 text-sm space-y-1">
              <p className="text-[#e0be76] font-medium">Defection Offer Received</p>
              <p className="text-[#d4cfc4]">
                {dec.capturedPlayerName} offered to join The Circle and privately identified{' '}
                <strong className="text-[#d96c7e]">{dec.revealedPartnerName ?? 'an accomplice'}</strong> as the other
                Resistance operative.
              </p>
            </div>
          ) : (
            <p className="text-sm text-[#c8c4bc] bg-[#181920] border border-white/10 rounded p-3">
              {dec.capturedPlayerName} refused to betray the Resistance. Decide on immediate removal.
            </p>
          )}
          {myVote ? (
            <p className="text-sm text-[#55b593] text-center">
              Decision submitted: {myVote}. Awaiting remaining Circle members...
            </p>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2.5">
              {dec.offeredDefection && (
                <>
                  <button
                    onClick={() => onCircleVote(dec.eventId, 'accept')}
                    className="flex-1 py-2.5 px-3 bg-[#1d4d3e] hover:bg-[#2e7d63] text-[#f3efe6] text-xs font-semibold rounded"
                  >
                    Accept Defector
                  </button>
                  <button
                    onClick={() => onCircleVote(dec.eventId, 'conditional')}
                    className="flex-1 py-2.5 px-3 border border-[#c9a255] text-[#e0be76] hover:bg-[#c9a255]/15 text-xs font-semibold rounded"
                  >
                    Conditional Accept
                  </button>
                </>
              )}
              <button
                onClick={() => onCircleVote(dec.eventId, 'reject')}
                className="flex-1 py-2.5 px-3 bg-[#7c2635] hover:bg-[#a8394c] text-[#f3efe6] text-xs font-semibold rounded"
              >
                Reject & Remove
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-x-0 top-16 z-40 flex justify-center px-4 pointer-events-none">
      <div className="bg-[#121318]/94 border border-[#c9a255]/45 rounded-lg px-6 py-3 text-center shadow-xl">
        <p className="font-display text-base text-[#e0be76]">Urgent Inquiry in Progress</p>
        <p className="text-xs text-[#c8c4bc] mt-0.5">
          {cap.capturedPlayerName} is being questioned behind closed doors ·{' '}
          <span className="font-mono tabular-nums">{remaining}s</span>
        </p>
      </div>
    </div>
  );
}

export function MeetingModal({
  room,
  meeting,
  selfId,
  messages,
  soloMode,
  onSendMeetingChat,
  onAccuse,
  onVote,
  onSoloContinue,
}: {
  room: RoomPublicState;
  meeting: MeetingState;
  selfId: string;
  messages: Array<{ id: string; senderName: string; text: string; timestamp: number }>;
  soloMode?: boolean;
  onSendMeetingChat: (text: string) => void;
  onAccuse: (targetId: string, note: string) => void;
  onVote: (targetId: string | 'skip') => void;
  onSoloContinue?: () => void;
}) {
  const [chatText, setChatText] = useState('');
  const [selectedVote, setSelectedVote] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const isEligible = meeting.eligibleVoterIds.includes(selfId);
  const hasVoted = meeting.votedPlayerIds.includes(selfId);
  const remainingSec = Math.max(
    0,
    Math.ceil(((meeting.stage === 'discussion' ? meeting.discussionEndsAt : meeting.votingEndsAt) - now) / 1000)
  );

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/68 p-3 sm:p-6">
      <div className="w-full max-w-4xl bg-[#121318] border border-[#c9a255]/50 rounded-lg shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[#c9a255]/25 bg-[#17181f]">
          <div>
            <p className="text-xs tracking-[0.2em] text-[#c9a255]">COUNCIL CHAMBER VOTING</p>
            <h2 className="font-display text-xl text-[#f3efe6]">Called by {meeting.initiatorName}</h2>
            <p className="text-xs text-[#a6a29a] mt-0.5">
              “{meeting.reason}” · Ballots cast: {meeting.votedPlayerIds.length}/{meeting.eligibleVoterIds.length} (plurality over Skip removes target)
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs text-[#a6a29a] uppercase tracking-wider">{meeting.stage}</div>
            <div className="font-mono text-2xl text-[#e0be76] tabular-nums">{remainingSec}s</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-5 overflow-y-auto flex-1">
          <div className="md:col-span-2 space-y-2.5">
            {meeting.stage === 'result' && meeting.result ? (
              <div className="bg-[#181920] border border-[#c9a255]/45 rounded-lg p-6 text-center space-y-3">
                <h3 className="font-display text-2xl text-[#e0be76]">
                  {meeting.result.eliminatedPlayerName
                    ? `${meeting.result.eliminatedPlayerName} Escorted Out`
                    : meeting.result.isTie
                      ? 'Vote Ended in a Tie'
                      : 'No Majority Reached'}
                </h3>
                <p className="text-xs text-[#a6a29a]">
                  {meeting.result.eliminatedPlayerName
                    ? 'The council doors close behind them. Their allegiance remains sealed until the gathering ends.'
                    : 'No guest was removed from the gathering.'}
                </p>
                <div className="space-y-1.5 pt-2 max-w-xs mx-auto text-sm">
                  {meeting.result.tallies.map((t, i) => (
                    <div key={i} className="flex justify-between text-[#d4cfc4] bg-[#121318] px-3 py-1.5 rounded border border-white/10">
                      <span>{t.targetName}</span>
                      <span className="font-mono tabular-nums text-[#c9a255]">{t.count} votes</span>
                    </div>
                  ))}
                </div>
                {soloMode && onSoloContinue && (
                  <div className="pt-3">
                    <button
                      onClick={onSoloContinue}
                      className="px-6 py-2.5 bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] font-semibold text-sm rounded"
                    >
                      Return to Mansion
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {room.players.map((p) => {
                  const eliminated = p.status === 'eliminated';
                  const voted = meeting.votedPlayerIds.includes(p.id);
                  const isSelf = p.id === selfId;
                  return (
                    <div
                      key={p.id}
                      className={`p-3 rounded border flex items-center justify-between gap-2 ${
                        eliminated
                          ? 'bg-[#141418] border-white/5 opacity-45'
                          : selectedVote === p.id
                            ? 'bg-[#221d14] border-[#e0be76]'
                            : 'bg-[#181920] border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CharacterAvatar characterId={p.characterId} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#f3efe6] truncate">
                            {p.name}
                            {isSelf ? ' (You)' : ''}
                          </div>
                          <div className="text-[11px] text-[#9fb0c7]">
                            {eliminated ? 'Removed' : voted ? 'Ballot Cast' : 'Active'}
                          </div>
                        </div>
                      </div>
                      {!eliminated && !isSelf && isEligible && !hasVoted && (
                        <div className="flex items-center gap-1.5">
                          {meeting.stage === 'discussion' && (
                            <button
                              onClick={() => onAccuse(p.id, 'Behavior warrants scrutiny.')}
                              className="px-2 py-1 text-[11px] border border-[#a8394c]/60 text-[#ff8da1] rounded"
                            >
                              Accuse
                            </button>
                          )}
                          {meeting.stage === 'voting' && (
                            <button
                              onClick={() => setSelectedVote(p.id)}
                              className={`px-2.5 py-1 text-[11px] font-semibold rounded ${
                                selectedVote === p.id
                                  ? 'bg-[#c9a255] text-[#0c0c0f]'
                                  : 'border border-[#c9a255]/50 text-[#e0be76]'
                              }`}
                            >
                              Select
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {meeting.stage === 'voting' && isEligible && !hasVoted && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                <button
                  onClick={() => onVote('skip')}
                  className="px-4 py-2 text-xs border border-white/20 text-[#c8c4bc] hover:border-[#c9a255] rounded"
                >
                  Abstain / Skip Vote
                </button>
                <button
                  disabled={!selectedVote}
                  onClick={() => selectedVote && onVote(selectedVote)}
                  className={`px-5 py-2 text-xs font-semibold rounded ${
                    selectedVote
                      ? 'bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f]'
                      : 'bg-[#2a2b33] text-[#7c7974] cursor-not-allowed'
                  }`}
                >
                  Confirm Vote
                </button>
              </div>
            )}
            {meeting.stage === 'voting' && hasVoted && (
              <p className="text-xs text-[#55b593] pt-1">
                Your vote is locked in ({meeting.votedPlayerIds.length}/{meeting.eligibleVoterIds.length}).
              </p>
            )}
          </div>

          <div className="bg-[#0e0f14] border border-white/10 rounded-lg p-3 flex flex-col h-72 md:h-auto">
            <div className="text-xs text-[#e0be76] pb-2 mb-2 border-b border-white/10">Council Discussion</div>
            <div className="flex-1 overflow-y-auto space-y-2 text-xs pr-1">
              {meeting.accusations.map((a, i) => (
                <div key={`acc_${i}`} className="bg-[#29171b] border border-[#a8394c]/35 rounded p-2 text-[#f3efe6]">
                  <span className="text-[#d96c7e] font-medium">{a.fromName}</span> accused{' '}
                  <span className="font-semibold">{a.targetName}</span>
                  {a.note ? <span className="text-[#cfc5c7]"> — “{a.note}”</span> : null}
                </div>
              ))}
              {messages.map((m) => (
                <div key={m.id} className="leading-snug">
                  <span className="text-[#c9a255] font-medium">{m.senderName}: </span>
                  <span className="text-[#d4cfc4]">{m.text}</span>
                </div>
              ))}
            </div>
            {isEligible && !soloMode && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatText.trim()) return;
                  onSendMeetingChat(chatText.trim());
                  setChatText('');
                }}
                className="flex gap-1.5 pt-2 mt-2 border-t border-white/10"
              >
                <input
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  maxLength={240}
                  placeholder="Speak to the council..."
                  className="flex-1 bg-[#16171d] border border-white/15 rounded px-2.5 py-1.5 text-xs text-[#f3efe6] focus:outline-none focus:border-[#c9a255]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-[#c9a255] text-[#0c0c0f] text-xs font-semibold rounded"
                >
                  Send
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function EliminationOverlay({ playerName, reason }: { playerName: string; reason: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-6">
      <div className="text-center space-y-3 max-w-md border-y border-[#c9a255]/50 py-10">
        <p className="text-xs tracking-[0.3em] text-[#a6a29a]">THE DOORS CLOSE</p>
        <h2 className="font-display text-3xl text-[#f3efe6]">{playerName}</h2>
        <p className="text-sm text-[#c9a255]">{reason}</p>
        <p className="text-xs text-[#8f8b83]">Their allegiance remains sealed until the gathering ends.</p>
      </div>
    </div>
  );
}

export function MatchEndScreen({
  result,
  selfId,
  isHost,
  soloMode,
  onReturnLobby,
  onPlayAgainSolo,
  onLeave,
}: {
  result: MatchResult;
  selfId: string;
  isHost: boolean;
  soloMode?: boolean;
  onReturnLobby: () => void;
  onPlayAgainSolo?: () => void;
  onLeave: () => void;
}) {
  const me = result.players.find((p) => p.id === selfId);
  const bannerColor = result.winningFaction === 'circle' ? '#c9a255' : '#a8394c';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c0c0f]/95 p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-[#13141a] border border-[#c9a255]/45 rounded-lg p-6 sm:p-8 shadow-2xl space-y-6 my-auto">
        <div className="text-center space-y-2 border-b border-[#c9a255]/25 pb-5">
          <p className="text-xs tracking-[0.3em] text-[#a6a29a]">GATHERING CONCLUDED</p>
          <h2 className="font-display text-4xl tracking-wider" style={{ color: bannerColor }}>
            {result.winningFaction === 'circle' ? 'THE CIRCLE PREVAILS' : 'THE RESISTANCE EXPOSED THE CIRCLE'}
          </h2>
          <p className="text-sm text-[#d4cfc4] max-w-xl mx-auto">{result.winReason}</p>
          {me && (
            <div className="pt-2 inline-flex items-center gap-2 text-sm font-medium text-[#e0be76]">
              {me.won ? (
                <CheckCircle2 size={16} className="text-[#55b593]" />
              ) : (
                <AlertTriangle size={16} className="text-[#d96c7e]" />
              )}
              <span>Your Result: {me.personalOutcome}</span>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs text-[#a6a29a] border-b border-white/10">
                <th className="py-2 pr-3 font-medium">Guest</th>
                <th className="py-2 px-3 font-medium">Starting Loyalty</th>
                <th className="py-2 px-3 font-medium">Final Allegiance</th>
                <th className="py-2 px-3 font-medium">Missions</th>
                <th className="py-2 pl-3 font-medium text-right">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {result.players.map((p) => (
                <tr key={p.id} className={p.id === selfId ? 'bg-[#1c1a15]' : ''}>
                  <td className="py-2.5 pr-3 flex items-center gap-2.5">
                    <CharacterAvatar characterId={p.characterId} size="sm" />
                    <span className="text-[#f3efe6] font-medium">{p.name}</span>
                  </td>
                  <td className="py-2.5 px-3 capitalize text-[#bfb9ae]">{p.startingFaction}</td>
                  <td className="py-2.5 px-3 capitalize">
                    <span
                      className={
                        p.finalFaction === 'resistance'
                          ? 'text-[#d96c7e]'
                          : p.finalFaction === 'circle'
                            ? 'text-[#e0be76]'
                            : 'text-[#55b593]'
                      }
                    >
                      {p.finalFaction}
                      {p.isDefector ? ' (Defector)' : ''}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-[#c8c4bc]">{p.missionsCompleted}</td>
                  <td
                    className={`py-2.5 pl-3 text-right text-xs font-medium ${
                      p.won ? 'text-[#55b593]' : 'text-[#a6a29a]'
                    }`}
                  >
                    {p.won ? 'Victory' : 'Defeat'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
          <div className="text-xs text-[#a6a29a]">
            {result.independentWinners.length > 0
              ? `Unaligned Independent Survivors: ${result.independentWinners.join(', ')}`
              : 'No unaligned Independents survived to match resolution.'}
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onLeave}
              className="px-5 py-2.5 text-sm border border-white/20 text-[#c8c4bc] hover:text-[#f3efe6] rounded"
            >
              Main Menu
            </button>
            {soloMode && onPlayAgainSolo && (
              <button
                data-start="true"
                onClick={onPlayAgainSolo}
                className="px-6 py-2.5 text-sm font-semibold bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] rounded"
              >
                Play Again
              </button>
            )}
            {!soloMode && isHost && (
              <button
                onClick={onReturnLobby}
                className="px-6 py-2.5 text-sm font-semibold bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] rounded"
              >
                Return to Lobby
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
