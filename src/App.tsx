import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Film, Play, Settings, Shield, Users } from 'lucide-react';
import type { FloorIndex } from '../shared/campaignMansion';
import type {
  ChatChannel,
  ChatMessage,
  Faction,
  NegotiationTopic,
  PrivateKnowledgeState,
  RoomId,
  RoomPublicState,
  ServerMessage,
  WeaponId,
} from '../shared/types';
import { CampaignHUD } from './components/CampaignHUD';
import { CircleEmblem } from './components/CircleEmblem';
import { GameHUD } from './components/GameHUD';
import {
  CaptureModal,
  EliminationOverlay,
  MatchEndScreen,
  MeetingModal,
  RecruitmentModal,
  RoleRevealOverlay,
} from './components/GameModals';
import {
  CharacterDossierModal,
  HowToPlayModal,
  LobbyScreen,
  PlayRoomModal,
  SettingsModal,
} from './components/LobbyModals';
import { AudioEngine } from './game/audioEngine';
import { CampaignEngine, type CampaignHudSnapshot } from './game/campaignEngine';
import {
  type CombatEngineHudState,
  MansionEngine,
  type NearbyPrompt,
} from './game/mansionEngine';
import {
  type SoloMatchState,
  buildSoloPrivateSnapshot,
  buildSoloRoomSnapshot,
  callSoloMeeting,
  castSoloVote,
  completeSoloObjective,
  createSoloMatch,
  equipSoloWeapon,
  fireSoloShot,
  reloadSoloWeapon,
  resumeFromSoloMeeting,
  rideSoloElevator,
  stepSoloMatch,
  switchSoloFaction,
  toggleSoloDoor,
  updatePlayerInSoloMatch,
} from './game/soloSimulation';
import { GameWsClient } from './services/wsClient';

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MansionEngine | null>(null);
  const campaignEngineRef = useRef<CampaignEngine | null>(null);
  const audioRef = useRef<AudioEngine | null>(null);
  const wsRef = useRef<GameWsClient | null>(null);
  const soloRef = useRef<SoloMatchState | null>(null);
  const soloModeRef = useRef(false);
  const selfIdRef = useRef('');

  const [campaignMode, setCampaignMode] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get('campaign') === '1';
    } catch {
      return false;
    }
  });
  const [campaignStartMission, setCampaignStartMission] = useState<number | undefined>(() => {
    try {
      const m = new URLSearchParams(window.location.search).get('mission');
      if (m) {
        const n = parseInt(m, 10);
        if (!Number.isNaN(n) && n >= 1 && n <= 10) return n - 1;
      }
    } catch {
      // ignore
    }
    return undefined;
  });
  const [campaignSnap, setCampaignSnap] = useState<CampaignHudSnapshot | null>(null);
  const [campaignBanner, setCampaignBanner] = useState<{ title: string; subtitle: string } | null>(null);
  const campaignBannerTimerRef = useRef<number | null>(null);

  const [modal, setModal] = useState<'none' | 'play' | 'how' | 'characters' | 'settings' | 'pause'>('none');
  const [soloMode, setSoloMode] = useState(false);
  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [selfId, setSelfId] = useState<string>('');
  const [privateState, setPrivateState] = useState<PrivateKnowledgeState | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [currentRoomId, setCurrentRoomId] = useState<RoomId>('entrance');
  const [playerPose, setPlayerPose] = useState<{ x: number; y: number; z: number; yaw: number }>({
    x: 0,
    y: 0,
    z: 14.8,
    yaw: Math.PI,
  });
  const [nearby, setNearby] = useState<NearbyPrompt | null>(null);
  const [combatState, setCombatState] = useState<CombatEngineHudState>({
    weapon: 'unarmed',
    isAiming: false,
    isCrouching: false,
    isReloading: false,
    stamina: 100,
  });
  const [hitMarker, setHitMarker] = useState<{ headshot: boolean; active: boolean } | null>(null);
  const [missionHoldProgress, setMissionHoldProgress] = useState<number | null>(null);
  const [tourVisitedRooms, setTourVisitedRooms] = useState<RoomId[]>(['entrance']);
  const [tourTargetsHit, setTourTargetsHit] = useState(0);
  const [tourHeadshots, setTourHeadshots] = useState(0);

  const [cinematicCaption, setCinematicCaption] = useState<{ title: string; subtitle: string } | null>(null);
  const [eliminationSeq, setEliminationSeq] = useState<{ playerName: string; reason: string } | null>(null);
  const [toast, setToast] = useState<{ title: string; body: string; level: string } | null>(null);
  const [errorText, setErrorText] = useState('');

  // Settings
  const [muted, setMuted] = useState(false);
  const [masterVol, setMasterVol] = useState(0.7);
  const [musicVol, setMusicVol] = useState(0.45);
  const [sfxVol, setSfxVol] = useState(0.75);
  const [sensitivity, setSensitivity] = useState(1.0);
  const [subtitles, setSubtitles] = useState(true);

  const initialInviteCode = useRef<string>('');
  const toastTimerRef = useRef<number | null>(null);
  const hitMarkerTimerRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);

  soloModeRef.current = soloMode;
  selfIdRef.current = selfId;

  const showToast = useCallback((title: string, body: string, level = 'info') => {
    setToast({ title, body, level });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const flashHitMarker = useCallback((headshot: boolean) => {
    setHitMarker({ headshot, active: true });
    if (hitMarkerTimerRef.current !== null) {
      window.clearTimeout(hitMarkerTimerRef.current);
    }
    hitMarkerTimerRef.current = window.setTimeout(() => setHitMarker(null), 190);
  }, []);

  const syncEngine = useCallback(
    (nextRoom: RoomPublicState, nextSelfId: string, nextPrivate: PrivateKnowledgeState | null) => {
      const missionIds = nextPrivate
        ? nextPrivate.missions
            .filter((m) => m.status === 'available' || m.status === 'in_progress')
            .map((m) => {
              const step = m.steps[m.currentStepIndex];
              return step ? step.interactableId : m.interactableId;
            })
        : [];
      const known = nextPrivate
        ? nextPrivate.knownPlayers.map((k) => ({ playerId: k.playerId, faction: k.faction }))
        : [];
      engineRef.current?.syncRoomState(nextSelfId, nextRoom.players, nextRoom.doors, nextRoom.phase, known, missionIds);
    },
    []
  );

  const syncSoloSnapshots = useCallback((state: SoloMatchState) => {
    const nextRoom = buildSoloRoomSnapshot(state);
    const nextPriv = buildSoloPrivateSnapshot(state);
    setRoom(nextRoom);
    setPrivateState(nextPriv);
    setMessages([...state.messages]);
    setTourVisitedRooms([...state.visitedRooms]);
    setTourTargetsHit(state.targetsHit);
    setTourHeadshots(state.headshots);
    const missionIds = nextPriv.missions
      .filter((m) => m.status === 'available')
      .map((m) => {
        const step = m.steps[m.currentStepIndex];
        return step ? step.interactableId : m.interactableId;
      });
    engineRef.current?.syncSoloState(state.players, state.doors, missionIds);
  }, []);

  const startSoloGame = useCallback(
    (playerName = 'Victor Black', characterId = 'victor', fromAutostart = false) => {
      if (!fromAutostart) {
        audioRef.current?.ensureStarted();
      }
      const match = createSoloMatch(playerName, characterId, Date.now() & 0xffff, 'circle');
      if (fromAutostart) {
        const wing = new URLSearchParams(window.location.search).get('wing');
        const wingSpawns: Record<string, { x: number; z: number; yaw: number }> = {
          private_lounge: { x: -12.6, z: 11.2, yaw: -Math.PI / 2 },
          library: { x: -12.6, z: -1.0, yaw: -Math.PI / 2 },
          chairmans_office: { x: -17.5, z: -9.0, yaw: Math.PI },
          dining_hall: { x: 12.6, z: 11.0, yaw: Math.PI / 2 },
          kitchen: { x: 12.6, z: -1.0, yaw: Math.PI / 2 },
          garden: { x: 0, z: 18.8, yaw: 0 },
        };
        const sp = wing ? wingSpawns[wing] : undefined;
        if (sp && match.players[0]) {
          match.players[0].transform.x = sp.x;
          match.players[0].transform.z = sp.z;
          match.players[0].transform.yaw = sp.yaw;
        }
      }
      soloRef.current = match;
      soloModeRef.current = true;
      setSoloMode(true);
      setSelfId(match.selfId);
      setModal('none');
      setErrorText('');
      setTourVisitedRooms([...match.visitedRooms]);
      setTourTargetsHit(0);
      setTourHeadshots(0);

      const nextRoom = buildSoloRoomSnapshot(match);
      const nextPriv = buildSoloPrivateSnapshot(match);
      setRoom(nextRoom);
      setPrivateState(nextPriv);
      setMessages([...match.messages]);

      engineRef.current?.enterSoloWalkthrough(characterId, playerName, match.players);
      const missionIds = nextPriv.missions
        .filter((m) => m.status === 'available')
        .map((m) => {
          const step = m.steps[m.currentStepIndex];
          return step ? step.interactableId : m.interactableId;
        });
      engineRef.current?.syncSoloState(match.players, match.doors, missionIds);
      engineRef.current?.setPaused(false);
    },
    []
  );

  const startCampaign = useCallback((missionIdx?: number) => {
    audioRef.current?.ensureStarted();
    setSoloMode(false);
    soloRef.current = null;
    soloModeRef.current = false;
    setRoom(null);
    setModal('none');
    setCampaignStartMission(missionIdx);
    setCampaignMode(true);
  }, []);

  // Sync body dataset.state for accessibility & automated checks
  useEffect(() => {
    let state: 'title' | 'playing' | 'paused' | 'gameover' = 'title';
    if (campaignMode) {
      if (campaignSnap?.playerDead || campaignSnap?.campaignComplete) {
        state = 'gameover';
      } else {
        state = modal === 'pause' || modal === 'settings' ? 'paused' : 'playing';
      }
    } else if (room?.phase === 'ended') {
      state = 'gameover';
    } else if (soloMode || room) {
      state = modal === 'pause' || modal === 'settings' ? 'paused' : 'playing';
    } else {
      state = 'title';
    }
    document.body.dataset.state = state;
  }, [campaignMode, campaignSnap?.playerDead, campaignSnap?.campaignComplete, modal, room, soloMode]);

  // Sync engine pause state when modals interrupt active gameplay
  useEffect(() => {
    if (campaignMode) {
      const isPaused = modal === 'pause' || modal === 'settings';
      campaignEngineRef.current?.setPaused(isPaused);
      return;
    }
    const activePlay =
      (soloMode || (room && (room.phase === 'playing' || room.phase === 'capture_event'))) &&
      room?.phase !== 'ended';
    const isPaused = Boolean(activePlay && (modal === 'pause' || modal === 'settings'));
    engineRef.current?.setPaused(isPaused);
  }, [campaignMode, modal, room, soloMode]);

  // Initialize audio & WS client once; hand off single WebGL mount between MansionEngine and CampaignEngine
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('room');
    if (invite) {
      initialInviteCode.current = invite.toUpperCase().slice(0, 6);
    }

    const audio = new AudioEngine();
    audioRef.current = audio;

    const handleServerMsg = (msg: ServerMessage) => {
      switch (msg.type) {
        case 'auth:session':
          wsRef.current?.setSession(msg.token, msg.roomCode);
          setSelfId(msg.selfId);
          setErrorText('');
          break;
        case 'snapshot': {
          soloRef.current = null;
          soloModeRef.current = false;
          setSelfId(msg.data.selfId);
          setRoom(msg.data.room);
          setPrivateState(msg.data.privateState);
          setMessages(msg.data.messages);
          setSoloMode(false);
          setModal('none');
          syncEngine(msg.data.room, msg.data.selfId, msg.data.privateState);
          break;
        }
        case 'room:updated': {
          setRoom((prev) => {
            if (prev?.phase !== 'meeting' && msg.room.phase === 'meeting') {
              audioRef.current?.playMeetingGong();
            }
            if (prev?.phase !== 'capture_event' && msg.room.phase === 'capture_event') {
              audioRef.current?.playCaptureAlert();
            }
            if (prev?.phase !== 'ended' && msg.room.phase === 'ended') {
              audioRef.current?.playVictory(true);
            }
            return msg.room;
          });
          setSelfId((sid) => {
            setPrivateState((ps) => {
              syncEngine(msg.room, sid, ps);
              return ps;
            });
            return sid;
          });
          break;
        }
        case 'private:updated': {
          setPrivateState((prev) => {
            if (!prev?.incomingRecruitment && msg.privateState.incomingRecruitment) {
              audioRef.current?.playRecruitmentInvite();
            }
            return msg.privateState;
          });
          setRoom((r) => {
            if (r) {
              setSelfId((sid) => {
                syncEngine(r, sid, msg.privateState);
                return sid;
              });
            }
            return r;
          });
          break;
        }
        case 'player:moved':
          engineRef.current?.applyRemoteMove(
            msg.playerId,
            msg.transform.x,
            msg.transform.y,
            msg.transform.z,
            msg.transform.yaw,
            msg.transform.anim,
            Boolean(msg.isCrouching),
            Boolean(msg.isAiming)
          );
          break;
        case 'combat:shot_fx':
          engineRef.current?.spawnShotEffect(msg.shot);
          if (msg.shot.shooterId === selfIdRef.current && (msg.shot.hitPlayerId || msg.shot.hitTargetId)) {
            flashHitMarker(Boolean(msg.shot.headshot));
          }
          break;
        case 'door:updated':
          engineRef.current?.updateSingleDoor(msg.door);
          break;
        case 'elevator:moved':
          engineRef.current?.applyElevatorMove(msg.shaftId, msg.floor);
          break;
        case 'chat:message':
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.message.id)) return prev;
            return [...prev.slice(-199), msg.message];
          });
          break;
        case 'notification':
          if (msg.title === 'Objective Complete' || msg.title === 'Contract Completed') {
            audioRef.current?.playMissionComplete();
          }
          showToast(msg.title, msg.body, msg.level);
          break;
        case 'elimination:sequence':
          audioRef.current?.playMeetingGong();
          setEliminationSeq({ playerName: msg.playerName, reason: msg.reason });
          window.setTimeout(() => setEliminationSeq(null), 4500);
          break;
        case 'error':
          setErrorText(msg.error.message);
          showToast('Action Denied', msg.error.message, 'warning');
          break;
      }
    };

    const ws = new GameWsClient(handleServerMsg, () => {});
    wsRef.current = ws;

    if (!campaignMode && params.get('autostart') === '1') {
      // Wait for MansionEngine mount effect to run below
    } else if (!campaignMode && invite) {
      setModal('play');
    }

    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (hitMarkerTimerRef.current !== null) window.clearTimeout(hitMarkerTimerRef.current);
      if (holdIntervalRef.current !== null) window.clearInterval(holdIntervalRef.current);
      if (campaignBannerTimerRef.current !== null) window.clearTimeout(campaignBannerTimerRef.current);
      ws.disconnect();
      engineRef.current?.dispose();
      engineRef.current = null;
      campaignEngineRef.current?.dispose();
      campaignEngineRef.current = null;
      audio.dispose();
    };
  }, [flashHitMarker, showToast, syncEngine, syncSoloSnapshots]);

  // Mount MansionEngine when NOT in Story Campaign; mount CampaignEngine when IN Story Campaign (single WebGL context)
  useEffect(() => {
    const container = mountRef.current;
    const audio = audioRef.current;
    const ws = wsRef.current;
    if (!container || !audio) return;

    if (campaignMode) {
      engineRef.current?.dispose();
      engineRef.current = null;

      const camp = new CampaignEngine(
        container,
        audio,
        {
          onSnapshot: (snap) => setCampaignSnap(snap),
          onBanner: (title, subtitle) => {
            setCampaignBanner({ title, subtitle });
            if (campaignBannerTimerRef.current !== null) window.clearTimeout(campaignBannerTimerRef.current);
            campaignBannerTimerRef.current = window.setTimeout(() => setCampaignBanner(null), 3200);
          },
        },
        campaignStartMission
      );
      campaignEngineRef.current = camp;
      return () => {
        camp.dispose();
        if (campaignEngineRef.current === camp) campaignEngineRef.current = null;
        setCampaignSnap(null);
      };
    }

    campaignEngineRef.current?.dispose();
    campaignEngineRef.current = null;
    if (!ws) return;

    const engine = new MansionEngine(container, audio, {
      onMoveEmit: (x, y, z, yaw, anim, isCrouching, isAiming) => {
        if (soloModeRef.current && soloRef.current) {
          const discovered = updatePlayerInSoloMatch(
            soloRef.current,
            x,
            y,
            z,
            yaw,
            anim,
            isCrouching,
            isAiming
          );
          if (discovered) {
            syncSoloSnapshots(soloRef.current);
            showToast('Wing Discovered', `${discovered.replace(/_/g, ' ').toUpperCase()}`, 'info');
          }
        } else {
          ws.send({ type: 'move:update', x, y, z, yaw, anim, isCrouching, isAiming });
        }
      },
      onNearbyChange: setNearby,
      onRoomChange: setCurrentRoomId,
      onPlayerPose: (x, y, z, yaw) => setPlayerPose({ x, y, z, yaw }),
      onCinematicScene: (_idx, caption) => {
        const [title, subtitle] = caption.split('|');
        setCinematicCaption({ title: title ?? '', subtitle: subtitle ?? '' });
      },
      onCinematicDone: () => {
        setCinematicCaption(null);
        ws.send({ type: 'intro:skip' });
      },
      onWeaponSelectIntent: (weapon: WeaponId) => {
        if (soloModeRef.current && soloRef.current) {
          equipSoloWeapon(soloRef.current, weapon);
          syncSoloSnapshots(soloRef.current);
        } else {
          ws.send({ type: 'weapon:equip', weapon });
        }
      },
      onReloadIntent: () => {
        if (soloModeRef.current && soloRef.current) {
          if (reloadSoloWeapon(soloRef.current)) {
            engineRef.current?.performReloadAnim();
            syncSoloSnapshots(soloRef.current);
          }
        } else {
          engineRef.current?.performReloadAnim();
          ws.send({ type: 'combat:reload' });
        }
      },
      onFireIntent: (origin, dir, soloHit) => {
        if (soloModeRef.current && soloRef.current) {
          const res = fireSoloShot(soloRef.current, origin, dir, soloHit);
          if (!res.allowed) {
            if (res.outOfAmmo) {
              audioRef.current?.playEmptyClick();
              if (reloadSoloWeapon(soloRef.current)) {
                engineRef.current?.performReloadAnim();
              }
            }
            syncSoloSnapshots(soloRef.current);
            return;
          }
          if (res.shot) {
            engineRef.current?.spawnShotEffect(res.shot);
            if (soloHit) {
              flashHitMarker(soloHit.headshot);
              showToast(
                soloHit.headshot ? 'Headshot Range Hit' : 'Target Hit',
                soloHit.label,
                soloHit.headshot ? 'urgent' : 'info'
              );
            }
          }
          syncSoloSnapshots(soloRef.current);
        } else {
          ws.send({ type: 'combat:fire', origin, dir });
        }
      },
      onCombatStateChange: setCombatState,
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !soloModeRef.current) {
      startSoloGame('Victor Black', 'victor', true);
    }

    return () => {
      engine.dispose();
      if (engineRef.current === engine) engineRef.current = null;
    };
  }, [campaignMode, campaignStartMission, flashHitMarker, showToast, startSoloGame, syncSoloSnapshots]);

  // Solo Mansion Tour ticker (10 Hz)
  useEffect(() => {
    if (!soloMode) return;
    const id = window.setInterval(() => {
      const solo = soloRef.current;
      if (!solo || solo.phase !== 'playing') return;
      if (modal === 'pause' || modal === 'settings') return;

      const res = stepSoloMatch(solo, 0.1);
      syncSoloSnapshots(solo);
      if (res.phaseChanged && solo.result) {
        audioRef.current?.playVictory(true);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [modal, soloMode, syncSoloSnapshots]);

  // Audio & camera sensitivity updates
  useEffect(() => {
    audioRef.current?.setMuted(muted);
    audioRef.current?.setVolumes(masterVol, musicVol, sfxVol);
    engineRef.current?.setLookSensitivity(sensitivity);
    campaignEngineRef.current?.setLookSensitivity(sensitivity);
  }, [muted, masterVol, musicVol, sfxVol, sensitivity]);

  const executeSingleMissionNow = useCallback(
    (missionId: string) => {
      if (soloMode && soloRef.current) {
        const target = soloRef.current.missions.find((m) => m.id === missionId);
        if (!target) return;
        const step = target.steps[target.currentStepIndex];
        const res = completeSoloObjective(soloRef.current, step ? step.interactableId : target.interactableId);
        if (res.completedTitle) {
          audioRef.current?.playMissionComplete();
          engineRef.current?.addCameraTrauma(0.18);
          showToast('Contract Completed', res.completedTitle, 'info');
          syncSoloSnapshots(soloRef.current);
          if (res.matchEnded) audioRef.current?.playVictory(true);
        } else if (res.stepCompleted) {
          audioRef.current?.playMissionComplete();
          engineRef.current?.addCameraTrauma(0.12);
          showToast('Step Complete', `${res.stepCompleted} — Next objective updated`, 'info');
          syncSoloSnapshots(soloRef.current);
        }
      } else {
        wsRef.current?.send({ type: 'mission:complete', missionId });
      }
    },
    [showToast, soloMode, syncSoloSnapshots]
  );

  const handleInteract = useCallback(() => {
    if (!nearby) return;
    audioRef.current?.ensureStarted();

    if (nearby.kind === 'door') {
      if (soloMode && soloRef.current) {
        toggleSoloDoor(soloRef.current, nearby.id);
        engineRef.current?.toggleLocalDoorInSolo(nearby.id);
        syncSoloSnapshots(soloRef.current);
      } else {
        wsRef.current?.send({ type: 'door:toggle', doorId: nearby.id });
      }
      return;
    }

    if (nearby.kind === 'elevator' && nearby.shaftId) {
      window.dispatchEvent(new CustomEvent('manor:open-elevator', { detail: nearby.shaftId }));
      return;
    }

    if (nearby.kind === 'interactable') {
      if (nearby.id === 'council_bell') {
        if (soloMode && soloRef.current) {
          callSoloMeeting(soloRef.current, 'Council Gavel struck inside the Ballroom.');
          audioRef.current?.playMeetingGong();
          engineRef.current?.addCameraTrauma(0.3);
          syncSoloSnapshots(soloRef.current);
        } else {
          wsRef.current?.send({ type: 'meeting:call', reason: 'Council Gavel struck inside the Council Room.' });
        }
        return;
      }

      const activeMission = privateState?.missions.find((m) => {
        if ((m.status !== 'available' && m.status !== 'in_progress') || m.type === 'recruit') return false;
        const step = m.steps[m.currentStepIndex];
        return (step ? step.interactableId : m.interactableId) === nearby.id;
      });
      if (activeMission) {
        executeSingleMissionNow(activeMission.id);
      } else {
        audioRef.current?.playInteract();
        showToast(nearby.label, nearby.hint, 'info');
      }
    }
  }, [executeSingleMissionNow, nearby, privateState, showToast, soloMode, syncSoloSnapshots]);

  const stopHoldInteract = useCallback(() => {
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
    setMissionHoldProgress(null);
  }, []);

  const startHoldInteract = useCallback(() => {
    if (!nearby) return;
    audioRef.current?.ensureStarted();

    if (nearby.kind !== 'interactable' || nearby.id === 'council_bell') {
      handleInteract();
      return;
    }

    const activeMission = privateState?.missions.find((m) => {
      if ((m.status !== 'available' && m.status !== 'in_progress') || m.type === 'recruit') return false;
      const step = m.steps[m.currentStepIndex];
      return (step ? step.interactableId : m.interactableId) === nearby.id;
    });
    if (!activeMission) {
      handleInteract();
      return;
    }

    if (holdIntervalRef.current !== null) return;
    const step = activeMission.steps[activeMission.currentStepIndex];
    const totalMs = Math.min(1800, Math.max(800, step?.durationMs ?? 1300));
    const startedAt = performance.now();
    let tickCount = 0;
    setMissionHoldProgress(0.04);
    audioRef.current?.playHeistTick(0);

    holdIntervalRef.current = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const frac = Math.min(1, elapsed / totalMs);
      setMissionHoldProgress(frac);
      const nextTick = Math.floor(elapsed / 260);
      if (nextTick > tickCount) {
        tickCount = nextTick;
        audioRef.current?.playHeistTick(tickCount);
      }
      if (frac >= 1) {
        stopHoldInteract();
        executeSingleMissionNow(activeMission.id);
      }
    }, 45);
  }, [executeSingleMissionNow, handleInteract, nearby, privateState, stopHoldInteract]);

  useEffect(() => {
    stopHoldInteract();
  }, [nearby?.id, stopHoldInteract]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const onTitleScreen = !room && !soloMode && !campaignMode;
      if (onTitleScreen && modal === 'none' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startCampaign();
        return;
      }

      if (e.code === 'KeyE' && !e.repeat && !campaignMode) {
        startHoldInteract();
      } else if (e.code === 'KeyM' && !e.repeat) {
        setMuted((m) => !m);
      } else if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        if (modal !== 'none') {
          setModal('none');
        } else if (campaignMode || soloMode || room) {
          setModal('pause');
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyE' && !campaignMode) {
        stopHoldInteract();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [campaignMode, modal, room, soloMode, startCampaign, startHoldInteract, stopHoldInteract]);

  const handleJoinRoom = (roomCode: string, name: string, characterId: string) => {
    audioRef.current?.ensureStarted();
    wsRef.current?.connect();
    wsRef.current?.send({ type: 'room:join', roomCode, name, characterId });
  };

  const handleLeaveRoom = () => {
    stopHoldInteract();
    if (campaignMode) {
      setCampaignMode(false);
      setCampaignSnap(null);
      setCampaignBanner(null);
      setModal('none');
      return;
    }
    if (soloMode) {
      soloRef.current = null;
      soloModeRef.current = false;
      engineRef.current?.exitSoloWalkthrough();
      engineRef.current?.setPaused(false);
      setSoloMode(false);
      setRoom(null);
      setPrivateState(null);
      setMessages([]);
      setModal('none');
      return;
    }
    wsRef.current?.send({ type: 'room:leave' });
    wsRef.current?.clearSession();
    setRoom(null);
    setPrivateState(null);
    setMessages([]);
    setModal('none');
    engineRef.current?.setPaused(false);
    engineRef.current?.setCameraMode('title');
  };

  const handleMobileMove = useCallback((x: number, y: number, sprint: boolean) => {
    engineRef.current?.setMobileInput(x, y, sprint);
  }, []);

  const onTitleScreen = !room && !soloMode && !campaignMode;

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#0c0c0f] text-[#f3efe6] select-none">
      {/* 3D Enclosed Mansion Canvas */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* TITLE SCREEN OVERLAY */}
      {onTitleScreen && (
        <div className="relative z-10 h-full flex flex-col justify-between p-6 sm:p-10 pointer-events-none bg-gradient-to-r from-[#07090e]/88 via-[#07090e]/42 to-black/25">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CircleEmblem size={42} />
              <div>
                <div className="font-display text-sm tracking-[0.22em] text-[#e0be76]">BLACKWOOD MANOR</div>
                <div className="text-xs text-[#a6a29a]">3-Floor Story Campaign · Multiplayer & Solo Tour</div>
              </div>
            </div>
            <button
              onClick={() => setModal('settings')}
              className="pointer-events-auto p-2.5 bg-[#121318]/92 border border-[#c9a255]/35 hover:border-[#e0be76] rounded-lg text-[#e0be76]"
              aria-label="Settings"
            >
              <Settings size={18} />
            </button>
          </div>

          <div className="max-w-2xl space-y-5 my-auto">
            <div className="inline-flex items-center gap-2 text-xs tracking-[0.26em] text-[#e0be76] uppercase">
              <Shield size={14} /> Enclosed Third-Person Crime & Deception
            </div>

            <div className="space-y-3">
              <svg
                viewBox="0 0 640 128"
                className="w-full max-w-[540px] h-auto block"
                role="img"
                aria-label="Mafia Nights: The Circle"
              >
                <text
                  x="0"
                  y="56"
                  fill="#f6eedb"
                  fontFamily="Cinzel, Georgia, serif"
                  fontSize="56"
                  fontWeight="700"
                  letterSpacing="6"
                >
                  MAFIA NIGHTS
                </text>
                <line x1="2" y1="74" x2="260" y2="74" stroke="#c9a255" strokeWidth="2" />
                <text
                  x="2"
                  y="110"
                  fill="#e0be76"
                  fontFamily="Cinzel, Georgia, serif"
                  fontSize="24"
                  fontWeight="600"
                  letterSpacing="8"
                >
                  THE CIRCLE
                </text>
              </svg>
              <p className="text-sm sm:text-base text-[#dcd7cc] max-w-lg leading-relaxed">
                Step inside Blackwood Manor. Walk the 12 candlelit wings in GTA third-person view, wield silenced
                sidearms and Tommy SMGs, execute multi-stage Mafia contracts, and survive Council votes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pointer-events-auto pt-1">
              <button
                data-start="true"
                onClick={() => startCampaign(0)}
                className="px-7 py-3.5 bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] font-semibold text-sm tracking-wide rounded-lg flex items-center gap-2.5 shadow-xl transition-colors whitespace-nowrap"
              >
                <Film size={16} /> Story Campaign (10 Missions)
              </button>
              <button
                onClick={() => startSoloGame('Victor Black', 'victor')}
                className="px-5 py-3.5 bg-[#121318]/92 border border-[#c9a255]/55 hover:border-[#e0be76] text-[#f3efe6] text-sm rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Play size={15} className="text-[#e0be76]" fill="currentColor" /> Solo Mansion Tour
              </button>
              <button
                onClick={() => setModal('play')}
                className="px-5 py-3.5 bg-[#121318]/92 border border-[#c9a255]/45 hover:border-[#e0be76] text-[#f3efe6] text-sm rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Users size={16} className="text-[#e0be76]" /> Multiplayer Room
              </button>
              <button
                onClick={() => setModal('characters')}
                className="px-4 py-3.5 bg-[#121318]/92 border border-white/20 hover:border-[#c9a255]/60 text-[#d4cfc4] text-sm rounded-lg transition-colors whitespace-nowrap"
              >
                Dossiers
              </button>
              <button
                onClick={() => setModal('how')}
                className="px-4 py-3.5 bg-[#121318]/92 border border-white/20 hover:border-[#c9a255]/60 text-[#d4cfc4] text-sm rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <BookOpen size={15} /> Rules
              </button>
            </div>
          </div>

          <div className="text-xs text-[#9c978d] tracking-wide">
            3 Enclosed Floors (B1 · F1 · F2) · WASD Move · Space Jump · B Block/Parry · L Flashlight · E Interact
          </div>
        </div>
      )}

      {/* STORY CAMPAIGN 3-FLOOR HUD */}
      {campaignMode && campaignSnap && (
        <CampaignHUD
          snap={campaignSnap}
          muted={muted}
          banner={campaignBanner}
          onToggleMute={() => setMuted((m) => !m)}
          onOpenSettings={() => setModal('settings')}
          onPause={() => setModal('pause')}
          onSkipCinematic={() => campaignEngineRef.current?.skipCinematic()}
          onInteract={() => campaignEngineRef.current?.interact()}
          onChooseDialogue={(choice) => campaignEngineRef.current?.chooseDialogue(choice)}
          onRideElevator={(shaftId, targetFloor: FloorIndex) =>
            campaignEngineRef.current?.rideElevator(shaftId, targetFloor)
          }
          onSelectMission={(idx) => campaignEngineRef.current?.loadMission(idx)}
          onRetryMission={() => campaignEngineRef.current?.retryMission()}
          onReturnTitle={handleLeaveRoom}
          onSelectWeapon={(w) => campaignEngineRef.current?.selectWeapon(w)}
          onReload={() => campaignEngineRef.current?.reload()}
          onToggleFlashlight={() => campaignEngineRef.current?.toggleFlashlight()}
          onToggleAim={() => campaignEngineRef.current?.setAiming(!campaignSnap.isAiming)}
          onToggleCrouch={() => campaignEngineRef.current?.toggleCrouch()}
          onSetBlocking={(b) => campaignEngineRef.current?.setBlocking(b)}
          onFire={() => campaignEngineRef.current?.triggerAttack()}
          onJump={() => campaignEngineRef.current?.triggerJump()}
          onMobileMove={(x, y, sprint) => campaignEngineRef.current?.setMobileMove(x, y, sprint)}
        />
      )}

      {/* MULTIPLAYER LOBBY */}
      {room && !soloMode && room.phase === 'lobby' && (
        <LobbyScreen
          room={room}
          selfId={selfId}
          onSelectCharacter={(characterId) => wsRef.current?.send({ type: 'room:select_character', characterId })}
          onToggleReady={(ready) => wsRef.current?.send({ type: 'room:set_ready', ready })}
          onStartMatch={() => wsRef.current?.send({ type: 'room:start_match' })}
          onLeave={handleLeaveRoom}
          errorText={errorText}
        />
      )}

      {/* CINEMATIC OPENING SUBTITLES */}
      {room?.phase === 'cinematic_intro' && (
        <div className="fixed inset-0 z-30 flex flex-col justify-between p-8 pointer-events-none">
          <div className="flex justify-end pointer-events-auto">
            <button
              onClick={() => wsRef.current?.send({ type: 'intro:skip' })}
              className="px-4 py-2 text-xs bg-[#0c0c0f]/88 border border-[#c9a255]/45 text-[#e0be76] hover:bg-[#c9a255]/15 rounded"
            >
              Skip Intro
            </button>
          </div>
          {subtitles && cinematicCaption && (
            <div className="text-center max-w-2xl mx-auto pb-8">
              <h2 className="font-display text-3xl sm:text-4xl tracking-[0.22em] text-[#e0be76]">
                {cinematicCaption.title}
              </h2>
              <p className="text-sm sm:text-base text-[#f3efe6] mt-2">{cinematicCaption.subtitle}</p>
            </div>
          )}
        </div>
      )}

      {/* SECRET ROLE REVEAL */}
      {room?.phase === 'role_reveal' && privateState && (
        <RoleRevealOverlay
          privateState={privateState}
          players={room.players}
          onContinue={() => wsRef.current?.send({ type: 'intro:skip' })}
        />
      )}

      {/* MAIN GAMEPLAY HUD */}
      {room && (room.phase === 'playing' || room.phase === 'capture_event') && (
        <GameHUD
          room={room}
          selfId={selfId}
          currentRoomId={currentRoomId}
          playerPose={playerPose}
          privateState={privateState}
          messages={messages}
          nearby={nearby}
          soloMode={soloMode}
          combatState={combatState}
          hitMarker={hitMarker}
          missionHoldProgress={missionHoldProgress}
          tourVisitedRooms={tourVisitedRooms}
          tourTargetsHit={tourTargetsHit}
          tourHeadshots={tourHeadshots}
          muted={muted}
          onToggleMute={() => setMuted((m) => !m)}
          onOpenSettings={() => setModal('settings')}
          onPause={() => setModal('pause')}
          onInteract={handleInteract}
          onInteractStart={startHoldInteract}
          onInteractEnd={stopHoldInteract}
          onSelectWeapon={(w) => engineRef.current?.selectWeapon(w)}
          onReload={() => engineRef.current?.requestReload()}
          onToggleAim={() => engineRef.current?.setAiming(!combatState.isAiming)}
          onToggleCrouch={() => engineRef.current?.toggleCrouch()}
          onFire={() => engineRef.current?.triggerLocalAttack()}
          onSwitchSoloFaction={(f: Faction) => {
            if (soloMode && soloRef.current) {
              switchSoloFaction(soloRef.current, f);
              syncSoloSnapshots(soloRef.current);
              showToast('Contract Deck Switched', `Loaded ${f.toUpperCase()} multi-stage contracts`, 'info');
            }
          }}
          onCallMeeting={(reason) => {
            if (soloMode && soloRef.current) {
              callSoloMeeting(soloRef.current, reason);
              audioRef.current?.playMeetingGong();
              syncSoloSnapshots(soloRef.current);
            } else {
              wsRef.current?.send({ type: 'meeting:call', reason });
            }
          }}
          onSendChat={(channel: ChatChannel, text: string, recipientId?: string, topic?: NegotiationTopic) =>
            wsRef.current?.send({ type: 'chat:send', channel, text, recipientId, topic })
          }
          onCompleteMission={executeSingleMissionNow}
          onInviteRecruit={(targetPlayerId, message) =>
            wsRef.current?.send({ type: 'recruitment:invite', targetPlayerId, message })
          }
          onEliminateRefuser={(targetPlayerId) =>
            wsRef.current?.send({ type: 'recruitment:eliminate_refuser', targetPlayerId })
          }
          onInitiateCapture={(targetPlayerId) =>
            wsRef.current?.send({ type: 'capture:initiate', targetPlayerId })
          }
          onConfess={(recipientId) => wsRef.current?.send({ type: 'player:confess_faction', recipientId })}
          onMobileMove={handleMobileMove}
          onRideElevator={(shaftId, targetFloor: FloorIndex) => {
            if (soloMode && soloRef.current) {
              const res = rideSoloElevator(soloRef.current, shaftId, targetFloor);
              engineRef.current?.rideElevator(shaftId, targetFloor);
              if (res) {
                syncSoloSnapshots(soloRef.current);
                showToast(
                  `Arrived on ${targetFloor === -1 ? 'B1' : targetFloor === 1 ? 'F2' : 'F1'}`,
                  shaftId === 'elevator_west' ? 'West Private Lift' : 'East Private Lift',
                  'info'
                );
              }
            } else {
              engineRef.current?.rideElevator(shaftId, targetFloor);
              wsRef.current?.send({ type: 'elevator:ride', shaftId, targetFloor });
            }
          }}
        />
      )}

      {/* PRIVATE RECRUITMENT INVITATION */}
      {room?.phase === 'playing' && privateState?.incomingRecruitment && (
        <RecruitmentModal
          offer={privateState.incomingRecruitment}
          onRespond={(offerId, accept) => wsRef.current?.send({ type: 'recruitment:respond', offerId, accept })}
        />
      )}

      {/* CAPTURE & BETRAYAL */}
      {room?.phase === 'capture_event' && privateState && (
        <CaptureModal
          room={room}
          privateState={privateState}
          selfId={selfId}
          onCaptiveChoice={(eventId, choice) => wsRef.current?.send({ type: 'capture:respond', eventId, choice })}
          onCircleVote={(eventId, decision) =>
            wsRef.current?.send({ type: 'capture:circle_vote', eventId, decision })
          }
        />
      )}

      {/* COUNCIL MEETING & VOTING */}
      {room?.phase === 'meeting' && room.meeting && (
        <MeetingModal
          room={room}
          meeting={room.meeting}
          selfId={selfId}
          soloMode={soloMode}
          messages={messages.filter((m) => m.channel === 'meeting')}
          onSendMeetingChat={(text) => wsRef.current?.send({ type: 'chat:send', channel: 'meeting', text })}
          onAccuse={(targetPlayerId, note) => wsRef.current?.send({ type: 'meeting:accuse', targetPlayerId, note })}
          onVote={(targetPlayerId) => {
            if (soloMode && soloRef.current) {
              const res = castSoloVote(soloRef.current, targetPlayerId);
              syncSoloSnapshots(soloRef.current);
              if (res.matchEnded) {
                audioRef.current?.playVictory(
                  soloRef.current.result?.winningFaction === soloRef.current.selfFaction
                );
              }
            } else {
              wsRef.current?.send({ type: 'meeting:vote', targetPlayerId });
            }
          }}
          onSoloContinue={() => {
            if (soloMode && soloRef.current) {
              resumeFromSoloMeeting(soloRef.current);
              syncSoloSnapshots(soloRef.current);
            }
          }}
        />
      )}

      {/* NON-GRAPHIC ELIMINATION SEQUENCE */}
      {eliminationSeq && <EliminationOverlay playerName={eliminationSeq.playerName} reason={eliminationSeq.reason} />}

      {/* MATCH END */}
      {room?.phase === 'ended' && room.result && (
        <MatchEndScreen
          result={room.result}
          selfId={selfId}
          isHost={room.hostId === selfId}
          soloMode={soloMode}
          onReturnLobby={() => wsRef.current?.send({ type: 'room:return_lobby' })}
          onPlayAgainSolo={() => startSoloGame('Victor Black', 'victor')}
          onLeave={handleLeaveRoom}
        />
      )}

      {/* MODALS */}
      {modal === 'play' && (
        <PlayRoomModal
          initialCode={initialInviteCode.current}
          onClose={() => setModal('none')}
          onJoin={handleJoinRoom}
          onExploreSolo={startSoloGame}
        />
      )}
      {modal === 'how' && <HowToPlayModal onClose={() => setModal('none')} />}
      {modal === 'characters' && <CharacterDossierModal onClose={() => setModal('none')} />}
      {modal === 'settings' && (
        <SettingsModal
          muted={muted}
          masterVol={masterVol}
          musicVol={musicVol}
          sfxVol={sfxVol}
          sensitivity={sensitivity}
          subtitles={subtitles}
          onChange={(p) => {
            if (p.muted !== undefined) setMuted(p.muted);
            if (p.masterVol !== undefined) setMasterVol(p.masterVol);
            if (p.musicVol !== undefined) setMusicVol(p.musicVol);
            if (p.sfxVol !== undefined) setSfxVol(p.sfxVol);
            if (p.sensitivity !== undefined) setSensitivity(p.sensitivity);
            if (p.subtitles !== undefined) setSubtitles(p.subtitles);
          }}
          onClose={() => setModal('none')}
        />
      )}
      {modal === 'pause' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/78 p-4">
          <div className="w-full max-w-xs bg-[#121318] border border-[#c9a255]/45 rounded-lg p-6 space-y-3 text-center shadow-2xl">
            <h2 className="font-display text-2xl text-[#e0be76]">Paused</h2>
            <button
              onClick={() => setModal('none')}
              className="w-full py-2.5 bg-[#c9a255] hover:bg-[#e0be76] text-[#0c0c0f] font-semibold text-sm rounded transition-colors"
            >
              Resume
            </button>
            <button
              onClick={() => setModal('settings')}
              className="w-full py-2.5 border border-white/20 hover:border-[#c9a255] text-[#f3efe6] text-sm rounded transition-colors"
            >
              Settings
            </button>
            <button
              onClick={handleLeaveRoom}
              className="w-full py-2.5 border border-[#a8394c]/60 hover:border-[#a8394c] text-[#d96c7e] text-sm rounded transition-colors"
            >
              Return to Title
            </button>
          </div>
        </div>
      )}

      {/* Subtle Non-Blocking Toast */}
      {toast && (
        <div className="fixed top-20 right-4 z-50 max-w-xs bg-[#121318]/96 border border-[#c9a255]/50 rounded-lg px-4 py-3 shadow-2xl pointer-events-none">
          <div className="text-xs font-semibold text-[#e0be76]">{toast.title}</div>
          <div className="text-xs text-[#d4cfc4] mt-0.5">{toast.body}</div>
        </div>
      )}
    </div>
  );
}
