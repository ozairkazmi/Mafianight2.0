import {
  ClipboardList,
  Compass,
  Crosshair,
  DoorOpen,
  Gavel,
  Hand,
  Heart,
  MessageSquare,
  Pause,
  RotateCcw,
  Send,
  Settings,
  Shield,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FLOOR_LABELS,
  type FloorIndex,
  ROOM_BY_ID,
  getDetailedRoomAt,
  getFloorFromY,
} from '../../shared/mansionLayout';
import type {
  ChatChannel,
  ChatMessage,
  Faction,
  NegotiationTopic,
  PrivateKnowledgeState,
  RoomId,
  RoomPublicState,
  WeaponId,
} from '../../shared/types';
import { WEAPON_ORDER, WEAPON_SPECS } from '../../shared/weapons';
import type { CombatEngineHudState, NearbyPrompt } from '../game/mansionEngine';
import { SOLO_TOUR_STOPS } from '../game/soloSimulation';
import { CharacterAvatar } from './LobbyModals';
import { MobileJoystick } from './MobileJoystick';
import { SectorMinimap } from './SectorMinimap';

const TOPICS: Array<{ value: NegotiationTopic; label: string }> = [
  { value: 'share_info', label: 'Share Info' },
  { value: 'temporary_alliance', label: 'Temporary Alliance' },
  { value: 'protect_player', label: 'Protect Someone' },
  { value: 'request_protection', label: 'Request Protection' },
  { value: 'future_advantage', label: 'Future Advantage' },
  { value: 'secret_deal', label: 'Secret Deal' },
  { value: 'join_resistance', label: 'Discuss Resistance' },
];

export function GameHUD({
  room,
  selfId,
  currentRoomId,
  playerPose,
  privateState,
  messages,
  nearby,
  soloMode,
  combatState,
  hitMarker,
  missionHoldProgress,
  tourVisitedRooms,
  tourTargetsHit,
  tourHeadshots,
  muted,
  onToggleMute,
  onOpenSettings,
  onPause,
  onInteract,
  onInteractStart,
  onInteractEnd,
  onSelectWeapon,
  onReload,
  onToggleAim,
  onToggleCrouch,
  onFire,
  onSwitchSoloFaction,
  onCallMeeting,
  onSendChat,
  onCompleteMission,
  onInviteRecruit,
  onEliminateRefuser,
  onInitiateCapture,
  onConfess,
  onMobileMove,
  onRideElevator,
}: {
  room: RoomPublicState | null;
  selfId: string;
  currentRoomId: RoomId;
  playerPose: { x: number; y: number; z: number; yaw: number };
  privateState: PrivateKnowledgeState | null;
  messages: ChatMessage[];
  nearby: NearbyPrompt | null;
  soloMode: boolean;
  combatState: CombatEngineHudState;
  hitMarker: { headshot: boolean; active: boolean } | null;
  missionHoldProgress: number | null;
  tourVisitedRooms: RoomId[];
  tourTargetsHit: number;
  tourHeadshots: number;
  muted: boolean;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onPause: () => void;
  onInteract: () => void;
  onInteractStart: () => void;
  onInteractEnd: () => void;
  onSelectWeapon: (weapon: WeaponId) => void;
  onReload: () => void;
  onToggleAim: () => void;
  onToggleCrouch: () => void;
  onFire: () => void;
  onSwitchSoloFaction?: (faction: Faction) => void;
  onCallMeeting: (reason: string) => void;
  onSendChat: (channel: ChatChannel, text: string, recipientId?: string, topic?: NegotiationTopic) => void;
  onCompleteMission: (missionId: string) => void;
  onInviteRecruit: (targetId: string, message: string) => void;
  onEliminateRefuser: (targetId: string) => void;
  onInitiateCapture: (targetId: string) => void;
  onConfess: (recipientId?: string) => void;
  onMobileMove: (x: number, y: number, sprint: boolean) => void;
  onRideElevator: (shaftId: 'elevator_west' | 'elevator_east', targetFloor: FloorIndex) => void;
}) {
  const [activeDrawer, setActiveDrawer] = useState<'none' | 'missions' | 'comms' | 'guests' | 'tour'>('none');
  const [localElevatorShaft, setLocalElevatorShaft] = useState<'elevator_west' | 'elevator_east' | null>(null);
  const elevatorShaft = localElevatorShaft;
  const setElevatorShaft = setLocalElevatorShaft;
  const [channel, setChannel] = useState<ChatChannel>('public');
  const [dmTargetId, setDmTargetId] = useState<string>('');
  const [topic, setTopic] = useState<NegotiationTopic | ''>('');
  const [chatText, setChatText] = useState('');
  const [recruitNote, setRecruitNote] = useState('Join us to expose The Circle before it is too late.');
  const [sprintActive, setSprintActive] = useState(false);
  const [isTouchLayout, setIsTouchLayout] = useState(false);

  const lastStickRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const onMobileMoveRef = useRef(onMobileMove);
  onMobileMoveRef.current = onMobileMove;

  const [joystickSize, setJoystickSize] = useState(118);

  useEffect(() => {
    const checkLayout = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      const narrow = window.innerWidth < 768;
      setIsTouchLayout(coarse || narrow);
      const minDim = Math.min(window.innerWidth, window.innerHeight);
      setJoystickSize(minDim < 380 ? 100 : minDim < 500 ? 112 : 122);
    };
    checkLayout();
    window.addEventListener('resize', checkLayout);
    return () => {
      window.removeEventListener('resize', checkLayout);
      lastStickRef.current = { x: 0, y: 0 };
      onMobileMoveRef.current(0, 0, false);
    };
  }, []);

  const zone = ROOM_BY_ID[currentRoomId];
  const detailedRoom = getDetailedRoomAt(playerPose.x, playerPose.y, playerPose.z);
  const currentFloor = getFloorFromY(playerPose.y);
  const floorCode = currentFloor === -1 ? 'B1' : currentFloor === 1 ? 'F2' : 'F1';
  const mins = room ? Math.floor(room.matchTimerRemainingSec / 60) : 0;
  const secs = room ? room.matchTimerRemainingSec % 60 : 0;

  useEffect(() => {
    if (nearby?.kind !== 'elevator') {
      setElevatorShaft(null);
    }
  }, [nearby?.kind]);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<'elevator_west' | 'elevator_east'>).detail;
      if (detail === 'elevator_west' || detail === 'elevator_east') {
        setElevatorShaft(detail);
      }
    };
    window.addEventListener('manor:open-elevator', onOpen);
    return () => window.removeEventListener('manor:open-elevator', onOpen);
  }, []);

  const selfPlayer = room?.players.find((p) => p.id === selfId);
  const hp = selfPlayer?.hp ?? 100;
  const maxHp = selfPlayer?.maxHp ?? 100;
  const armor = selfPlayer?.armor ?? 0;

  const isResistance = privateState?.faction === 'resistance';
  const isCircle = privateState?.faction === 'circle';
  const showMissionsTab = (privateState?.missions.length ?? 0) > 0;

  const completedMissions = privateState?.missions.filter((m) => m.status === 'completed').length ?? 0;
  const totalMissions = privateState?.missions.length ?? 0;

  const missionInteractableIds = new Set(
    privateState?.missions
      .filter((m) => m.status === 'available' || m.status === 'in_progress')
      .map((m) => {
        const step = m.steps[m.currentStepIndex];
        return step ? step.interactableId : m.interactableId;
      }) ?? []
  );

  const nearbyMission =
    nearby?.kind === 'interactable'
      ? privateState?.missions.find((m) => {
          if ((m.status !== 'available' && m.status !== 'in_progress') || m.type === 'recruit') return false;
          const step = m.steps[m.currentStepIndex];
          return (step ? step.interactableId : m.interactableId) === nearby.id;
        })
      : undefined;
  const nearbyStep = nearbyMission ? nearbyMission.steps[nearbyMission.currentStepIndex] : undefined;

  const activeWeaponSpec = WEAPON_SPECS[combatState.weapon];
  const ammoSlot =
    combatState.weapon === 'pistol' || combatState.weapon === 'smg'
      ? privateState?.ammo?.[combatState.weapon]
      : null;

  const visibleMessages = messages.filter((m) => {
    if (channel === 'public') return m.channel === 'public';
    if (channel === 'resistance') return m.channel === 'resistance';
    if (channel === 'private') {
      return m.channel === 'private' && (!dmTargetId || m.senderId === dmTargetId || m.recipientId === dmTargetId);
    }
    return false;
  });

  const handleJoystickMove = useCallback(
    (x: number, y: number) => {
      lastStickRef.current = { x, y };
      onMobileMoveRef.current(x, y, sprintActive);
    },
    [sprintActive]
  );

  const toggleSprint = () => {
    const next = !sprintActive;
    setSprintActive(next);
    onMobileMoveRef.current(lastStickRef.current.x, lastStickRef.current.y, next);
  };

  const primaryLabel = nearbyMission
    ? nearbyStep?.actionType
      ? nearbyStep.actionType.toUpperCase()
      : 'Contract'
    : nearby?.kind === 'elevator'
      ? 'Elevator'
      : nearby?.kind === 'door'
        ? nearby.hint.startsWith('Open')
          ? 'Open'
          : 'Close'
        : nearby?.id === 'council_bell'
          ? 'Council'
          : nearby
            ? 'Inspect'
            : 'Interact';

  const handlePrimaryClick = () => {
    if (nearby?.kind === 'elevator' && nearby.shaftId) {
      setElevatorShaft(nearby.shaftId);
      return;
    }
    onInteract();
  };

  const PrimaryIcon =
    nearby?.kind === 'door' ? DoorOpen : nearby?.id === 'council_bell' ? Gavel : Hand;

  // Dynamic crosshair gap scales with ADS / crouch / weapon category
  const showReticle = combatState.isAiming || combatState.weapon === 'pistol' || combatState.weapon === 'smg';
  const gapPx = combatState.isAiming ? 5 : combatState.isCrouching ? 8 : 13;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none">
      {/* Center GTA Dynamic Crosshair Reticle & Hitmarker */}
      {showReticle && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative w-12 h-12 flex items-center justify-center">
            <span
              className="absolute w-1 h-1 rounded-full bg-[#f6eedb]"
              style={{ boxShadow: '0 0 4px rgba(0,0,0,0.9)' }}
            />
            <span
              className="absolute w-[2px] h-2 bg-[#f0be62]/90"
              style={{ transform: `translateY(-${gapPx}px)` }}
            />
            <span
              className="absolute w-[2px] h-2 bg-[#f0be62]/90"
              style={{ transform: `translateY(${gapPx}px)` }}
            />
            <span
              className="absolute h-[2px] w-2 bg-[#f0be62]/90"
              style={{ transform: `translateX(-${gapPx}px)` }}
            />
            <span
              className="absolute h-[2px] w-2 bg-[#f0be62]/90"
              style={{ transform: `translateX(${gapPx}px)` }}
            />

            {hitMarker?.active && (
              <svg viewBox="0 0 28 28" className="w-7 h-7">
                <g stroke={hitMarker.headshot ? '#ff4d6d' : '#ffe082'} strokeWidth="2.4" strokeLinecap="round">
                  <line x1="5" y1="5" x2="10" y2="10" />
                  <line x1="23" y1="5" x2="18" y2="10" />
                  <line x1="5" y1="23" x2="10" y2="18" />
                  <line x1="23" y1="23" x2="18" y2="18" />
                </g>
              </svg>
            )}
          </div>
        </div>
      )}

      {/* Top-Left: Room Badge + Timer + Objective / Tour Progress */}
      <div className="absolute top-3 left-3 sm:top-4 sm:left-4 pointer-events-auto flex items-center gap-2.5">
        <div className="bg-[#0e1522]/92 border border-[#e0be76]/45 rounded-xl px-3.5 py-2 shadow-lg">
          <div className="font-display text-sm sm:text-base text-[#f6eedb] leading-tight tracking-wide flex items-center gap-2">
            <span className="px-1.5 py-0.5 rounded bg-[#c9a255]/20 border border-[#e0be76]/45 font-mono text-[10px] font-bold text-[#f0be62]">
              {floorCode}
            </span>
            <span>{detailedRoom?.name ?? zone?.name ?? 'Central Hall'}</span>
          </div>
          <div className="text-[11px] text-[#e0be76] leading-tight mt-0.5 flex items-center gap-2">
            <span>
              {soloMode
                ? `Solo Tour · ${privateState ? `${privateState.faction[0].toUpperCase()}${privateState.faction.slice(1)}` : 'Manor'}`
                : privateState
                  ? `${privateState.faction[0].toUpperCase()}${privateState.faction.slice(1)}`
                  : 'Blackwood Manor'}
            </span>
            {showMissionsTab && (
              <span className="font-mono tabular-nums text-[#cfd8e6]">
                · Contracts {completedMissions}/{totalMissions}
              </span>
            )}
          </div>
        </div>

        {room && (
          <div className="hidden sm:flex items-center gap-2 bg-[#0e1522]/92 border border-[#e0be76]/35 rounded-xl px-3 py-2 shadow-lg text-xs font-semibold text-[#f6eedb] tabular-nums">
            <span>
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </span>
            <span className="text-white/25">|</span>
            {soloMode ? (
              <span className="flex items-center gap-1.5 text-[#55d6b0]">
                <Compass size={13} />
                {tourVisitedRooms.length}/12 Wings
                {tourTargetsHit > 0 && (
                  <span className="text-[#f0be62] ml-1">· {tourTargetsHit} Hits ({tourHeadshots} HS)</span>
                )}
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[#e0be76]">
                <Users size={13} />
                {room.players.filter((p) => p.status === 'active').length}/{room.players.length}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Top-Right: Minimap + Compact Controls */}
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4 pointer-events-auto flex items-start gap-2">
        <div className="flex flex-col gap-1.5">
          <button
            onClick={onToggleMute}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center bg-[#0e1522]/92 border border-[#e0be76]/35 text-[#f3efe6] hover:border-[#e0be76] rounded-lg transition-colors shadow-md"
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button
            onClick={onOpenSettings}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center bg-[#0e1522]/92 border border-[#e0be76]/35 text-[#f3efe6] hover:border-[#e0be76] rounded-lg transition-colors shadow-md"
            aria-label="Settings"
          >
            <Settings size={15} />
          </button>
          <button
            onClick={onPause}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center bg-[#0e1522]/92 border border-[#e0be76]/35 text-[#f3efe6] hover:border-[#e0be76] rounded-lg transition-colors shadow-md"
            aria-label="Pause"
          >
            <Pause size={15} />
          </button>
        </div>
        <SectorMinimap
          playerX={playerPose.x}
          playerY={playerPose.y}
          playerZ={playerPose.z}
          playerYaw={playerPose.yaw}
          currentRoomId={currentRoomId}
          missionInteractableIds={missionInteractableIds}
        />
      </div>

      {/* Desktop Bottom-Right: GTA Vitals, Armor, Active Weapon, Ammo & Weapon Slots [1-4] */}
      {!isTouchLayout && (
        <div className="absolute bottom-4 right-4 pointer-events-auto bg-[#0e1522]/94 border border-[#e0be76]/40 rounded-xl px-3.5 py-2.5 shadow-2xl w-[264px] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#f0be62] truncate">{activeWeaponSpec.name}</div>
              <div className="text-[10px] text-[#9fb0c7] flex items-center gap-1.5">
                {combatState.isReloading ? (
                  <span className="text-[#ffd166] font-semibold">RELOADING...</span>
                ) : ammoSlot ? (
                  <span className="font-mono tabular-nums text-[#f6eedb]">
                    {ammoSlot.mag} <span className="text-[#8b98aa]">/ {ammoSlot.reserve}</span>
                  </span>
                ) : (
                  <span className="uppercase tracking-wider">{activeWeaponSpec.category}</span>
                )}
                {combatState.isAiming && <span className="text-[#55d6b0] font-semibold">· ADS</span>}
                {combatState.isCrouching && <span className="text-[#c9a255] font-semibold">· CROUCH</span>}
              </div>
            </div>
            {(combatState.weapon === 'pistol' || combatState.weapon === 'smg') && (
              <button
                onClick={onReload}
                className="px-2 py-1 rounded border border-white/15 hover:border-[#f0be62] text-[10px] font-mono text-[#e0be76]"
                title="Reload (R)"
              >
                [R] Reload
              </button>
            )}
          </div>

          {/* HP, Armor, Stamina bars */}
          <div className="grid grid-cols-3 gap-1.5 text-[10px]">
            <div>
              <div className="flex items-center justify-between text-[#d4cfc4] mb-0.5">
                <span className="flex items-center gap-1 text-[#ff7d93]">
                  <Heart size={10} /> HP
                </span>
                <span className="font-mono tabular-nums">{hp}</span>
              </div>
              <div className="h-1.5 bg-[#1b2436] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#e0526b] transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, (hp / maxHp) * 100))}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-[#d4cfc4] mb-0.5">
                <span className="flex items-center gap-1 text-[#60b6f5]">
                  <Shield size={10} /> ARM
                </span>
                <span className="font-mono tabular-nums">{armor}</span>
              </div>
              <div className="h-1.5 bg-[#1b2436] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#4ba3e3] transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, armor))}%` }}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-[#d4cfc4] mb-0.5">
                <span className="flex items-center gap-1 text-[#55d6b0]">
                  <Zap size={10} /> STA
                </span>
                <span className="font-mono tabular-nums">{Math.round(combatState.stamina)}</span>
              </div>
              <div className="h-1.5 bg-[#1b2436] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#3ef0c7] transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, combatState.stamina))}%` }}
                />
              </div>
            </div>
          </div>

          {/* 4 Weapon Slots */}
          <div className="grid grid-cols-4 gap-1 pt-0.5">
            {WEAPON_ORDER.map((wid) => {
              const spec = WEAPON_SPECS[wid];
              const active = combatState.weapon === wid;
              return (
                <button
                  key={wid}
                  onClick={() => onSelectWeapon(wid)}
                  className={`py-1 px-1 rounded border text-[10px] font-medium transition-colors truncate ${
                    active
                      ? 'bg-[#c9a255] border-[#f0be62] text-[#0c0c0f] font-bold'
                      : 'bg-[#151e2e] border-white/15 text-[#c8d1e0] hover:border-[#e0be76]/60'
                  }`}
                >
                  {spec.slot}·{spec.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Desktop Perimeter Action Strip (Bottom-Left) */}
      {!isTouchLayout && (
        <div className="absolute bottom-4 left-4 pointer-events-auto flex items-center gap-2">
          {showMissionsTab && (
            <button
              onClick={() => setActiveDrawer(activeDrawer === 'missions' ? 'none' : 'missions')}
              className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 shadow-lg transition-colors ${
                activeDrawer === 'missions'
                  ? 'bg-[#c9a255] border-[#f0be62] text-[#0c0c0f]'
                  : 'bg-[#0e1522]/92 border-[#e0be76]/40 text-[#f3efe6] hover:border-[#e0be76]'
              }`}
            >
              <ClipboardList size={14} />
              <span>Contracts ({completedMissions}/{totalMissions})</span>
            </button>
          )}
          {soloMode && (
            <button
              onClick={() => setActiveDrawer(activeDrawer === 'tour' ? 'none' : 'tour')}
              className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 shadow-lg transition-colors ${
                activeDrawer === 'tour'
                  ? 'bg-[#c9a255] border-[#f0be62] text-[#0c0c0f]'
                  : 'bg-[#0e1522]/92 border-[#e0be76]/40 text-[#f3efe6] hover:border-[#e0be76]'
              }`}
            >
              <Compass size={14} />
              <span>Tour ({tourVisitedRooms.length}/12)</span>
            </button>
          )}
          {room && !soloMode && (
            <button
              onClick={() => setActiveDrawer(activeDrawer === 'guests' ? 'none' : 'guests')}
              className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 shadow-lg transition-colors ${
                activeDrawer === 'guests'
                  ? 'bg-[#c9a255] border-[#f0be62] text-[#0c0c0f]'
                  : 'bg-[#0e1522]/92 border-[#e0be76]/40 text-[#f3efe6] hover:border-[#e0be76]'
              }`}
            >
              <Users size={14} />
              <span>Guests</span>
            </button>
          )}
          {!soloMode && (
            <button
              onClick={() => setActiveDrawer(activeDrawer === 'comms' ? 'none' : 'comms')}
              className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 shadow-lg transition-colors ${
                activeDrawer === 'comms'
                  ? 'bg-[#c9a255] border-[#f0be62] text-[#0c0c0f]'
                  : 'bg-[#0e1522]/92 border-[#e0be76]/40 text-[#f3efe6] hover:border-[#e0be76]'
              }`}
            >
              <MessageSquare size={14} />
              <span>Comms</span>
            </button>
          )}
          {room && (
            <button
              onClick={() => onCallMeeting('Urgent Council vote convened inside Blackwood Manor.')}
              className="px-3 py-2 rounded-xl border border-[#f28597]/65 bg-[#5e2230]/92 text-[#fff2f4] hover:bg-[#77293b] text-xs font-medium flex items-center gap-1.5 shadow-lg transition-colors"
            >
              <Gavel size={14} />
              <span>Council Vote</span>
            </button>
          )}
        </div>
      )}

      {/* Bottom-Center Contextual Interact / Hold-to-Execute Prompt */}
      {nearby && !isTouchLayout && (
        <div className="absolute bottom-5 left-1/2 -translate-x-1/2 pointer-events-auto">
          <button
            onMouseDown={nearbyMission ? onInteractStart : undefined}
            onMouseUp={nearbyMission ? onInteractEnd : undefined}
            onMouseLeave={nearbyMission ? onInteractEnd : undefined}
            onClick={nearbyMission ? undefined : handlePrimaryClick}
            className="flex flex-col items-center gap-1.5 px-4 py-2 bg-[#0e1522]/95 border border-[#f0be62] rounded-xl shadow-xl hover:bg-[#162033] transition-colors min-w-[230px]"
          >
            <div className="flex items-center gap-2.5">
              <span className="px-1.5 py-0.5 rounded bg-[#f0be62] text-[#0c0c0f] font-mono text-[11px] font-bold">
                {nearbyMission ? 'HOLD E' : 'E'}
              </span>
              <span className="text-xs font-bold text-[#f0be62]">{nearby.label}</span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="text-xs text-[#e6e9ef]">
                {nearbyStep
                  ? `${nearbyStep.actionType.toUpperCase()}: ${nearbyStep.label}`
                  : nearbyMission
                    ? nearbyMission.title
                    : nearby.hint}
              </span>
            </div>
            {missionHoldProgress !== null && (
              <div className="w-full h-1.5 bg-[#1b2436] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#3ef0c7] transition-all duration-75"
                  style={{ width: `${Math.round(missionHoldProgress * 100)}%` }}
                />
              </div>
            )}
          </button>
        </div>
      )}

      {/* Active Drawer: Solo Tour Wing Guide */}
      {activeDrawer === 'tour' && soloMode && (
        <div className="absolute bottom-16 left-4 w-[min(92vw,360px)] max-h-[60vh] bg-[#0e1522]/96 border border-[#e0be76]/45 rounded-2xl shadow-2xl pointer-events-auto flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
            <div>
              <h3 className="font-display text-sm text-[#f0be62]">Solo Mansion Tour</h3>
              <p className="text-[11px] text-[#9fb0c7] tabular-nums">
                {tourVisitedRooms.length} / 12 Wings Toured · Zero NPCs · Range Hits: {tourTargetsHit}
              </p>
            </div>
            <button
              onClick={() => setActiveDrawer('none')}
              className="p-1.5 text-[#9fb0c7] hover:text-white"
              aria-label="Close tour"
            >
              <X size={16} />
            </button>
          </div>
          <div className="p-3 space-y-2 overflow-y-auto">
            {SOLO_TOUR_STOPS.map((stop) => {
              const visited = tourVisitedRooms.includes(stop.roomId);
              const isHere = currentRoomId === stop.roomId;
              return (
                <div
                  key={stop.roomId}
                  className={`p-2.5 rounded-xl border text-xs ${
                    isHere
                      ? 'bg-[#202330] border-[#f0be62] text-[#f3efe6]'
                      : visited
                        ? 'bg-[#11241f] border-[#42b38c]/40 text-[#9ad9c2]'
                        : 'bg-[#151d2d] border-white/10 text-[#d8dee9]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{stop.title}</span>
                    <span className="text-[10px] uppercase tracking-wider">
                      {isHere ? 'Here' : visited ? 'Toured' : 'Unvisited'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9fb0c7] mt-0.5">{stop.guideNote}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Drawer: Multi-Step Mafia Contracts (ALL Roles) */}
      {activeDrawer === 'missions' && showMissionsTab && privateState && (
        <div className="absolute bottom-16 left-4 w-[min(92vw,370px)] max-h-[62vh] bg-[#0e1522]/96 border border-[#e0be76]/45 rounded-2xl shadow-2xl pointer-events-auto flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
            <div>
              <h3 className="font-display text-sm text-[#f0be62]">Mafia Contracts</h3>
              <p className="text-[11px] text-[#9fb0c7] tabular-nums">
                {privateState.faction.toUpperCase()} Progress: {privateState.factionProgress}%
              </p>
            </div>
            <button
              onClick={() => setActiveDrawer('none')}
              className="p-1.5 text-[#9fb0c7] hover:text-white"
              aria-label="Close contracts"
            >
              <X size={16} />
            </button>
          </div>

          {soloMode && onSwitchSoloFaction && (
            <div className="px-3 pt-2.5 pb-1 flex items-center gap-1.5">
              {(['circle', 'resistance', 'independent'] as Faction[]).map((f) => (
                <button
                  key={f}
                  onClick={() => onSwitchSoloFaction(f)}
                  className={`flex-1 py-1 rounded text-[11px] font-semibold capitalize border transition-colors ${
                    privateState.faction === f
                      ? 'bg-[#c9a255] border-[#f0be62] text-[#0c0c0f]'
                      : 'bg-[#151d2d] border-white/15 text-[#c8d1e0] hover:border-[#e0be76]/50'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          )}

          <div className="p-3 space-y-2.5 overflow-y-auto">
            {privateState.missions.map((m) => {
              const activeStep = m.steps[m.currentStepIndex];
              const targetInteractable = activeStep ? activeStep.interactableId : m.interactableId;
              const isNearThis = nearby?.kind === 'interactable' && nearby.id === targetInteractable;
              return (
                <div
                  key={m.id}
                  className={`p-2.5 rounded-xl border text-xs space-y-1.5 ${
                    m.status === 'completed'
                      ? 'bg-[#11241f] border-[#42b38c]/40 text-[#9ad9c2]'
                      : isNearThis
                        ? 'bg-[#202330] border-[#f0be62] text-[#f3efe6]'
                        : 'bg-[#151d2d] border-white/10 text-[#d8dee9]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      [{m.code}] {m.title}
                    </span>
                    <span className="uppercase text-[10px] tracking-wider opacity-80">
                      {m.status === 'completed'
                        ? 'DONE'
                        : m.steps.length > 0
                          ? `STEP ${m.currentStepIndex + 1}/${m.steps.length}`
                          : m.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9fb0c7]">{m.description}</p>
                  {(m.status === 'available' || m.status === 'in_progress') && activeStep && (
                    <div className="bg-[#0e1522]/80 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px]">
                      <div className="flex items-center justify-between text-[#f0be62] font-semibold">
                        <span>{activeStep.label}</span>
                        <span className="uppercase text-[9px] px-1.5 py-0.5 rounded bg-[#f0be62]/15">
                          {activeStep.actionType}
                        </span>
                      </div>
                      <div className="text-[#b8c4d4] mt-0.5">
                        Location: <strong className="text-[#f3efe6]">{ROOM_BY_ID[activeStep.roomId]?.name ?? activeStep.roomId}</strong>
                      </div>
                    </div>
                  )}
                  {isNearThis && (m.status === 'available' || m.status === 'in_progress') && (
                    <button
                      onClick={() => onCompleteMission(m.id)}
                      className="w-full py-1.5 bg-[#f0be62] text-[#0c0c0f] font-semibold rounded-lg"
                    >
                      Execute Step ({activeStep?.actionType.toUpperCase() ?? 'COMPLETE'})
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Drawer: Comms (Multiplayer) */}
      {activeDrawer === 'comms' && !soloMode && room && (
        <div className="absolute bottom-16 left-4 w-[min(92vw,360px)] h-[min(56vh,380px)] bg-[#0e1522]/96 border border-[#e0be76]/45 rounded-2xl shadow-2xl pointer-events-auto flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
            <div className="flex gap-1.5">
              <button
                onClick={() => setChannel('public')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                  channel === 'public' ? 'bg-[#f0be62] text-[#0c0c0f]' : 'text-[#b8c4d4]'
                }`}
              >
                Public
              </button>
              <button
                onClick={() => setChannel('private')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                  channel === 'private' ? 'bg-[#f0be62] text-[#0c0c0f]' : 'text-[#b8c4d4]'
                }`}
              >
                Private
              </button>
              {isResistance && (
                <button
                  onClick={() => setChannel('resistance')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                    channel === 'resistance' ? 'bg-[#a8394c] text-white' : 'text-[#ff8da1]'
                  }`}
                >
                  Resistance
                </button>
              )}
            </div>
            <button
              onClick={() => setActiveDrawer('none')}
              className="p-1.5 text-[#9fb0c7] hover:text-white"
              aria-label="Close comms"
            >
              <X size={16} />
            </button>
          </div>

          {channel === 'private' && (
            <div className="px-3 py-2 border-b border-white/10 flex gap-2">
              <select
                value={dmTargetId}
                onChange={(e) => setDmTargetId(e.target.value)}
                className="flex-1 bg-[#182235] border border-white/15 rounded-lg px-2 py-1 text-xs text-[#f3efe6]"
              >
                <option value="">Select recipient...</option>
                {room.players
                  .filter((p) => p.id !== selfId && p.status === 'active')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value as NegotiationTopic | '')}
                className="flex-1 bg-[#182235] border border-white/15 rounded-lg px-2 py-1 text-xs text-[#f3efe6]"
              >
                <option value="">Topic (Optional)</option>
                {TOPICS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
            {visibleMessages.length === 0 && (
              <p className="text-[#8b98aa] text-center py-6">No messages in this channel yet.</p>
            )}
            {visibleMessages.map((m) => (
              <div key={m.id} className={m.system ? 'text-[#e0be76] italic' : 'text-[#dce3ee]'}>
                {!m.system && <span className="font-semibold text-[#f0be62]">{m.senderName}: </span>}
                <span>{m.text}</span>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatText.trim()) return;
              if (channel === 'private' && !dmTargetId) return;
              onSendChat(channel, chatText.trim(), dmTargetId || undefined, topic || undefined);
              setChatText('');
            }}
            className="p-2.5 border-t border-white/10 flex gap-2"
          >
            <input
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              maxLength={240}
              placeholder={channel === 'private' && !dmTargetId ? 'Select a guest first...' : 'Send message...'}
              className="flex-1 bg-[#182235] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-[#f3efe6] focus:outline-none focus:border-[#f0be62]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 bg-[#f0be62] text-[#0c0c0f] rounded-lg flex items-center justify-center"
              aria-label="Send message"
            >
              <Send size={14} />
            </button>
          </form>
        </div>
      )}

      {/* Active Drawer: Guests (Strict Privacy + Resistance Full Intelligence Dossier) */}
      {activeDrawer === 'guests' && room && !soloMode && (
        <div className="absolute bottom-16 left-4 w-[min(92vw,340px)] max-h-[62vh] bg-[#0e1522]/96 border border-[#e0be76]/45 rounded-2xl shadow-2xl pointer-events-auto flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
            <div>
              <h3 className="font-display text-sm text-[#f0be62]">Estate Guests</h3>
              {isResistance && (
                <p className="text-[10px] text-[#ff8da1]">Resistance Dossier: All Identities Visible</p>
              )}
            </div>
            <button
              onClick={() => setActiveDrawer('none')}
              className="p-1.5 text-[#9fb0c7] hover:text-white"
              aria-label="Close guests"
            >
              <X size={16} />
            </button>
          </div>
          {isResistance && (
            <div className="px-3 pt-2.5">
              <input
                value={recruitNote}
                onChange={(e) => setRecruitNote(e.target.value)}
                maxLength={140}
                placeholder="Recruitment note..."
                className="w-full bg-[#182235] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-[#f3efe6]"
              />
            </div>
          )}
          <div className="p-3 space-y-2 overflow-y-auto">
            {room.players
              .filter((p) => p.id !== selfId)
              .map((p) => {
                const known = privateState?.knownPlayers.find((k) => k.playerId === p.id);
                const refusedOffer = privateState?.sentRecruitments.find(
                  (o) => o.toPlayerId === p.id && o.status === 'refused'
                );
                return (
                  <div key={p.id} className="p-2.5 rounded-xl bg-[#182235] border border-white/10 space-y-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CharacterAvatar characterId={p.characterId} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#f3efe6] truncate">{p.name}</div>
                        <div className="text-[11px] text-[#9fb0c7]">
                          {p.status === 'eliminated'
                            ? 'Removed'
                            : ROOM_BY_ID[p.currentRoom]?.name ?? 'Blackwood Estate'}
                          {known && (
                            <span
                              className={
                                known.faction === 'resistance'
                                  ? 'text-[#ff7d93]'
                                  : known.faction === 'independent'
                                    ? 'text-[#55d6b0]'
                                    : 'text-[#f0be62]'
                              }
                            >
                              {' '}
                              · {known.faction.toUpperCase()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {p.status === 'active' && (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          onClick={() => {
                            setDmTargetId(p.id);
                            setChannel('private');
                            setActiveDrawer('comms');
                          }}
                          className="px-2.5 py-1 text-xs border border-white/20 text-[#e4e9f0] rounded-lg"
                        >
                          Negotiate
                        </button>
                        <button
                          onClick={() => onConfess(p.id)}
                          className="px-2.5 py-1 text-xs border border-white/15 text-[#9fb0c7] rounded-lg"
                        >
                          Disclose Role
                        </button>
                        {isResistance && known?.faction === 'independent' && !refusedOffer && (
                          <button
                            onClick={() => onInviteRecruit(p.id, recruitNote)}
                            className="px-2.5 py-1 text-xs bg-[#8f283a] text-[#f3efe6] font-semibold rounded-lg"
                          >
                            Recruit
                          </button>
                        )}
                        {isResistance &&
                          refusedOffer &&
                          (privateState?.resistanceEliminationCharges ?? 0) > 0 && (
                            <button
                              onClick={() => onEliminateRefuser(p.id)}
                              className="px-2.5 py-1 text-xs bg-[#611725] border border-[#ff7d93] text-[#f3efe6] rounded-lg"
                            >
                              Silence Refuser
                            </button>
                          )}
                        {isCircle && (
                          <button
                            onClick={() => onInitiateCapture(p.id)}
                            className="px-2.5 py-1 text-xs border border-[#f0be62]/60 text-[#f0be62] rounded-lg"
                          >
                            Detain Suspect
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Touch / Mobile Virtual Controls */}
      {isTouchLayout && (
        <>
          <div className="absolute bottom-4 left-4 pointer-events-auto flex flex-col gap-2">
            {/* Compact Mobile Weapon Strip */}
            <div className="flex items-center gap-1 bg-[#0e1522]/90 border border-[#e0be76]/35 rounded-lg p-1">
              {WEAPON_ORDER.map((wid) => {
                const spec = WEAPON_SPECS[wid];
                const active = combatState.weapon === wid;
                return (
                  <button
                    key={wid}
                    onClick={() => onSelectWeapon(wid)}
                    className={`px-2 py-1 rounded text-[10px] font-semibold ${
                      active ? 'bg-[#c9a255] text-[#0c0c0f]' : 'text-[#c8d1e0]'
                    }`}
                  >
                    {spec.shortLabel}
                  </button>
                );
              })}
            </div>
            <MobileJoystick onMove={handleJoystickMove} size={joystickSize} />
          </div>

          <div className="absolute bottom-4 right-4 pointer-events-auto flex flex-col items-end gap-2">
            <div className="flex items-center gap-1.5">
              {!soloMode && (
                <button
                  onClick={() => setActiveDrawer(activeDrawer === 'comms' ? 'none' : 'comms')}
                  className="w-10 h-10 rounded-full flex items-center justify-center bg-[#0e1522]/90 border border-[#e0be76]/45 text-[#f3efe6]"
                  aria-label="Chat"
                >
                  <MessageSquare size={15} />
                </button>
              )}
              {soloMode && (
                <button
                  onClick={() => setActiveDrawer(activeDrawer === 'tour' ? 'none' : 'tour')}
                  className="w-10 h-10 rounded-full flex items-center justify-center bg-[#0e1522]/90 border border-[#e0be76]/45 text-[#f3efe6]"
                  aria-label="Tour"
                >
                  <Compass size={15} />
                </button>
              )}
              {showMissionsTab && (
                <button
                  onClick={() => setActiveDrawer(activeDrawer === 'missions' ? 'none' : 'missions')}
                  className="w-10 h-10 rounded-full flex items-center justify-center bg-[#0e1522]/90 border border-[#e0be76]/45 text-[#f3efe6]"
                  aria-label="Contracts"
                >
                  <ClipboardList size={15} />
                </button>
              )}
              {room && (
                <button
                  onClick={() => onCallMeeting('Urgent Council vote convened inside Blackwood Manor.')}
                  className="w-10 h-10 rounded-full flex items-center justify-center bg-[#5e2230]/92 border border-[#f28597]/75 text-white"
                  aria-label="Call Meeting"
                >
                  <Gavel size={15} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={onToggleCrouch}
                className={`px-2.5 h-9 rounded-full text-[10px] font-bold border ${
                  combatState.isCrouching
                    ? 'bg-[#c9a255] border-[#f0be62] text-[#0c0c0f]'
                    : 'bg-[#0e1522]/90 border-white/25 text-[#d4cfc4]'
                }`}
              >
                Crouch
              </button>
              <button
                onClick={onToggleAim}
                className={`w-11 h-11 rounded-full flex items-center justify-center border-2 ${
                  combatState.isAiming
                    ? 'bg-[#55d6b0] border-white text-[#081b18]'
                    : 'bg-[#0e1522]/90 border-[#e0be76]/55 text-[#e0be76]'
                }`}
                aria-label="Aim"
              >
                <Crosshair size={18} />
              </button>
              <button
                onClick={onFire}
                className="w-14 h-14 rounded-full flex flex-col items-center justify-center border-2 bg-[#a8394c] border-[#ff8da1] text-white"
                aria-label="Fire"
              >
                <span className="text-[11px] font-bold">
                  {combatState.weapon === 'blade' || combatState.weapon === 'unarmed' ? 'STRIKE' : 'FIRE'}
                </span>
                {ammoSlot && <span className="text-[9px] font-mono">{ammoSlot.mag}</span>}
              </button>
              {(combatState.weapon === 'pistol' || combatState.weapon === 'smg') && (
                <button
                  onClick={onReload}
                  className="w-10 h-10 rounded-full flex items-center justify-center bg-[#0e1522]/90 border border-white/25 text-[#f0be62]"
                  aria-label="Reload"
                >
                  <RotateCcw size={15} />
                </button>
              )}
            </div>

            <div className="flex items-end gap-2">
              <button
                onClick={toggleSprint}
                className={`w-11 h-11 rounded-full flex flex-col items-center justify-center border-2 ${
                  sprintActive
                    ? 'bg-[#3ef0c7] border-[#d6fff5] text-[#081b18]'
                    : 'bg-[#0e1522]/88 border-[#4ef5ce]/55 text-[#8cf5dc]'
                }`}
                aria-label="Toggle Sprint"
              >
                <Zap size={16} />
                <span className="text-[9px] font-bold">{sprintActive ? 'Run' : 'Walk'}</span>
              </button>
              <button
                onTouchStart={nearbyMission ? onInteractStart : undefined}
                onTouchEnd={nearbyMission ? onInteractEnd : undefined}
                onClick={nearbyMission ? undefined : handlePrimaryClick}
                disabled={!nearby}
                className={`w-14 h-14 rounded-full flex flex-col items-center justify-center border-2 ${
                  nearby
                    ? 'bg-[#f0be62] border-[#fff4d4] text-[#111722]'
                    : 'bg-[#0e1522]/82 border-[#e0be76]/35 text-[#8b98aa]'
                }`}
                aria-label={primaryLabel}
              >
                <PrimaryIcon size={20} />
                <span className="text-[9px] font-bold">{primaryLabel}</span>
              </button>
            </div>
          </div>
        </>
      )}

      {/* Elevator Floor Selector Modal (B1 / F1 / F2) */}
      {elevatorShaft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 pointer-events-auto"
          onClick={() => setElevatorShaft(null)}
        >
          <div
            className="w-full max-w-xs bg-[#0e1522] border border-[#e0be76]/55 rounded-2xl p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <div>
                <h3 className="font-display text-base text-[#f0be62]">
                  {elevatorShaft === 'elevator_west' ? 'West Private Lift' : 'East Private Lift'}
                </h3>
                <p className="text-[11px] text-[#9fb0c7]">Select destination floor</p>
              </div>
              <button
                onClick={() => setElevatorShaft(null)}
                className="p-1 text-[#9fb0c7] hover:text-white"
                aria-label="Close elevator panel"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-2">
              {([1, 0, -1] as FloorIndex[]).map((fl) => {
                const code = fl === -1 ? 'B1' : fl === 1 ? 'F2' : 'F1';
                const active = fl === currentFloor;
                return (
                  <button
                    key={code}
                    onClick={() => {
                      onRideElevator(elevatorShaft, fl);
                      setElevatorShaft(null);
                    }}
                    className={`w-full px-4 py-3 rounded-xl border text-left flex items-center justify-between transition-colors ${
                      active
                        ? 'bg-[#c9a255]/20 border-[#f0be62] text-[#fff2cc]'
                        : 'bg-[#162033] border-white/15 text-[#dce3ee] hover:border-[#e0be76]'
                    }`}
                  >
                    <span className="font-mono font-bold text-sm text-[#f0be62]">{code}</span>
                    <span className="text-xs text-[#c8d1e0]">
                      {FLOOR_LABELS[fl].split('·')[1]?.trim() ?? FLOOR_LABELS[fl]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
