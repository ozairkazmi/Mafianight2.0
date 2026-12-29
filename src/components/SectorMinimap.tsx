import { Maximize2, X } from 'lucide-react';
import { useState } from 'react';
import {
  CAMPAIGN_ROOMS,
  ELEVATOR_SHAFTS,
  FLOOR_LABELS,
  type FloorIndex,
  INTERACTABLES,
  STAIR_ZONES,
  WORLD_BOUNDS,
  getFloorFromY,
} from '../../shared/mansionLayout';
import type { RoomId } from '../../shared/types';

interface SectorMinimapProps {
  playerX: number;
  playerY?: number;
  playerZ: number;
  playerYaw: number;
  currentRoomId: RoomId;
  missionInteractableIds: Set<string>;
}

const PAD = 2.5;
const VIEW_MIN_X = WORLD_BOUNDS.minX - PAD;
const VIEW_MIN_Z = WORLD_BOUNDS.minZ - PAD;
const VIEW_W = WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX + PAD * 2;
const VIEW_H = WORLD_BOUNDS.maxZ - WORLD_BOUNDS.minZ + PAD * 2;

const FLOOR_CODES: Array<{ floor: FloorIndex; code: string }> = [
  { floor: -1, code: 'B1' },
  { floor: 0, code: 'F1' },
  { floor: 1, code: 'F2' },
];

const SHORT_ROOM_LABELS: Record<string, string> = {
  entrance: 'Entrance',
  grand_hall: 'Atrium',
  council_room: 'Ballroom',
  private_lounge: 'Lounge',
  library: 'Library',
  chairmans_office: 'Study',
  dining_hall: 'Dining',
  kitchen: 'Kitchen',
  financial_office: 'Security',
  garden: 'Conservatory',
  cinema: 'Cinema',
  indoor_pool: 'Pool',
  guest_bath_f1: 'Bath',
  secret_passage: 'Passage',
  upper_mezzanine: 'Mezzanine',
  master_suite: 'Master Suite',
  vip_bedrooms: 'VIP Suites',
  luxury_bathroom: 'Spa Bath',
  secret_attic_vault: 'Attic Vault',
  underground_garage: 'Garage',
  underground_lab: 'Secret Lab',
  basement_archive: 'Archive Vault',
  underground_passage: 'Tunnel',
};

function toColor(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

export function SectorMinimap({
  playerX,
  playerY = 0,
  playerZ,
  playerYaw,
  currentRoomId,
  missionInteractableIds,
}: SectorMinimapProps) {
  const [expanded, setExpanded] = useState(false);
  const playerFloor = getFloorFromY(playerY);
  const [inspectedFloor, setInspectedFloor] = useState<FloorIndex>(playerFloor);
  const activeFloor = expanded ? inspectedFloor : playerFloor;
  const headingDeg = (-playerYaw * 180) / Math.PI + 180;

  const floorRooms = CAMPAIGN_ROOMS.filter((r) => r.floor === activeFloor);
  const floorStairs = STAIR_ZONES.filter(
    (s) => s.fromFloor === activeFloor || s.toFloor === activeFloor
  );
  const missionDots = INTERACTABLES.filter(
    (it) => missionInteractableIds.has(it.id) && (it.floor ?? 0) === activeFloor
  );

  const openModal = () => {
    setInspectedFloor(playerFloor);
    setExpanded(true);
  };

  const renderSvg = (showLabels: boolean) => (
    <svg
      viewBox={`${VIEW_MIN_X} ${VIEW_MIN_Z} ${VIEW_W} ${VIEW_H}`}
      className="w-full h-full block"
      aria-label="Enclosed 3-floor estate floorplan"
    >
      <rect x={VIEW_MIN_X} y={VIEW_MIN_Z} width={VIEW_W} height={VIEW_H} fill="#0b1019" rx="2" />

      {floorRooms.map((r) => {
        const isCurrent = r.floor === playerFloor && (r.id === currentRoomId || r.id.includes(currentRoomId));
        const w = r.maxX - r.minX;
        const h = r.maxZ - r.minZ;
        const isSecret = r.id === 'secret_passage' || r.id === 'underground_passage' || r.id === 'secret_attic_vault';
        const isPoolOrGarden = r.id === 'garden' || r.id === 'indoor_pool';
        return (
          <g key={r.id}>
            <rect
              x={r.minX}
              y={r.minZ}
              width={w}
              height={h}
              rx={0.5}
              fill={
                r.id === 'indoor_pool'
                  ? '#122c38'
                  : isPoolOrGarden
                    ? '#172722'
                    : isSecret
                      ? '#241e28'
                      : isCurrent
                        ? '#354156'
                        : '#1f2633'
              }
              stroke={isCurrent ? '#f6d07a' : toColor(r.accentHex)}
              strokeWidth={isCurrent ? 0.9 : 0.45}
              strokeDasharray={isSecret ? '1.2 0.8' : undefined}
              strokeOpacity={isCurrent ? 1 : 0.72}
            />
          </g>
        );
      })}

      {/* Walkable Grand Staircases & Descent Stairwells */}
      {floorStairs.map((st) => (
        <g key={st.id}>
          <rect
            x={st.minX}
            y={st.minZ}
            width={st.maxX - st.minX}
            height={st.maxZ - st.minZ}
            fill="#343b49"
            fillOpacity={0.85}
            stroke="#c9a255"
            strokeWidth={0.45}
            strokeDasharray="0.9 0.55"
          />
          {showLabels && (
            <text
              x={(st.minX + st.maxX) * 0.5}
              y={(st.minZ + st.maxZ) * 0.5 + 0.45}
              fill="#f0be62"
              fontSize={1.15}
              fontWeight={700}
              textAnchor="middle"
              fontFamily="sans-serif"
            >
              ST
            </text>
          )}
        </g>
      ))}

      {/* Twin Operating Private Elevators */}
      {ELEVATOR_SHAFTS.map((el) => (
        <g key={el.id}>
          <rect
            x={el.x - el.width * 0.5}
            y={el.z - el.depth * 0.5}
            width={el.width}
            height={el.depth}
            rx={0.4}
            fill="#1f3142"
            stroke="#5ce1e6"
            strokeWidth={0.6}
          />
          {showLabels && (
            <text
              x={el.x}
              y={el.z + 0.52}
              fill="#8ceef2"
              fontSize={1.35}
              fontWeight={700}
              textAnchor="middle"
              fontFamily="sans-serif"
            >
              E
            </text>
          )}
        </g>
      ))}

      {missionDots.map((m) => (
        <g key={m.id}>
          <circle
            cx={m.x}
            cy={m.z}
            r={showLabels ? 0.95 : 1.9}
            fill="#f0be62"
            fillOpacity={showLabels ? 0.85 : 1}
            stroke="#0c1320"
            strokeWidth={0.45}
          />
        </g>
      ))}

      {showLabels &&
        floorRooms.map((r) => {
          const isCurrent = r.floor === playerFloor && (r.id === currentRoomId || r.id.includes(currentRoomId));
          const w = r.maxX - r.minX;
          const h = r.maxZ - r.minZ;
          if (w < 6 || h < 4.5) return null;
          const cx = (r.minX + r.maxX) * 0.5;
          const cz = (r.minZ + r.maxZ) * 0.5;
          const label = SHORT_ROOM_LABELS[r.id] ?? r.name;
          const fontSize = r.id === 'indoor_pool' || r.id === 'secret_passage' ? 1.5 : w <= 12 ? 1.55 : 1.95;
          const labelY =
            r.id === 'basement_archive'
              ? r.maxZ - 1.65
              : r.id === 'financial_office'
                ? r.minZ + 2.15
                : r.id === 'entrance'
                  ? r.minZ + 2.15
                  : cz + 0.55;
          return (
            <text
              key={`lbl_${r.id}`}
              x={cx}
              y={labelY}
              fill={isCurrent ? '#fff2cc' : '#dce3ee'}
              stroke="#0b1019"
              strokeWidth={0.65}
              style={{ paintOrder: 'stroke' }}
              fontSize={fontSize}
              fontWeight={700}
              textAnchor="middle"
              fontFamily="sans-serif"
            >
              {label}
            </text>
          );
        })}

      {activeFloor === playerFloor && (
        <g transform={`translate(${playerX}, ${playerZ}) rotate(${headingDeg})`}>
          <polygon points="0,-2.8 -1.8,1.9 0,0.95 1.8,1.9" fill="#f0be62" stroke="#0c1320" strokeWidth={0.5} />
        </g>
      )}
    </svg>
  );

  const floorCode = playerFloor === -1 ? 'B1' : playerFloor === 1 ? 'F2' : 'F1';

  return (
    <>
      <button
        onClick={openModal}
        className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden border border-[#e0be76]/55 bg-[#0d121d] shadow-[0_8px_24px_rgba(0,0,0,0.5)] active:scale-95 transition-transform"
        aria-label="Open full 3-floor mansion floorplan"
      >
        {renderSvg(false)}
        <span className="absolute top-1 left-1 px-1 py-0.5 rounded bg-[#0c1320]/90 text-[9px] font-mono font-bold text-[#e0be76]">
          {floorCode}
        </span>
        <span className="absolute bottom-1 right-1 p-0.5 rounded bg-[#0c1320]/90 text-[#e0be76]">
          <Maximize2 size={10} />
        </span>
      </button>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-4 pointer-events-auto"
          onClick={() => setExpanded(false)}
        >
          <div
            className="w-full max-w-2xl bg-[#101826] border border-[#e0be76]/50 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
              <div>
                <h3 className="font-display text-lg text-[#f0be62]">Blackwood Manor Floorplan</h3>
                <p className="text-xs text-[#9fb0c7]">{FLOOR_LABELS[inspectedFloor]}</p>
              </div>
              <div className="flex items-center gap-1.5">
                {FLOOR_CODES.map((fc) => (
                  <button
                    key={fc.code}
                    onClick={() => setInspectedFloor(fc.floor)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold border transition-colors ${
                      inspectedFloor === fc.floor
                        ? 'bg-[#c9a255] border-[#f0be62] text-[#0c0c0f]'
                        : 'bg-[#162033] border-white/15 text-[#c8d1e0] hover:border-[#e0be76]/60'
                    }`}
                  >
                    {fc.code}
                  </button>
                ))}
                <button
                  onClick={() => setExpanded(false)}
                  className="ml-1 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-white/15 text-[#f3efe6] hover:border-[#e0be76]"
                  aria-label="Close floorplan"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="w-full aspect-square max-h-[66vh] rounded-xl overflow-hidden border border-white/10">
              {renderSvg(true)}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#b8c4d4]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#f0be62] inline-block" /> You ({floorCode})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm border border-[#5ce1e6] bg-[#1f3142] inline-block" /> Elevator
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3.5 h-2 border border-dashed border-[#c9a255] bg-[#343b49] inline-block" /> Stairs
              </span>
              {missionDots.length > 0 && (
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#f0be62] inline-block" /> Active Objective
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-0.5 border-t border-dashed border-[#c99c52] inline-block" /> Secret Passage
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
