import {
  CheckCircle2,
  Compass,
  Crosshair,
  Flashlight,
  FlashlightOff,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { FLOOR_LABELS, type FloorIndex } from '../../shared/campaignMansion';
import { type DialogueChoice, TOP_10_MISSIONS } from '../../shared/campaignMissions';
import { CHARACTER_BY_ID } from '../../shared/characters';
import type { WeaponId } from '../../shared/types';
import { WEAPON_ORDER, WEAPON_SPECS } from '../../shared/weapons';
import type { CampaignHudSnapshot } from '../game/campaignEngine';

interface CampaignHUDProps {
  snap: CampaignHudSnapshot;
  muted: boolean;
  banner: { title: string; subtitle: string } | null;
  onToggleMute: () => void;
  onOpenSettings: () => void;
  onPause: () => void;
  onSkipCinematic: () => void;
  onInteract: () => void;
  onChooseDialogue: (choice?: DialogueChoice) => void;
  onRideElevator: (shaftId: 'elevator_west' | 'elevator_east', targetFloor: FloorIndex) => void;
  onSelectMission: (missionIndex: number) => void;
  onRetryMission: () => void;
  onReturnTitle: () => void;
  onSelectWeapon: (weapon: WeaponId) => void;
  onReload: () => void;
  onToggleFlashlight: () => void;
  onToggleAim: () => void;
  onToggleCrouch: () => void;
  onSetBlocking: (blocking: boolean) => void;
  onFire: () => void;
  onJump: () => void;
  onMobileMove: (x: number, y: number, sprint: boolean) => void;
}

const ATMOSPHERE_LABELS: Record<string, string> = {
  gala_gold: 'Gala Gold',
  warm_suite: 'Warm Suite',
  pool_aqua: 'Pool Aqua',
  cinema_noir: 'Cinema Noir',
  lab_blue: 'Cold Lab',
  blackout: 'Blackout',
  red_alert: 'Red Alert',
  climax_storm: 'Climax Storm',
};

const EMOTION_COLORS: Record<string, string> = {
  calm: 'text-[#d4cfc4] border-white/20',
  smirk: 'text-[#f0be62] border-[#c9a255]/50',
  angry: 'text-[#ff7b89] border-[#e11d48]/50',
  shocked: 'text-[#7dd3fc] border-[#38bdf8]/50',
  determined: 'text-[#f6d388] border-[#d9a441]/55',
};

export function CampaignHUD({
  snap,
  muted,
  banner,
  onToggleMute,
  onOpenSettings,
  onPause,
  onSkipCinematic,
  onInteract,
  onChooseDialogue,
  onRideElevator,
  onSelectMission,
  onRetryMission,
  onReturnTitle,
  onSelectWeapon,
  onReload,
  onToggleFlashlight,
  onToggleAim,
  onToggleCrouch,
  onSetBlocking,
  onFire,
  onJump,
  onMobileMove,
}: CampaignHUDProps) {
  const [missionSelectOpen, setMissionSelectOpen] = useState(false);
  const [elevatorModalShaft, setElevatorModalShaft] = useState<'elevator_west' | 'elevator_east' | null>(null);

  const weaponSpec = WEAPON_SPECS[snap.weapon];
  const isRanged = snap.weapon === 'pistol' || snap.weapon === 'smg';
  const hpPct = Math.max(0, Math.min(100, (snap.playerHp / snap.playerMaxHp) * 100));
  const armorPct = Math.max(0, Math.min(100, (snap.playerArmor / 80) * 100));

  const speakerProfile = snap.activeDialogue ? CHARACTER_BY_ID[snap.activeDialogue.line.speakerId] : undefined;
  const isElevatorPrompt = snap.nearbyPrompt?.kind === 'elevator';

  const handlePrimaryInteract = () => {
    if (isElevatorPrompt && snap.nearbyPrompt?.shaftId) {
      setElevatorModalShaft(snap.nearbyPrompt.shaftId);
      onInteract();
    } else {
      onInteract();
    }
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none select-none font-sans">
      {/* Damage vignette */}
      {snap.damageFlash > 0.02 && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-75"
          style={{
            opacity: Math.min(0.65, snap.damageFlash * 0.65),
            background: 'radial-gradient(circle at center, transparent 48%, rgba(200, 24, 48, 0.85) 100%)',
          }}
        />
      )}

      {/* Low-power blackout vignette when flashlight off */}
      {snap.lightingPreset === 'blackout' && !snap.flashlightOn && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            background: 'radial-gradient(circle at center, transparent 22%, rgba(2, 4, 10, 0.82) 100%)',
          }}
        />
      )}

      {/* Cinematic Letterbox Intro */}
      {snap.cinematicActive && (
        <div className="fixed inset-0 z-40 flex flex-col justify-between bg-gradient-to-b from-black/80 via-transparent to-black/85 pointer-events-auto">
          <div className="flex items-center justify-between px-6 sm:px-10 pt-6">
            <span className="text-xs tracking-[0.28em] uppercase text-[#e0be76]">Blackwood Manor · Story Campaign</span>
            <button
              onClick={onSkipCinematic}
              className="px-4 py-2 text-xs font-medium bg-[#121318]/90 border border-[#c9a255]/55 hover:border-[#f0be62] text-[#f3efe6] rounded-lg transition-colors"
            >
              Skip Intro
            </button>
          </div>
          <div className="text-center max-w-2xl mx-auto px-6 pb-12 sm:pb-16">
            <div className="text-xs tracking-[0.32em] uppercase text-[#e0be76] mb-2">
              {ATMOSPHERE_LABELS[snap.missionAtmosphere] ?? snap.missionAtmosphere}
            </div>
            <h2 className="font-display text-3xl sm:text-5xl tracking-[0.16em] text-[#f6eedb] drop-shadow-lg">
              {snap.cinematicTitle}
            </h2>
            <p className="text-sm sm:text-base text-[#dcd7cc] mt-3 leading-relaxed">
              {snap.cinematicSubtitle}
            </p>
          </div>
        </div>
      )}

      {/* Main Active Gameplay HUD */}
      {!snap.cinematicActive && (
        <>
          {/* TOP BAR: Location + Mission (Left), Boss Bar (Center), Actions (Right) */}
          <div className="flex items-start justify-between gap-3 p-3.5 sm:p-5">
            {/* Top-left: Floor, Room, Mission Tracker */}
            <div className="flex flex-col gap-2 max-w-[330px] sm:max-w-sm">
              <div className="flex items-center gap-2.5 bg-[#0e1016]/86 border border-[#c9a255]/35 rounded-lg px-3 py-2 backdrop-blur-md">
                <div className="w-9 h-9 rounded bg-[#c9a255]/18 border border-[#c9a255]/60 flex items-center justify-center font-display font-bold text-sm text-[#f0be62] shrink-0">
                  {snap.floorCode}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#f6eedb] truncate">{snap.roomName}</div>
                  <div className="text-[11px] text-[#a9a49b] truncate">{snap.roomSubtitle}</div>
                </div>
              </div>

              <div className="bg-[#0e1016]/86 border border-white/12 rounded-lg px-3.5 py-2.5 backdrop-blur-md space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px] tracking-[0.16em] uppercase text-[#e0be76]">
                  <span className="truncate">{snap.missionTitle}</span>
                  <span className="text-[#a9a49b] shrink-0">
                    {snap.stepIndex + 1}/{snap.totalSteps}
                  </span>
                </div>
                <div className="text-xs sm:text-sm font-semibold text-[#f6eedb] leading-snug">
                  {snap.stepTitle}
                </div>
                <div className="text-[11px] sm:text-xs text-[#cbc5b8] leading-snug">
                  {snap.stepInstruction}
                </div>
                <div className="flex items-center gap-3 pt-1 text-[11px] text-[#d4cfc4]">
                  {snap.stepKind === 'combat' && snap.remainingHostiles > 0 && (
                    <span className="text-[#ff8594] font-semibold">
                      {snap.remainingHostiles} hostile{snap.remainingHostiles === 1 ? '' : 's'} left
                    </span>
                  )}
                  {snap.objectiveDistance !== null && (
                    <span className="inline-flex items-center gap-1 text-[#e0be76]">
                      <Compass
                        size={12}
                        style={{ transform: `rotate(${snap.objectiveDirectionDeg ?? 0}deg)` }}
                      />
                      {snap.objectiveDistance}m
                      {snap.objectiveFloor !== snap.floor && (
                        <span className="text-[#7dd3fc] ml-0.5">
                          ({snap.objectiveFloor === -1 ? 'B1' : snap.objectiveFloor === 1 ? 'F2' : 'F1'})
                        </span>
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Top-center: Boss Health Bar */}
            {snap.activeBoss && (
              <div className="hidden md:flex flex-col items-center w-full max-w-md pt-1">
                <div className="flex items-center justify-between w-full px-1 mb-1">
                  <span className="font-display text-sm tracking-[0.18em] text-[#f6eedb] uppercase">
                    {snap.activeBoss.name}
                  </span>
                  <span className="text-[11px] tracking-[0.2em] uppercase text-[#f0be62]">
                    Phase {snap.activeBoss.phase}
                  </span>
                </div>
                <div className="w-full h-3 bg-[#0e1016]/92 border border-[#c9a255]/55 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      snap.activeBoss.phase === 2
                        ? 'bg-gradient-to-r from-[#b91c1c] to-[#f43f5e]'
                        : 'bg-gradient-to-r from-[#b45309] to-[#f59e0b]'
                    }`}
                    style={{ width: `${Math.max(2, (snap.activeBoss.hp / snap.activeBoss.maxHp) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Top-right: Utility Controls */}
            <div className="flex items-center gap-2 pointer-events-auto">
              <button
                onClick={() => setMissionSelectOpen(true)}
                className="px-3 py-2 bg-[#0e1016]/88 border border-[#c9a255]/40 hover:border-[#f0be62] rounded-lg text-xs font-medium text-[#f3efe6] flex items-center gap-1.5 backdrop-blur-md transition-colors"
                aria-label="Mission Select"
              >
                <ListChecks size={15} className="text-[#e0be76]" />
                <span className="hidden sm:inline">Missions</span>
              </button>
              <button
                onClick={onToggleMute}
                className="p-2 bg-[#0e1016]/88 border border-white/15 hover:border-[#c9a255]/60 rounded-lg text-[#f3efe6] backdrop-blur-md transition-colors"
                aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
              >
                {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
              <button
                onClick={onOpenSettings}
                className="p-2 bg-[#0e1016]/88 border border-white/15 hover:border-[#c9a255]/60 rounded-lg text-[#f3efe6] backdrop-blur-md transition-colors"
                aria-label="Settings"
              >
                <Settings size={16} />
              </button>
              <button
                onClick={onPause}
                className="p-2 bg-[#0e1016]/88 border border-white/15 hover:border-[#c9a255]/60 rounded-lg text-[#f3efe6] backdrop-blur-md transition-colors"
                aria-label="Pause"
              >
                <Pause size={16} />
              </button>
            </div>
          </div>

          {/* Mobile Boss Bar */}
          {snap.activeBoss && (
            <div className="md:hidden px-4 -mt-1">
              <div className="bg-[#0e1016]/88 border border-[#c9a255]/45 rounded-lg p-2">
                <div className="flex justify-between text-[11px] text-[#f0be62] uppercase tracking-wider mb-1">
                  <span className="truncate">{snap.activeBoss.name}</span>
                  <span>P{snap.activeBoss.phase}</span>
                </div>
                <div className="w-full h-2 bg-black/60 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#b91c1c] to-[#f59e0b]"
                    style={{ width: `${Math.max(2, (snap.activeBoss.hp / snap.activeBoss.maxHp) * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Subtle Mission Transition Banner */}
          {banner && (
            <div className="fixed top-20 left-1/2 -translate-x-1/2 text-center pointer-events-none px-4">
              <div className="bg-[#0e1016]/90 border border-[#c9a255]/45 rounded-lg px-5 py-2.5 backdrop-blur-md shadow-2xl">
                <div className="font-display text-sm tracking-[0.2em] text-[#f0be62]">{banner.title}</div>
                <div className="text-xs text-[#d4cfc4] mt-0.5">{banner.subtitle}</div>
              </div>
            </div>
          )}

          {/* CENTER: Dynamic Crosshair & Hit Marker & Callouts */}
          {!snap.activeDialogue && !snap.playerDead && !snap.campaignComplete && (
            <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
              <div className="relative">
                <Crosshair
                  size={snap.isAiming ? 22 : 16}
                  strokeWidth={snap.isAiming ? 2 : 1.5}
                  className={
                    snap.isAiming ? 'text-[#f0be62]/90' : 'text-white/40'
                  }
                />
                {snap.hitMarkerKind !== 'none' && (
                  <div
                    className={`absolute -inset-2 border-2 rotate-45 rounded-sm ${
                      snap.hitMarkerKind === 'parry'
                        ? 'border-[#38bdf8]'
                        : snap.hitMarkerKind === 'headshot'
                          ? 'border-[#fbbf24]'
                          : 'border-white'
                    }`}
                  />
                )}
              </div>
            </div>
          )}

          {/* Floating Combat Callout */}
          {snap.latestCallout && !snap.activeDialogue && (
            <div className="fixed top-[36%] left-1/2 -translate-x-1/2 pointer-events-none">
              <div
                className={`px-3.5 py-1 rounded bg-[#0e1016]/85 border font-display text-xs tracking-[0.2em] uppercase shadow-xl ${
                  snap.latestCallout.tone === 'cyan'
                    ? 'border-[#38bdf8]/60 text-[#7dd3fc]'
                    : snap.latestCallout.tone === 'crimson'
                      ? 'border-[#f43f5e]/60 text-[#ff8594]'
                      : snap.latestCallout.tone === 'emerald'
                        ? 'border-[#34d399]/60 text-[#6ee7b7]'
                        : 'border-[#c9a255]/60 text-[#f0be62]'
                }`}
              >
                {snap.latestCallout.text}
              </div>
            </div>
          )}

          {/* BOTTOM-CENTER: Contextual Interact / Elevator Prompt */}
          {snap.nearbyPrompt && !snap.activeDialogue && !snap.playerDead && !snap.campaignComplete && (
            <div className="fixed bottom-24 sm:bottom-20 left-1/2 -translate-x-1/2 pointer-events-auto">
              <button
                onClick={handlePrimaryInteract}
                className="flex items-center gap-3 px-4 py-2.5 bg-[#0e1016]/94 border border-[#c9a255]/70 hover:border-[#f0be62] rounded-lg shadow-2xl backdrop-blur-md transition-colors"
              >
                <span className="w-7 h-7 rounded bg-[#c9a255] text-[#0c0c0f] font-bold text-xs flex items-center justify-center">
                  E
                </span>
                <div className="text-left">
                  <div className="text-xs sm:text-sm font-semibold text-[#f6eedb]">
                    {snap.nearbyPrompt.label}
                  </div>
                  <div className="text-[11px] text-[#e0be76]">{snap.nearbyPrompt.hint}</div>
                </div>
              </button>
            </div>
          )}

          {/* BOTTOM BAR: Controls hint / Flashlight (Left) & Combat Vitals / Weapons (Right) */}
          <div className="fixed bottom-0 inset-x-0 flex items-end justify-between gap-3 p-3.5 sm:p-5">
            {/* Bottom-left: Desktop Controls & Quick Actions */}
            <div className="hidden lg:flex flex-col gap-1.5">
              <div className="flex items-center gap-2 pointer-events-auto">
                <button
                  onClick={onToggleFlashlight}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 backdrop-blur-md transition-colors ${
                    snap.flashlightOn
                      ? 'bg-[#c9a255]/25 border-[#e0be76] text-[#f6eedb]'
                      : 'bg-[#0e1016]/86 border-white/15 text-[#b5b0a6] hover:border-white/35'
                  }`}
                >
                  {snap.flashlightOn ? <Flashlight size={13} /> : <FlashlightOff size={13} />}
                  Light [L]
                </button>
                <button
                  onClick={() => onSetBlocking(!snap.isBlocking)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 backdrop-blur-md transition-colors ${
                    snap.isBlocking
                      ? 'bg-[#38bdf8]/25 border-[#38bdf8] text-[#e0f2fe]'
                      : 'bg-[#0e1016]/86 border-white/15 text-[#b5b0a6] hover:border-white/35'
                  }`}
                >
                  <Shield size={13} />
                  Parry [B]
                </button>
                {snap.parryCounterReady && (
                  <span className="px-2 py-1 rounded bg-[#38bdf8]/25 border border-[#38bdf8]/60 text-[11px] font-semibold text-[#7dd3fc] flex items-center gap-1">
                    <Sparkles size={12} /> Counter ×2 Ready
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[#a9a49b] bg-[#0e1016]/72 border border-white/10 rounded px-2.5 py-1 backdrop-blur-sm">
                WASD Move · Shift Sprint · Space Jump · F/RMB Aim · LMB Strike/Fire · 1–4 Weapons · E Interact
              </div>
            </div>

            {/* Mobile Touch Controls */}
            <div className="flex lg:hidden items-center gap-2 pointer-events-auto">
              <div className="grid grid-cols-3 gap-1">
                <div />
                <button
                  onPointerDown={() => onMobileMove(0, -1, false)}
                  onPointerUp={() => onMobileMove(0, 0, false)}
                  onPointerLeave={() => onMobileMove(0, 0, false)}
                  className="w-10 h-10 bg-[#0e1016]/85 border border-white/20 rounded text-xs"
                  aria-label="Move Forward"
                >
                  W
                </button>
                <div />
                <button
                  onPointerDown={() => onMobileMove(-1, 0, false)}
                  onPointerUp={() => onMobileMove(0, 0, false)}
                  onPointerLeave={() => onMobileMove(0, 0, false)}
                  className="w-10 h-10 bg-[#0e1016]/85 border border-white/20 rounded text-xs"
                  aria-label="Move Left"
                >
                  A
                </button>
                <button
                  onPointerDown={() => onMobileMove(0, 1, false)}
                  onPointerUp={() => onMobileMove(0, 0, false)}
                  onPointerLeave={() => onMobileMove(0, 0, false)}
                  className="w-10 h-10 bg-[#0e1016]/85 border border-white/20 rounded text-xs"
                  aria-label="Move Back"
                >
                  S
                </button>
                <button
                  onPointerDown={() => onMobileMove(1, 0, false)}
                  onPointerUp={() => onMobileMove(0, 0, false)}
                  onPointerLeave={() => onMobileMove(0, 0, false)}
                  className="w-10 h-10 bg-[#0e1016]/85 border border-white/20 rounded text-xs"
                  aria-label="Move Right"
                >
                  D
                </button>
              </div>
              <div className="flex flex-col gap-1.5">
                <button
                  onClick={onFire}
                  className="px-3 py-2 bg-[#c9a255] text-[#0c0c0f] font-bold text-xs rounded"
                >
                  ATK
                </button>
                <div className="flex gap-1">
                  <button
                    onClick={onJump}
                    className="px-2 py-1.5 bg-[#0e1016]/85 border border-white/20 text-[11px] rounded"
                  >
                    JMP
                  </button>
                  <button
                    onClick={onToggleFlashlight}
                    className="px-2 py-1.5 bg-[#0e1016]/85 border border-white/20 text-[11px] rounded"
                    aria-label="Toggle Flashlight"
                  >
                    {snap.flashlightOn ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            </div>

            {/* Bottom-right: Vitals, Active Weapon & 1-4 Slots */}
            <div className="flex flex-col items-end gap-2 ml-auto pointer-events-auto">
              {/* Vitals */}
              <div className="w-48 sm:w-56 bg-[#0e1016]/88 border border-white/12 rounded-lg p-2.5 backdrop-blur-md space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#f3efe6] font-medium">HP {snap.playerHp}</span>
                  <span className="text-[#7dd3fc] font-medium">ARM {snap.playerArmor}</span>
                </div>
                <div className="w-full h-2 bg-black/60 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#b91c1c] via-[#e11d48] to-[#f43f5e] transition-all duration-150"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
                <div className="w-full h-1.5 bg-black/60 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#0284c7] to-[#38bdf8] transition-all duration-150"
                    style={{ width: `${armorPct}%` }}
                  />
                </div>
              </div>

              {/* Active Weapon + Ammo */}
              <div className="flex items-center gap-2 bg-[#0e1016]/88 border border-[#c9a255]/35 rounded-lg px-3 py-2 backdrop-blur-md">
                <div className="text-right pr-2 border-r border-white/12">
                  <div className="text-xs font-semibold text-[#f6eedb]">{weaponSpec.shortLabel}</div>
                  <div className="text-[11px] text-[#e0be76]">
                    {isRanged
                      ? snap.isReloading
                        ? 'Reloading...'
                        : `${snap.ammoMag} / ${snap.ammoReserve}`
                      : `Combo ${Math.max(1, snap.comboStep)}/3`}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {WEAPON_ORDER.map((wId, idx) => {
                    const active = snap.weapon === wId;
                    return (
                      <button
                        key={wId}
                        onClick={() => onSelectWeapon(wId)}
                        className={`w-7 h-7 rounded text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#c9a255] text-[#0c0c0f]'
                            : 'bg-white/8 text-[#c9c3b8] hover:bg-white/18'
                        }`}
                        title={WEAPON_SPECS[wId].name}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
                {isRanged && (
                  <button
                    onClick={onReload}
                    className="px-2 py-1 rounded text-[11px] border border-white/15 hover:border-[#c9a255]/60 text-[#d4cfc4]"
                  >
                    R
                  </button>
                )}
                <button
                  onClick={onToggleAim}
                  className={`hidden sm:inline-flex px-2 py-1 rounded text-[11px] border transition-colors ${
                    snap.isAiming
                      ? 'border-[#e0be62] bg-[#c9a255]/25 text-[#f6eedb]'
                      : 'border-white/15 text-[#c9c3b8]'
                  }`}
                >
                  ADS
                </button>
                <button
                  onClick={onToggleCrouch}
                  className={`hidden sm:inline-flex px-2 py-1 rounded text-[11px] border transition-colors ${
                    snap.isCrouching
                      ? 'border-[#e0be62] bg-[#c9a255]/25 text-[#f6eedb]'
                      : 'border-white/15 text-[#c9c3b8]'
                  }`}
                >
                  V
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* CINEMATIC DIALOGUE OVERLAY */}
      {snap.activeDialogue && (
        <div className="fixed inset-x-0 bottom-0 z-40 p-4 sm:p-8 flex justify-center pointer-events-auto bg-gradient-to-t from-black/85 via-black/40 to-transparent">
          <div className="w-full max-w-3xl bg-[#0f1118]/96 border border-[#c9a255]/55 rounded-xl p-5 sm:p-6 shadow-2xl backdrop-blur-lg space-y-4">
            <div className="flex items-start gap-4">
              {/* Character monogram portrait */}
              <div
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl border border-[#c9a255]/55 flex items-center justify-center font-display text-lg font-bold text-[#f6eedb] shrink-0"
                style={{
                  background: speakerProfile
                    ? `linear-gradient(135deg, ${speakerProfile.appearance.portraitGradient[0]}, ${speakerProfile.appearance.portraitGradient[1]})`
                    : 'linear-gradient(135deg, #27221d, #0f1118)',
                }}
              >
                {speakerProfile?.appearance.monogram ?? snap.activeDialogue.line.speakerName.slice(0, 2).toUpperCase()}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center flex-wrap gap-2">
                  <span className="font-display text-base sm:text-lg tracking-wider text-[#f0be62]">
                    {snap.activeDialogue.line.speakerName}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] rounded border ${
                      EMOTION_COLORS[snap.activeDialogue.line.emotion] ?? EMOTION_COLORS.calm
                    }`}
                  >
                    {snap.activeDialogue.line.emotion}
                  </span>
                  <span className="ml-auto text-[11px] text-[#9b968d]">
                    {snap.activeDialogue.lineIndex + 1}/{snap.activeDialogue.totalLines}
                  </span>
                </div>
                <p className="text-sm sm:text-base text-[#f3efe6] leading-relaxed">
                  “{snap.activeDialogue.line.text}”
                </p>
              </div>
            </div>

            {snap.activeDialogue.line.choices && !snap.activeDialogue.showingReply ? (
              <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
                {snap.activeDialogue.line.choices.map((ch) => (
                  <button
                    key={ch.id}
                    onClick={() => onChooseDialogue(ch)}
                    className="text-left px-4 py-3 rounded-lg bg-[#171a24] border border-[#c9a255]/45 hover:border-[#f0be62] hover:bg-[#c9a255]/15 text-xs sm:text-sm text-[#f6eedb] transition-colors"
                  >
                    {ch.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex justify-end">
                <button
                  onClick={() => onChooseDialogue()}
                  className="px-5 py-2.5 bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] font-semibold text-xs sm:text-sm rounded-lg flex items-center gap-2 transition-colors"
                >
                  Continue <Play size={13} fill="currentColor" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ELEVATOR FLOOR SELECTOR MODAL */}
      {elevatorModalShaft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4 pointer-events-auto">
          <div className="w-full max-w-sm bg-[#101219] border border-[#c9a255]/55 rounded-xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-xl text-[#f0be62]">Private Elevator</h3>
                <p className="text-xs text-[#a9a49b]">Select destination level</p>
              </div>
              <button
                onClick={() => setElevatorModalShaft(null)}
                className="p-1.5 text-[#a9a49b] hover:text-white"
                aria-label="Close Elevator Panel"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-2.5">
              {([1, 0, -1] as FloorIndex[]).map((fl) => {
                const isHere = snap.floor === fl;
                const code = fl === -1 ? 'B1' : fl === 1 ? 'F2' : 'F1';
                return (
                  <button
                    key={fl}
                    onClick={() => {
                      onRideElevator(elevatorModalShaft, fl);
                      setElevatorModalShaft(null);
                    }}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg border text-left transition-colors ${
                      isHere
                        ? 'bg-[#c9a255]/20 border-[#e0be62] text-[#f6eedb]'
                        : 'bg-[#171a24] border-white/15 hover:border-[#c9a255]/60 text-[#d4cfc4]'
                    }`}
                  >
                    <span className="w-9 h-9 rounded bg-[#0c0d12] border border-[#c9a255]/50 flex items-center justify-center font-display font-bold text-[#f0be62]">
                      {code}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">{FLOOR_LABELS[fl]}</div>
                      <div className="text-[11px] text-[#9b968d]">
                        {isHere ? 'Current floor' : 'Click to travel'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ALL 10 MISSIONS SELECT MODAL */}
      {missionSelectOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 pointer-events-auto">
          <div className="w-full max-w-4xl max-h-[88dvh] flex flex-col bg-[#0f1118] border border-[#c9a255]/50 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
              <div>
                <h2 className="font-display text-2xl text-[#f0be62] tracking-wider">Top 10 Mansion Missions</h2>
                <p className="text-xs text-[#a9a49b]">
                  Jump directly to any chapter inside Blackwood Manor ({snap.completedMissionIds.length}/10 completed)
                </p>
              </div>
              <button
                onClick={() => setMissionSelectOpen(false)}
                className="p-2 text-[#a9a49b] hover:text-white rounded-lg"
                aria-label="Close Mission Select"
              >
                <X size={20} />
              </button>
            </div>
            <div className="overflow-y-auto p-5 grid sm:grid-cols-2 gap-3">
              {TOP_10_MISSIONS.map((m, idx) => {
                const completed = snap.completedMissionIds.includes(m.id);
                const current = snap.missionIndex === idx;
                return (
                  <button
                    key={m.id}
                    onClick={() => {
                      onSelectMission(idx);
                      setMissionSelectOpen(false);
                    }}
                    className={`text-left p-4 rounded-xl border transition-colors flex flex-col gap-1.5 ${
                      current
                        ? 'bg-[#c9a255]/18 border-[#e0be62]'
                        : 'bg-[#151822] border-white/12 hover:border-[#c9a255]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm tracking-wide text-[#f6eedb]">{m.title}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] uppercase tracking-wider text-[#e0be76]">
                          {ATMOSPHERE_LABELS[m.atmosphere] ?? m.atmosphere}
                        </span>
                        {completed && <CheckCircle2 size={14} className="text-[#34d399]" />}
                      </div>
                    </div>
                    <div className="text-xs font-medium text-[#cbc5b8]">{m.subtitle}</div>
                    <p className="text-[11px] text-[#9b968d] leading-snug">{m.summary}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MISSION FAILED OVERLAY */}
      {snap.playerDead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 pointer-events-auto">
          <div className="w-full max-w-sm bg-[#101219] border border-[#e11d48]/55 rounded-xl p-7 text-center space-y-4 shadow-2xl">
            <h2 className="font-display text-3xl text-[#ff7b89] tracking-widest">Downed</h2>
            <p className="text-sm text-[#d4cfc4]">
              Fallen during <span className="text-[#f0be62]">{snap.missionTitle}</span>.
            </p>
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                onClick={onRetryMission}
                className="w-full py-3 bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors"
              >
                <RotateCcw size={15} /> Retry Mission
              </button>
              <button
                onClick={onReturnTitle}
                className="w-full py-2.5 border border-white/20 hover:border-[#c9a255] text-[#f3efe6] text-sm rounded-lg transition-colors"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CAMPAIGN COMPLETE OVERLAY */}
      {snap.campaignComplete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 pointer-events-auto">
          <div className="w-full max-w-md bg-[#101219] border border-[#c9a255]/65 rounded-xl p-7 text-center space-y-5 shadow-2xl">
            <div className="text-xs tracking-[0.3em] uppercase text-[#e0be76]">Blackwood Manor · Finale</div>
            <h2 className="font-display text-3xl text-[#f6eedb] tracking-wider">The Last Night Complete</h2>
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="bg-[#161923] border border-white/10 rounded-lg p-3">
                <div className="font-display text-xl text-[#f0be62]">{snap.totalDefeated}</div>
                <div className="text-[11px] text-[#a9a49b]">Defeated</div>
              </div>
              <div className="bg-[#161923] border border-white/10 rounded-lg p-3">
                <div className="font-display text-xl text-[#7dd3fc]">{snap.parriesLanded}</div>
                <div className="text-[11px] text-[#a9a49b]">Parries</div>
              </div>
              <div className="bg-[#161923] border border-white/10 rounded-lg p-3">
                <div className="font-display text-xl text-[#6ee7b7]">{snap.objectsShattered}</div>
                <div className="text-[11px] text-[#a9a49b]">Shattered</div>
              </div>
            </div>
            <p className="text-xs text-[#cbc5b8]">
              Final Allegiance:{' '}
              <span className="text-[#f0be62] uppercase font-semibold">
                {snap.chosenAlliance ?? 'Independent'}
              </span>
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => onSelectMission(0)}
                className="w-full py-3 bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] font-semibold text-sm rounded-lg transition-colors"
              >
                Replay Story Campaign
              </button>
              <button
                onClick={onReturnTitle}
                className="w-full py-2.5 border border-white/20 hover:border-[#c9a255] text-[#f3efe6] text-sm rounded-lg transition-colors"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
