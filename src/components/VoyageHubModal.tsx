import { useState } from 'react';
import {
  Bot,
  Compass,
  Crosshair,
  HeartHandshake,
  MapPin,
  Radio,
  ShieldAlert,
  Sparkles,
  Store,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  CAMPAIGN_SECTORS,
  DRONE_META,
  MAX_DRONES_TOTAL,
  MAX_DRONE_LEVEL,
  MERCHANT_OFFERS,
  MORALE_LOW_THRESHOLD,
  MORALE_MIN_BOOST,
  ROUTE_META,
  getMoraleValue,
  getSectorMeta,
  hasResourceCost,
} from '../shared/voyageSystems';
import {
  MAX_PLAYERS_PER_ROOM,
  type CampaignRouteKind,
  type DroneKind,
  type PlayerState,
  type PlayerVitals,
  type RoomId,
  type ShipHazardState,
  type ShipResources,
} from '../shared/types';

export type VoyageTab = 'events' | 'campaign' | 'drones' | 'morale';

interface VoyageHubModalProps {
  open: boolean;
  onClose: () => void;
  hazards: ShipHazardState | null;
  players: PlayerState[];
  selfVitals?: PlayerVitals | null;
  currentRoomId: RoomId | null;
  selfIsDead: boolean;
  nowMs: number;
  onVoyageAction: (
    action: 'stabilize_storm' | 'rescue_sos' | 'claim_planet' | 'strike_boss' | 'boost_morale',
    bonusScore?: number
  ) => void;
  onMerchantTrade: (offerId: string) => void;
  onSelectRoute: (route: CampaignRouteKind) => void;
  onDroneAction: (action: 'build' | 'upgrade', kind: DroneKind) => void;
  onLandPlanet?: () => void;
}

const DRONE_KINDS: DroneKind[] = ['repair', 'collector', 'scout', 'medic'];
const ROUTE_KEYS: CampaignRouteKind[] = ['safe_detour', 'risky_shortcut'];

function formatCost(cost: Partial<ShipResources>): string {
  const parts: string[] = [];
  if (cost.rawOre) parts.push(`${cost.rawOre} Quặng`);
  if (cost.crystals) parts.push(`${cost.crystals} TT`);
  if (cost.engineOil) parts.push(`${cost.engineOil} Dầu`);
  if (cost.supplyCrates) parts.push(`${cost.supplyCrates} Hàng`);
  return parts.join(' · ') || 'Miễn phí';
}

const MINI_SYMBOLS = ['★', '◆', '▲', '●'];

export function VoyageHubModal({
  open,
  onClose,
  hazards,
  players,
  selfVitals,
  currentRoomId,
  selfIsDead,
  nowMs,
  onVoyageAction,
  onMerchantTrade,
  onSelectRoute,
  onDroneAction,
  onLandPlanet,
}: VoyageHubModalProps) {
  const [tab, setTab] = useState<VoyageTab>('events');
  // Simple interactive relaxation mini-game in Morale tab (match 3 glowing tiles in order)
  const [miniStep, setMiniStep] = useState(0);
  const [miniTarget, setMiniTarget] = useState<number[]>(() => [0, 2, 1]);
  const [miniWon, setMiniWon] = useState(false);

  if (!open) return null;

  const voyage = hazards?.voyage;
  const resources = hazards?.resources ?? {
    rawOre: 0,
    crystals: 0,
    engineOil: 0,
    supplyCrates: 0,
    rations: 0,
    medkits: 0,
  };
  const activeEvent =
    voyage?.activeEvent && !voyage.activeEvent.resolved && nowMs < voyage.activeEvent.expiresAt
      ? voyage.activeEvent
      : null;
  const campaign = voyage?.campaign;
  const sectorMeta = getSectorMeta(campaign?.sectorIndex ?? 0);
  const drones = voyage?.drones ?? [];
  const morale = getMoraleValue(selfVitals);
  const moraleBonusRoom =
    currentRoomId === 'lounge' ||
    currentRoomId === 'zen_oxygen' ||
    currentRoomId === 'gym' ||
    currentRoomId === 'hydroponics' ||
    currentRoomId === 'dining';
  const eventLeftSec = activeEvent ? Math.max(0, Math.ceil((activeEvent.expiresAt - nowMs) / 1000)) : 0;

  const handleMiniTile = (idx: number) => {
    if (selfIsDead) return;
    if (idx === miniTarget[miniStep]) {
      const next = miniStep + 1;
      if (next >= miniTarget.length) {
        setMiniWon(true);
        setMiniStep(0);
        setMiniTarget([
          Math.floor(Math.random() * 4),
          Math.floor(Math.random() * 4),
          Math.floor(Math.random() * 4),
        ]);
        onVoyageAction('boost_morale', moraleBonusRoom ? 20 : 12);
      } else {
        setMiniStep(next);
      }
    } else {
      setMiniStep(0);
      setMiniWon(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Trung tâm Hành trình & Robot K-8"
      onClick={onClose}
    >
      <div
        className="hud-surface flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-700/60 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/50 bg-cyan-500/15 text-cyan-300">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-white">
                Trung tâm Hành trình & Robot
              </h2>
              <p className="text-xs text-slate-400 font-mono-num">
                Dân số: {players.length}/{MAX_PLAYERS_PER_ROOM} (Đã cứu: {voyage?.rescuedCount ?? 0}) · Quặng {resources.rawOre} · TT {resources.crystals} · Đạn {hazards?.ammoCount ?? 0}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng hành trình"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-4 gap-1 border-b border-slate-700/60 bg-slate-900/60 p-2 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('events')}
            className={`relative flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-2 transition ${
              tab === 'events'
                ? 'border-cyan-400 bg-cyan-500/20 text-white'
                : 'border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span className="truncate">Sự kiện</span>
            {activeEvent && (
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('campaign')}
            className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-2 transition ${
              tab === 'campaign'
                ? 'border-orange-400 bg-orange-500/20 text-white'
                : 'border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            <span className="truncate">Chiến dịch</span>
            {(campaign?.bossActive || campaign?.planetStopAvailable) && (
              <span className="h-2 w-2 rounded-full bg-rose-400 animate-pulse" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('drones')}
            className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-2 transition ${
              tab === 'drones'
                ? 'border-emerald-400 bg-emerald-500/20 text-white'
                : 'border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span className="truncate">Xưởng Robot ({drones.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('morale')}
            className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border px-2 transition ${
              tab === 'morale'
                ? 'border-fuchsia-400 bg-fuchsia-500/20 text-white'
                : 'border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
          >
            <HeartHandshake className="h-3.5 w-3.5" />
            <span className="truncate">Tinh thần ({Math.round(morale)})</span>
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {tab === 'events' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-700/70 bg-slate-900/65 px-4 py-3 text-xs">
                <div className="flex items-center gap-2 text-slate-200">
                  <Users className="h-4 w-4 text-emerald-300" />
                  <span>
                    Dân số tàu: <strong className="font-mono-num text-white">{players.length}/{MAX_PLAYERS_PER_ROOM}</strong>
                    {' · '}Đã giải cứu từ tàu SOS: <strong className="font-mono-num text-emerald-300">{voyage?.rescuedCount ?? 0}</strong> người
                  </span>
                </div>
                {!activeEvent && voyage?.nextEventAt && (
                  <span className="font-mono-num text-[11px] text-slate-400">
                    Sự kiện kế tiếp sau ~{Math.max(0, Math.ceil((voyage.nextEventAt - nowMs) / 1000))}s
                  </span>
                )}
              </div>

              {!activeEvent ? (
                <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/45 p-6 text-center">
                  <Radio className="mx-auto mb-2 h-8 w-8 text-slate-500" />
                  <p className="text-sm font-semibold text-slate-200">Chưa có sự kiện giữa hành trình nào</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Radar đang quét vùng không gian... Có thể gặp Bão từ, Tàu hoang SOS (tăng dân số & tài nguyên), hoặc Thương nhân du hành.
                  </p>
                </div>
              ) : activeEvent.kind === 'magnetic_storm' ? (
                <div className="rounded-xl border border-violet-400/70 bg-violet-950/35 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Zap className="h-5 w-5 text-violet-300 animate-pulse" />
                      <div>
                        <h3 className="text-sm font-bold text-white">{activeEvent.title}</h3>
                        <p className="text-xs text-violet-200/85">{activeEvent.description}</p>
                      </div>
                    </div>
                    <span className="font-mono-num rounded bg-violet-500/30 px-2 py-0.5 text-xs font-bold text-violet-100">
                      {eventLeftSec}s
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-slate-300">
                      {currentRoomId === 'comms' ? 'Bạn đang ở Phòng Liên lạc — ổn định nhanh!' : 'Khắc phục nhanh từ bảng hoặc vào Phòng Liên lạc.'}
                    </span>
                    <button
                      type="button"
                      disabled={selfIsDead}
                      onClick={() => onVoyageAction('stabilize_storm')}
                      className="min-h-[40px] rounded-lg bg-violet-500 px-4 text-xs font-bold text-white hover:bg-violet-400 disabled:opacity-50"
                    >
                      Ổn định sóng liên lạc
                    </button>
                  </div>
                </div>
              ) : activeEvent.kind === 'sos_ship' ? (
                <div className="rounded-xl border border-emerald-400/70 bg-emerald-950/35 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="h-5 w-5 text-emerald-300 animate-pulse" />
                      <div>
                        <h3 className="text-sm font-bold text-white">{activeEvent.title}</h3>
                        <p className="text-xs text-emerald-100/85">{activeEvent.description}</p>
                      </div>
                    </div>
                    <span className="font-mono-num rounded bg-emerald-500/30 px-2 py-0.5 text-xs font-bold text-emerald-100">
                      {eventLeftSec}s
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded border border-emerald-400/50 bg-emerald-900/50 px-2 py-1 font-semibold text-emerald-200">
                      +{activeEvent.survivorCount ?? 1} Phi hành gia (tăng dân số)
                    </span>
                    <span className="rounded border border-cyan-400/50 bg-cyan-900/40 px-2 py-1 font-semibold text-cyan-200">
                      +Quặng & Tinh thể hiếm
                    </span>
                    {activeEvent.hasRisk && (
                      <span className="rounded border border-rose-400/60 bg-rose-950/60 px-2 py-1 font-semibold text-rose-200">
                        ⚠ Cảnh báo: có thể mang ký sinh trùng / zombie
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-slate-300">
                      {players.length >= MAX_PLAYERS_PER_ROOM
                        ? 'Tàu đã đạt sĩ số tối đa 32 người — vẫn nhận tài nguyên.'
                        : `Còn ${MAX_PLAYERS_PER_ROOM - players.length} chỗ trống trên tàu K-8.`}
                    </span>
                    <button
                      type="button"
                      disabled={selfIsDead}
                      onClick={() => onVoyageAction('rescue_sos')}
                      className="min-h-[40px] rounded-lg bg-emerald-500 px-4 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                    >
                      Cử tàu con thoi giải cứu
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-400/70 bg-amber-950/25 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Store className="h-5 w-5 text-amber-300" />
                      <div>
                        <h3 className="text-sm font-bold text-white">{activeEvent.title}</h3>
                        <p className="text-xs text-amber-100/85">
                          {activeEvent.description} · Lượt giao dịch còn lại:{' '}
                          <strong className="font-mono-num text-amber-300">{voyage?.merchantTradesLeft ?? 0}</strong>
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-num rounded bg-amber-500/30 px-2 py-0.5 text-xs font-bold text-amber-100">
                      {eventLeftSec}s
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {MERCHANT_OFFERS.map((offer) => {
                      const canAfford = hasResourceCost(resources, offer.cost);
                      const tradesLeft = (voyage?.merchantTradesLeft ?? 0) > 0;
                      return (
                        <div
                          key={offer.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-700/70 bg-slate-900/75 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-white">{offer.label}</div>
                            <div className="text-[11px] text-amber-300">{offer.costLabel}</div>
                          </div>
                          <button
                            type="button"
                            disabled={selfIsDead || !canAfford || !tradesLeft}
                            onClick={() => onMerchantTrade(offer.id)}
                            className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                          >
                            Đổi
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'campaign' && campaign && (
            <div className="space-y-4">
              {/* 4 Galaxy Sectors */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {CAMPAIGN_SECTORS.map((sec, idx) => {
                  const isCurrent = idx === campaign.sectorIndex;
                  const isDone = idx < campaign.sectorIndex || campaign.completedChapters >= 4;
                  return (
                    <div
                      key={sec.id}
                      className={`rounded-xl border p-3 transition ${
                        isCurrent
                          ? 'bg-slate-900/90 shadow-lg'
                          : isDone
                          ? 'border-emerald-500/40 bg-emerald-950/20'
                          : 'border-slate-700/60 bg-slate-900/45 opacity-75'
                      }`}
                      style={isCurrent ? { borderColor: sec.accent } : undefined}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">
                          Chương {sec.chapter}: {sec.name}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: isCurrent ? `${sec.accent}33` : 'rgba(51,65,85,0.5)',
                            color: isCurrent ? sec.accent : isDone ? '#6ee7b7' : '#94a3b8',
                          }}
                        >
                          {isCurrent ? `${Math.round(campaign.sectorProgress)}%` : isDone ? 'Xong' : 'Chờ'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">{sec.desc}</p>
                      <div className="mt-1.5 text-[10px] text-slate-300">
                        Trùm: <strong className="text-rose-300">{sec.bossName}</strong> · Thưởng +{sec.rewardOre} Quặng, +{sec.rewardCrystals} TT
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Active Boss */}
              {campaign.bossActive && (
                <div className="rounded-xl border border-rose-500/80 bg-rose-950/40 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Crosshair className="h-5 w-5 text-rose-300 animate-pulse" />
                      <div>
                        <div className="text-sm font-bold text-white">Trùm khu vực: {campaign.bossName}</div>
                        <div className="font-mono-num text-xs text-rose-200">
                          HP: {campaign.bossHp}/{campaign.bossMaxHp}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={selfIsDead || (hazards?.ammoCount ?? 0) <= 0}
                      onClick={() => onVoyageAction('strike_boss')}
                      className="min-h-[40px] rounded-lg bg-rose-500 px-4 text-xs font-extrabold text-white hover:bg-rose-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                    >
                      Khai hỏa (1 Đạn)
                    </button>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-rose-600 to-orange-400 transition-all"
                      style={{ width: `${Math.max(0, Math.min(100, (campaign.bossHp / Math.max(1, campaign.bossMaxHp)) * 100))}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Planet landing stop */}
              {campaign.planetStopAvailable && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-400/70 bg-cyan-950/35 p-4">
                  <div>
                    <div className="text-sm font-bold text-white">Đáp xuống hành tinh / tiểu hành tinh khai thác</div>
                    <p className="text-xs text-cyan-200/85">
                      Phát hiện mỏ khoáng sản tại {sectorMeta.name}. Cử đội xuống thu thập Quặng, Tinh thể & Dầu động cơ!
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {onLandPlanet && (
                      <button
                        type="button"
                        disabled={selfIsDead}
                        onClick={onLandPlanet}
                        className="min-h-[40px] rounded-lg bg-emerald-400 px-4 text-xs font-extrabold text-slate-950 hover:bg-emerald-300 disabled:opacity-50"
                      >
                        Hạ cánh khám phá & cứu người
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={selfIsDead}
                      onClick={() => onVoyageAction('claim_planet')}
                      className="min-h-[40px] rounded-lg bg-cyan-400 px-4 text-xs font-extrabold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                    >
                      Thu thập khoáng sản
                    </button>
                  </div>
                </div>
              )}

              {/* Observatory route selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Tuyến đường Đài quan sát ({currentRoomId === 'observatory' ? 'Đang ở Đài quan sát' : 'Chọn tuyến bay'})
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ROUTE_KEYS.map((rk) => {
                    const meta = ROUTE_META[rk];
                    const active = campaign.selectedRoute === rk;
                    return (
                      <button
                        key={rk}
                        type="button"
                        disabled={selfIsDead}
                        onClick={() => onSelectRoute(rk)}
                        className={`rounded-xl border p-3 text-left transition ${
                          active
                            ? rk === 'risky_shortcut'
                              ? 'border-orange-400 bg-orange-500/20 text-white'
                              : 'border-sky-400 bg-sky-500/20 text-white'
                            : 'border-slate-700/70 bg-slate-900/60 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold">{meta.name}</span>
                          <span className="font-mono-num text-[10px] text-amber-300">
                            Quặng x{meta.oreMul} · Tốc x{meta.progressMul}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-400">{meta.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'drones' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-slate-700/70 bg-slate-900/65 px-4 py-2.5 text-xs text-slate-300">
                <span>
                  Số drone đang hoạt động: <strong className="font-mono-num text-white">{drones.length}/{MAX_DRONES_TOTAL}</strong>
                </span>
                <span>{currentRoomId === 'robotics_bay' ? 'Đang ở Xưởng Robot' : 'Chế tạo & nâng cấp từ xa'}</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {DRONE_KINDS.map((kind) => {
                  const meta = DRONE_META[kind];
                  const owned = drones.filter((d) => d.kind === kind);
                  const canBuild = drones.length < MAX_DRONES_TOTAL && hasResourceCost(resources, meta.buildCost);
                  const canUpgrade =
                    owned.some((d) => d.level < MAX_DRONE_LEVEL) && hasResourceCost(resources, meta.upgradeCost);
                  return (
                    <div
                      key={kind}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-slate-700/70 bg-slate-900/75 p-3.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold" style={{ color: meta.color }}>
                            {meta.name}
                          </span>
                          <span className="font-mono-num rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200">
                            x{owned.length}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">{meta.desc}</p>
                      </div>
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          disabled={selfIsDead || !canBuild}
                          onClick={() => onDroneAction('build', kind)}
                          className="min-h-[36px] w-full rounded-lg bg-emerald-500 px-3 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                        >
                          Chế tạo ({formatCost(meta.buildCost)})
                        </button>
                        <button
                          type="button"
                          disabled={selfIsDead || !canUpgrade}
                          onClick={() => onDroneAction('upgrade', kind)}
                          className="min-h-[34px] w-full rounded-lg border border-slate-600 bg-slate-800 px-3 text-xs font-bold text-slate-100 hover:border-cyan-400 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          Nâng cấp ({formatCost(meta.upgradeCost)})
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {drones.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Đội hình Drone đang hoạt động</h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {drones.map((d) => {
                      const meta = DRONE_META[d.kind];
                      return (
                        <div
                          key={d.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-700/60 bg-slate-900/60 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: meta.color }}
                            />
                            <span className="truncate font-semibold text-white">
                              {d.name} <span className="font-mono-num text-amber-300">Lv.{d.level}</span>
                            </span>
                          </div>
                          <span className="truncate text-[11px] text-slate-400">{d.statusLabel}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'morale' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-fuchsia-400/50 bg-fuchsia-950/25 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">Tinh thần phi hành đoàn</span>
                  <span
                    className={`font-mono-num text-lg font-extrabold ${
                      morale >= MORALE_MIN_BOOST
                        ? 'text-emerald-300'
                        : morale < MORALE_LOW_THRESHOLD
                        ? 'text-rose-300'
                        : 'text-fuchsia-200'
                    }`}
                  >
                    {Math.round(morale)}%
                  </span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-900">
                  <div
                    className={`h-full rounded-full transition-all ${
                      morale >= MORALE_MIN_BOOST
                        ? 'bg-emerald-400'
                        : morale < MORALE_LOW_THRESHOLD
                        ? 'bg-rose-400'
                        : 'bg-fuchsia-400'
                    }`}
                    style={{ width: `${Math.round(morale)}%` }}
                  />
                </div>
                <p className="text-xs text-slate-300">
                  {morale >= MORALE_MIN_BOOST
                    ? 'Hưng phấn cao! Tốc độ di chuyển +7%.'
                    : morale < MORALE_LOW_THRESHOLD
                    ? 'Căng thẳng / mệt mỏi! Tốc độ di chuyển -14%. Hãy nghỉ ngơi!'
                    : 'Trạng thái ổn định. Ca đêm, mất điện hoặc gần xác sẽ làm giảm tinh thần.'}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-700/70 bg-slate-900/65 p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Khu vực hồi tinh thần</h3>
                  <ul className="space-y-1 text-xs text-slate-400">
                    <li>• Phòng khách & Vườn Thiên (O₂): hồi nhanh nhất</li>
                    <li>• Phòng Gym, Nhà ăn, Thủy canh: hồi đều đặn</li>
                    <li>• Phòng ngủ / Ngủ đông: ngủ để tăng tinh thần mạnh</li>
                  </ul>
                  <button
                    type="button"
                    disabled={selfIsDead}
                    onClick={() => onVoyageAction('boost_morale', moraleBonusRoom ? 18 : 10)}
                    className="mt-2 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-fuchsia-500 px-4 text-xs font-extrabold text-white hover:bg-fuchsia-400 disabled:opacity-50"
                  >
                    <Sparkles className="h-4 w-4" />
                    {moraleBonusRoom ? 'Thư giãn tại phòng (+Tinh thần lớn)' : 'Nghỉ giải lao ngắn (+Tinh thần)'}
                  </button>
                </div>

                <div className="rounded-xl border border-slate-700/70 bg-slate-900/65 p-4 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Mini-game Cờ Ký Ức (thư giãn)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Nhấn đúng thứ tự biểu tượng:{' '}
                    <span className="font-bold text-amber-300">
                      {miniTarget.map((idx, i) => (
                        <span key={i} className={i < miniStep ? 'text-emerald-400' : 'text-amber-300'}>
                          {MINI_SYMBOLS[idx]}{i < miniTarget.length - 1 ? ' → ' : ''}
                        </span>
                      ))}
                    </span>
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {MINI_SYMBOLS.map((sym, idx) => (
                      <button
                        key={sym}
                        type="button"
                        disabled={selfIsDead}
                        onClick={() => handleMiniTile(idx)}
                        className="flex h-11 items-center justify-center rounded-lg border border-slate-600 bg-slate-800 text-lg font-bold text-white transition hover:border-fuchsia-400 hover:bg-fuchsia-500/20 active:scale-95 disabled:opacity-45"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                  {miniWon && (
                    <p className="text-[11px] font-semibold text-emerald-300">
                      Hoàn hảo! Tinh thần đã được hồi phục!
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
