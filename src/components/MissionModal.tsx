import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Crosshair,
  HeartPulse,
  ShieldPlus,
  Sprout,
  Utensils,
  X,
} from 'lucide-react';
import { sound } from '../game/sound';
import { checkMissionResourceCost } from '../shared/shipHazards';
import { getRoomById } from '../shared/shipLayout';
import type { RoomMissionDef, ShipHazardState } from '../shared/types';

interface MissionModalProps {
  mission: RoomMissionDef | null;
  shieldHitsLeft: number;
  maxShieldHits: number;
  hazards?: ShipHazardState | null;
  nowMs?: number;
  onClose: () => void;
  onComplete: (missionId: string) => void;
}

export function MissionModal({
  mission,
  shieldHitsLeft,
  maxShieldHits,
  hazards,
  nowMs,
  onClose,
  onComplete,
}: MissionModalProps) {
  const [doneFlash, setDoneFlash] = useState(false);
  const completedRef = useRef(false);

  useEffect(() => {
    setDoneFlash(false);
    completedRef.current = false;
  }, [mission?.id]);

  if (!mission) return null;

  const room = getRoomById(mission.roomId);

  const handleSuccess = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setDoneFlash(true);
    if (mission.type === 'recharge_shield') {
      sound.playShieldCharge();
    } else {
      sound.playRepairSuccess();
    }
    onComplete(mission.id);
    window.setTimeout(() => {
      onClose();
    }, 760);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Nhiệm vụ: ${mission.name}`}
      onClick={onClose}
    >
      <div
        className="hud-surface flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-teal-500/45 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-700/65 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rotate-45"
                style={{ backgroundColor: mission.color }}
              />
              <h2 className="font-display truncate text-base font-bold text-white sm:text-lg">
                {mission.name}
              </h2>
            </div>
            <p className="mt-0.5 truncate text-xs text-teal-200/80">
              {room?.name ?? mission.roomId} · {mission.rewardLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng nhiệm vụ"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="border-b border-slate-800/80 bg-slate-900/60 px-4 py-2 text-xs text-slate-300 sm:px-5">
          {mission.description}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {doneFlash ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
              <CheckCircle2 className="h-14 w-14 text-emerald-400" />
              <div className="font-display text-xl font-bold text-emerald-300">
                Hoàn thành nhiệm vụ!
              </div>
              <div className="text-xs text-teal-200">{mission.rewardLabel}</div>
            </div>
          ) : (() => {
            const costCheck = hazards
              ? checkMissionResourceCost(hazards, mission.type, nowMs ?? Date.now())
              : { ok: true as const };
            if (!costCheck.ok) {
              return (
                <div
                  data-testid="mission-resource-warning"
                  className="space-y-4 rounded-xl border border-amber-400/60 bg-amber-950/45 p-5 text-center"
                >
                  <div className="font-display text-base font-bold text-amber-200">
                    Chưa đủ điều kiện thực hiện
                  </div>
                  <p className="text-xs leading-relaxed text-amber-100/90">
                    {costCheck.reason}
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[44px] rounded-lg bg-amber-400 px-5 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                  >
                    Đã hiểu
                  </button>
                </div>
              );
            }
            return mission.type === 'cook' ? (
              <CookMission onSolve={handleSuccess} />
            ) : mission.type === 'heal' ? (
              <HealMission onSolve={handleSuccess} />
            ) : mission.type === 'shoot_asteroids' ? (
              <ShootAsteroidsMission onSolve={handleSuccess} />
            ) : mission.type === 'dodge_asteroids' ? (
              <DodgeAsteroidsMission onSolve={handleSuccess} />
            ) : mission.type === 'recharge_shield' ? (
              <RechargeShieldMission
                shieldHitsLeft={shieldHitsLeft}
                maxShieldHits={maxShieldHits}
                onSolve={handleSuccess}
              />
            ) : mission.type === 'oxygen_garden' ? (
              <OxygenGardenMission onSolve={handleSuccess} />
            ) : mission.type === 'ammo_reload' ? (
              <AmmoReloadMission onSolve={handleSuccess} />
            ) : mission.type === 'power_balance' ? (
              <PowerBalanceMission onSolve={handleSuccess} />
            ) : mission.type === 'reactor_boost' ? (
              <ReactorBoostMission onSolve={handleSuccess} />
            ) : mission.type === 'map_scan' ? (
              <MapScanMission onSolve={handleSuccess} />
            ) : mission.type === 'sanitize' ? (
              <SanitizeMission onSolve={handleSuccess} />
            ) : mission.type === 'lounge_coffee' ? (
              <CoffeeMission onSolve={handleSuccess} />
            ) : mission.type === 'rest_briefing' ? (
              <BriefingMission onSolve={handleSuccess} />
            ) : mission.type === 'craft_antivirus' ? (
              <CraftAntivirusMission onSolve={handleSuccess} />
            ) : mission.type === 'sort_cargo' ? (
              <SortCargoMission onSolve={handleSuccess} />
            ) : mission.type === 'hydro_harvest' ? (
              <HydroHarvestMission onSolve={handleSuccess} />
            ) : mission.type === 'gym_workout' ? (
              <GymWorkoutMission onSolve={handleSuccess} />
            ) : mission.type === 'comms_decode' ? (
              <CommsDecodeMission onSolve={handleSuccess} />
            ) : mission.type === 'collect_asteroid' ? (
              <CollectAsteroidMission onSolve={handleSuccess} />
            ) : mission.type === 'receive_supply' ? (
              <ReceiveSupplyMission onSolve={handleSuccess} />
            ) : mission.type === 'refine_ore' ? (
              <RefineOreMission onSolve={handleSuccess} />
            ) : mission.type === 'observe_stars' ? (
              <MapScanMission onSolve={handleSuccess} />
            ) : mission.type === 'sleep_pod_check' ? (
              <BriefingMission onSolve={handleSuccess} />
            ) : mission.type === 'assemble_drone' ? (
              <SortCargoMission onSolve={handleSuccess} />
            ) : mission.type === 'archive_data' ? (
              <CommsDecodeMission onSolve={handleSuccess} />
            ) : mission.type === 'purify_water' ? (
              <OxygenGardenMission onSolve={handleSuccess} />
            ) : mission.type === 'shuttle_prep' ? (
              <CollectAsteroidMission onSolve={handleSuccess} />
            ) : (
              <TurbineTuneMission onSolve={handleSuccess} />
            );
          })()}
        </div>
      </div>
    </div>
  );
}

// 1. Nấu ăn (Phòng ăn)
function CookMission({ onSolve }: { onSolve: () => void }) {
  const [step, setStep] = useState(0);
  const [heat, setHeat] = useState(32);
  const heatOk = heat >= 65 && heat <= 82;

  const ingredients = ['Rau tươi', 'Thịt hầm', 'Gia vị'];
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
        <Utensils className="h-4 w-4" />
        <span>Bước {Math.min(3, step + 1)}/3 · Chuẩn bị suất ăn phi hành đoàn</span>
      </div>

      {step < 3 ? (
        <div className="grid grid-cols-3 gap-2.5">
          {ingredients.map((item, idx) => {
            const added = idx < step;
            const next = idx === step;
            return (
              <button
                key={item}
                type="button"
                disabled={!next}
                onClick={() => {
                  sound.playRepairStep(1 + idx * 0.14);
                  setStep(idx + 1);
                }}
                className={`min-h-[76px] rounded-xl border-2 px-2 text-xs font-bold transition-all active:scale-95 ${
                  added
                    ? 'border-emerald-400 bg-emerald-950/35 text-emerald-200'
                    : next
                    ? 'border-amber-400 bg-amber-500/20 text-white hover:bg-amber-500/35'
                    : 'border-slate-700 bg-slate-900/70 text-slate-500'
                }`}
              >
                {added ? `✓ ${item}` : item}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-slate-700 bg-[#0b1322] p-4">
          <div className="flex justify-between text-xs">
            <span className="text-slate-300">Chỉnh nhiệt độ vùng vàng (65°–82°):</span>
            <span className={`font-mono-num font-bold ${heatOk ? 'text-emerald-300' : 'text-amber-300'}`}>
              {heat}°C
            </span>
          </div>
          <input
            type="range"
            min={20}
            max={100}
            value={heat}
            onChange={(e) => setHeat(Number(e.target.value))}
            className="h-2.5 w-full cursor-pointer accent-amber-400"
          />
          <button
            type="button"
            disabled={!heatOk}
            onClick={onSolve}
            className={`min-h-[48px] w-full rounded-xl text-sm font-bold ${
              heatOk
                ? 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300'
                : 'border border-slate-700 bg-slate-800 text-slate-400'
            }`}
          >
            {heatOk ? 'Hoàn tất & Dọn suất ăn nóng!' : 'Giữ nhiệt trong khoảng 65°C – 82°C'}
          </button>
        </div>
      )}
    </div>
  );
}

// 2. Khám bệnh & sơ cứu (Phòng khám)
function HealMission({ onSolve }: { onSolve: () => void }) {
  const [scanned, setScanned] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const meds = [
    { id: 'calm', name: 'Thuốc an thần', right: false },
    { id: 'oxygen', name: 'Thuốc bổ ô xi (O₂)', right: true },
    { id: 'cold', name: 'Thuốc hạ sốt', right: false },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-sky-500/40 bg-[#0b1826] p-3.5">
        <div className="flex items-center gap-2.5">
          <HeartPulse className="h-7 w-7 text-sky-400" />
          <div>
            <div className="text-xs font-bold text-white">Phi hành gia Ca trực B</div>
            <div className="text-[11px] text-sky-200">
              {scanned ? 'Chẩn đoán: Thiếu hụt ô xi nhẹ' : 'Chưa quét chỉ số sinh tồn'}
            </div>
          </div>
        </div>
        <button
          type="button"
          disabled={scanned}
          onClick={() => {
            sound.playRepairStep(1.2);
            setScanned(true);
          }}
          className="min-h-[40px] rounded-lg bg-sky-400 px-3 text-xs font-bold text-slate-950 disabled:bg-emerald-500/25 disabled:text-emerald-200"
        >
          {scanned ? 'Đã quét' : 'Quét'}
        </button>
      </div>

      {scanned && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {meds.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setPicked(m.id);
                if (m.right) {
                  sound.playRepairStep(1.4);
                  window.setTimeout(onSolve, 220);
                } else {
                  sound.playRepairError();
                }
              }}
              className={`min-h-[56px] rounded-xl border px-3 text-xs font-bold transition-colors ${
                picked === m.id && !m.right
                  ? 'border-rose-500 bg-rose-950/45 text-rose-200'
                  : 'border-slate-600 bg-slate-800 text-white hover:border-sky-400'
              }`}
            >
              {m.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// 3. Bắn thiên thạch (Phòng bắn thiên thạch)
function ShootAsteroidsMission({ onSolve }: { onSolve: () => void }) {
  const [targets, setTargets] = useState([
    { id: 0, x: 22, y: 28, alive: true },
    { id: 1, x: 72, y: 25, alive: true },
    { id: 2, x: 46, y: 55, alive: true },
    { id: 3, x: 25, y: 74, alive: true },
    { id: 4, x: 76, y: 70, alive: true },
  ]);

  const leftCount = targets.filter((t) => t.alive).length;

  useEffect(() => {
    const id = window.setInterval(() => {
      setTargets((prev) =>
        prev.map((t, i) => ({
          ...t,
          x: Math.max(12, Math.min(88, t.x + Math.sin(Date.now() / 420 + i * 2) * 1.4)),
          y: Math.max(15, Math.min(85, t.y + Math.cos(Date.now() / 510 + i * 1.5) * 1.1)),
        }))
      );
    }, 60);
    return () => window.clearInterval(id);
  }, []);

  const shoot = (tid: number) => {
    sound.playLaserShot();
    setTargets((prev) => {
      const next = prev.map((t) => (t.id === tid ? { ...t, alive: false } : t));
      if (next.every((t) => !t.alive)) {
        window.setTimeout(onSolve, 200);
      }
      return next;
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span className="flex items-center gap-1.5">
          <Crosshair className="h-4 w-4 text-rose-400" />
          Chạm bắn vỡ hết 5 thiên thạch
        </span>
        <span className="font-mono-num font-bold text-rose-300">Còn {leftCount}/5</span>
      </div>
      <div className="relative h-[235px] w-full overflow-hidden rounded-xl border border-rose-500/45 bg-[#070d18]">
        {targets.map(
          (t) =>
            t.alive && (
              <button
                key={t.id}
                type="button"
                onClick={() => shoot(t.id)}
                aria-label={`Bắn thiên thạch ${t.id + 1}`}
                style={{ left: `${t.x}%`, top: `${t.y}%` }}
                className="absolute flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-rose-400 bg-stone-700 text-lg shadow-[0_0_14px_rgba(244,63,94,0.65)] transition-transform active:scale-75"
              >
                ☄
              </button>
            )
        )}
      </div>
    </div>
  );
}

// 4. Né thiên thạch (Phòng điều khiển tàu)
function DodgeAsteroidsMission({ onSolve }: { onSolve: () => void }) {
  const [lane, setLane] = useState(1); // 0 top, 1 mid, 2 bottom
  const [wave, setWave] = useState(0);
  const [dangerLane, setDangerLane] = useState(1);

  useEffect(() => {
    const id = window.setInterval(() => {
      setWave((prev) => {
        if (prev >= 4) return prev;
        const nextWave = prev + 1;
        setDangerLane((d) => (d + 1 + (nextWave % 2)) % 3);
        return nextWave;
      });
    }, 950);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (wave >= 4 && lane !== dangerLane) {
      window.setTimeout(onSolve, 220);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wave, lane, dangerLane]);

  const labels = ['Làn trên', 'Làn giữa', 'Làn dưới'];
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-300">
        <span>Đổi làn để mũi tàu né khối đỏ đang lao tới:</span>
        <span className="font-mono-num font-bold text-sky-300">{wave}/4 đợt</span>
      </div>

      <div className="space-y-2 rounded-xl border border-slate-700 bg-[#07101c] p-3">
        {[0, 1, 2].map((l) => {
          const hasShip = lane === l;
          const hasRock = dangerLane === l;
          return (
            <div
              key={l}
              className={`flex h-14 items-center justify-between rounded-lg border px-3 ${
                hasRock ? 'border-rose-500/60 bg-rose-950/35' : 'border-slate-700/60 bg-slate-900/60'
              }`}
            >
              <span className="text-lg">{hasShip ? '🚀' : '·'}</span>
              <span className="text-[11px] text-slate-400">{labels[l]}</span>
              <span className="text-lg">{hasRock ? '☄' : ''}</span>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => {
              sound.playClick();
              setLane(l);
            }}
            className={`min-h-[46px] rounded-xl border text-xs font-bold ${
              lane === l
                ? 'border-sky-300 bg-sky-400 text-slate-950'
                : 'border-slate-600 bg-slate-800 text-white'
            }`}
          >
            {labels[l]}
          </button>
        ))}
      </div>
    </div>
  );
}

// 5. Sinh & nạp lớp khiên (Phòng điều chỉnh & vá lá chắn — 1 layer = 2 hits!)
function RechargeShieldMission({
  shieldHitsLeft,
  maxShieldHits,
  onSolve,
}: {
  shieldHitsLeft: number;
  maxShieldHits: number;
  onSolve: () => void;
}) {
  const [charged, setCharged] = useState<boolean[]>([false, false, false, false]);
  const count = charged.filter(Boolean).length;

  const tapCrystal = (i: number) => {
    if (charged[i]) return;
    sound.playRepairStep(1 + i * 0.14);
    const next = charged.map((v, idx) => (idx === i ? true : v));
    setCharged(next);
    if (next.every(Boolean)) {
      window.setTimeout(onSolve, 220);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-cyan-500/45 bg-cyan-950/25 px-3.5 py-2.5 text-xs">
        <span className="flex items-center gap-2 font-semibold text-cyan-100">
          <ShieldPlus className="h-4 w-4 text-cyan-300" />
          Năng lượng khiên hiện tại
        </span>
        <span className="font-mono-num font-bold text-cyan-200">
          {shieldHitsLeft}/{maxShieldHits} lần chắn
        </span>
      </div>

      <p className="text-center text-xs text-slate-300">
        Chạm đầy 4 tinh thể để sinh thêm <strong>1 lớp khiên</strong> (chắn được 2 thiên thạch):
      </p>

      <div className="grid grid-cols-2 gap-3">
        {charged.map((on, i) => (
          <button
            key={i}
            type="button"
            onClick={() => tapCrystal(i)}
            className={`min-h-[78px] rounded-xl border-2 text-sm font-bold transition-all active:scale-95 ${
              on
                ? 'border-cyan-300 bg-cyan-400/30 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.4)]'
                : 'border-slate-600 bg-slate-900 text-slate-300 hover:border-cyan-400'
            }`}
          >
            {on ? '◆ Đã nạp đầy' : `◇ Tinh thể ${i + 1}`}
          </button>
        ))}
      </div>
      <div className="text-center font-mono-num text-xs text-cyan-200">{count}/4 tụ đã kích hoạt</div>
    </div>
  );
}

// 6. Chăm cây & tạo ô xi (Phòng thiên)
function OxygenGardenMission({ onSolve }: { onSolve: () => void }) {
  const [watered, setWatered] = useState([false, false, false]);
  const tap = (i: number) => {
    if (watered[i]) return;
    sound.playRepairStep(1.1 + i * 0.12);
    const next = watered.map((v, idx) => (idx === i ? true : v));
    setWatered(next);
    if (next.every(Boolean)) {
      window.setTimeout(onSolve, 220);
    }
  };
  return (
    <div className="space-y-4 text-center">
      <div className="flex items-center justify-center gap-2 text-xs font-semibold text-emerald-300">
        <Sprout className="h-4 w-4" />
        <span>Chạm tưới cả 3 bồn sen để tăng áp suất ô xi toàn tàu</span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {watered.map((ok, i) => (
          <button
            key={i}
            type="button"
            onClick={() => tap(i)}
            className={`min-h-[96px] rounded-xl border-2 text-sm font-bold transition-all active:scale-95 ${
              ok
                ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                : 'border-slate-600 bg-slate-900 text-slate-200 hover:border-emerald-400'
            }`}
          >
            {ok ? '🌸 Tươi tốt' : '💧 Tưới cây'}
          </button>
        ))}
      </div>
    </div>
  );
}

// 7. Nạp đạn phòng thủ
function AmmoReloadMission({ onSolve }: { onSolve: () => void }) {
  const [loaded, setLoaded] = useState([false, false, false, false]);
  const load = (i: number) => {
    if (loaded[i]) return;
    sound.playRepairStep(0.95 + i * 0.15);
    const next = loaded.map((v, idx) => (idx === i ? true : v));
    setLoaded(next);
    if (next.every(Boolean)) window.setTimeout(onSolve, 180);
  };
  return (
    <div className="grid grid-cols-4 gap-2.5">
      {loaded.map((ok, i) => (
        <button
          key={i}
          type="button"
          onClick={() => load(i)}
          className={`min-h-[96px] rounded-xl border-2 text-xs font-bold ${
            ok ? 'border-emerald-400 bg-emerald-950/35 text-emerald-200' : 'border-rose-500/70 bg-slate-900 text-rose-200'
          }`}
        >
          {ok ? '✓ ĐẠN' : 'NẠP'}
        </button>
      ))}
    </div>
  );
}

// 8. Chia điện (balance 3 bars to >= 70)
function PowerBalanceMission({ onSolve }: { onSolve: () => void }) {
  const [vals, setVals] = useState([45, 50, 40]);
  const labels = ['Lá chắn', 'Ô xi', 'Động cơ'];
  const allOk = vals.every((v) => v >= 70 && v <= 90);
  return (
    <div className="space-y-3">
      {vals.map((v, i) => (
        <label key={i} className="block space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-slate-300">{labels[i]} (cần 70%–90%)</span>
            <span className={`font-mono-num font-bold ${v >= 70 && v <= 90 ? 'text-emerald-300' : 'text-amber-300'}`}>
              {v}%
            </span>
          </div>
          <input
            type="range"
            min={20}
            max={100}
            value={v}
            onChange={(e) => setVals((prev) => prev.map((x, idx) => (idx === i ? Number(e.target.value) : x)))}
            className="h-2 w-full accent-amber-400"
          />
        </label>
      ))}
      <button
        type="button"
        disabled={!allOk}
        onClick={onSolve}
        className={`min-h-[46px] w-full rounded-xl text-sm font-bold ${
          allOk ? 'bg-emerald-400 text-emerald-950' : 'bg-slate-800 text-slate-400'
        }`}
      >
        {allOk ? 'Xác nhận cân bằng điện!' : 'Đưa cả 3 hệ thống vào vùng 70–90%'}
      </button>
    </div>
  );
}

// 9. Tăng áp lò phản ứng
function ReactorBoostMission({ onSolve }: { onSolve: () => void }) {
  const [a, setA] = useState(30);
  const [b, setB] = useState(25);
  const ok = a >= 72 && a <= 88 && b >= 72 && b <= 88;
  return (
    <div className="space-y-4">
      {[
        { label: 'Lò A (72–88%)', val: a, set: setA },
        { label: 'Lò B (72–88%)', val: b, set: setB },
      ].map((r) => (
        <label key={r.label} className="block space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-slate-300">{r.label}</span>
            <span className="font-mono-num font-bold text-orange-300">{r.val}%</span>
          </div>
          <input
            type="range"
            min={10}
            max={100}
            value={r.val}
            onChange={(e) => r.set(Number(e.target.value))}
            className="h-2.5 w-full accent-orange-400"
          />
        </label>
      ))}
      <button
        type="button"
        disabled={!ok}
        onClick={onSolve}
        className={`min-h-[46px] w-full rounded-xl text-sm font-bold ${
          ok ? 'bg-emerald-400 text-emerald-950' : 'bg-slate-800 text-slate-400'
        }`}
      >
        {ok ? 'Kích hoạt tăng áp!' : 'Giữ cả hai lò trong vùng vàng'}
      </button>
    </div>
  );
}

// 10. Quét radar thiên thạch
function MapScanMission({ onSolve }: { onSolve: () => void }) {
  const [locked, setLocked] = useState([false, false, false]);
  const coords = [
    { x: 25, y: 35 },
    { x: 65, y: 30 },
    { x: 52, y: 72 },
  ];
  const tap = (i: number) => {
    if (locked[i]) return;
    sound.playRepairStep(1.2 + i * 0.15);
    const next = locked.map((v, idx) => (idx === i ? true : v));
    setLocked(next);
    if (next.every(Boolean)) window.setTimeout(onSolve, 220);
  };
  return (
    <div className="relative h-[220px] w-full overflow-hidden rounded-full border-2 border-cyan-500/50 bg-[#061522] mx-auto max-w-[220px]">
      {coords.map((c, i) => (
        <button
          key={i}
          type="button"
          onClick={() => tap(i)}
          style={{ left: `${c.x}%`, top: `${c.y}%` }}
          className={`absolute h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 text-xs font-bold ${
            locked[i]
              ? 'border-emerald-300 bg-emerald-400 text-emerald-950'
              : 'animate-pulse border-cyan-300 bg-cyan-500/60 text-white'
          }`}
        >
          {locked[i] ? '✓' : '◎'}
        </button>
      ))}
    </div>
  );
}

// 11. Khử khuẩn buồng tàu
function SanitizeMission({ onSolve }: { onSolve: () => void }) {
  const [spots, setSpots] = useState([true, true, true, true, true]);
  const clean = (i: number) => {
    if (!spots[i]) return;
    sound.playRepairStep(1.2);
    const next = spots.map((v, idx) => (idx === i ? false : v));
    setSpots(next);
    if (next.every((v) => !v)) window.setTimeout(onSolve, 200);
  };
  return (
    <div className="grid grid-cols-5 gap-2">
      {spots.map((dirty, i) => (
        <button
          key={i}
          type="button"
          onClick={() => clean(i)}
          className={`min-h-[82px] rounded-xl border-2 text-xs font-bold ${
            dirty ? 'border-lime-400 bg-lime-950/40 text-lime-200' : 'border-emerald-400 bg-emerald-950/30 text-emerald-300'
          }`}
        >
          {dirty ? 'XỊT' : 'SẠCH'}
        </button>
      ))}
    </div>
  );
}

// 12. Pha cà phê (Phòng khách)
function CoffeeMission({ onSolve }: { onSolve: () => void }) {
  const [step, setStep] = useState(0);
  const steps = ['Xay hạt', 'Rót nước nóng', 'Thêm sữa'];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2.5">
        {steps.map((label, i) => (
          <button
            key={label}
            type="button"
            disabled={i !== step}
            onClick={() => {
              sound.playRepairStep(1 + i * 0.2);
              if (i === 2) {
                setStep(3);
                window.setTimeout(onSolve, 200);
              } else {
                setStep(i + 1);
              }
            }}
            className={`min-h-[80px] rounded-xl border-2 text-xs font-bold ${
              i < step
                ? 'border-emerald-400 bg-emerald-950/35 text-emerald-200'
                : i === step
                ? 'border-teal-300 bg-teal-500/25 text-white'
                : 'border-slate-700 bg-slate-900 text-slate-500'
            }`}
          >
            {i < step ? `✓ ${label}` : label}
          </button>
        ))}
      </div>
    </div>
  );
}

// 13. Điểm danh ca trực (Phòng ngủ)
function BriefingMission({ onSolve }: { onSolve: () => void }) {
  const [checked, setChecked] = useState([false, false, false, false]);
  const toggle = (i: number) => {
    const next = checked.map((v, idx) => (idx === i ? true : v));
    sound.playClick();
    setChecked(next);
    if (next.every(Boolean)) window.setTimeout(onSolve, 200);
  };
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {['Khoang 01', 'Khoang 02', 'Khoang 03', 'Khoang 04'].map((b, i) => (
        <button
          key={b}
          type="button"
          onClick={() => toggle(i)}
          className={`min-h-[64px] rounded-xl border-2 text-xs font-bold ${
            checked[i] ? 'border-emerald-400 bg-emerald-950/30 text-emerald-200' : 'border-slate-600 bg-slate-900 text-white'
          }`}
        >
          {checked[i] ? `✓ ${b}` : b}
        </button>
      ))}
    </div>
  );
}

// 14. Chỉnh tuabin phụ (Động cơ phụ 1/2/3)
function TurbineTuneMission({ onSolve }: { onSolve: () => void }) {
  const [pos, setPos] = useState(10);
  const dirRef = useRef(1);
  const inZone = pos >= 40 && pos <= 65;

  useEffect(() => {
    const id = window.setInterval(() => {
      setPos((p) => {
        const next = p + dirRef.current * 4.5;
        if (next >= 95) dirRef.current = -1;
        if (next <= 5) dirRef.current = 1;
        return Math.max(5, Math.min(95, next));
      });
    }, 45);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="space-y-4">
      <div className="relative h-12 w-full overflow-hidden rounded-xl border border-slate-600 bg-slate-950">
        <div
          className="absolute top-0 bottom-0 bg-emerald-500/35 border-x border-emerald-400"
          style={{ left: '40%', width: '25%' }}
        />
        <div
          className="absolute top-1 bottom-1 w-2.5 -translate-x-1/2 rounded-full bg-amber-300 shadow-[0_0_12px_rgba(252,211,77,0.9)]"
          style={{ left: `${pos}%` }}
        />
      </div>
      <button
        type="button"
        onClick={() => {
          if (inZone) {
            sound.playRepairStep(1.4);
            onSolve();
          } else {
            sound.playRepairError();
          }
        }}
        className="min-h-[48px] w-full rounded-xl bg-amber-400 text-sm font-extrabold text-slate-950 hover:bg-amber-300 active:scale-95"
      >
        Chốt tốc độ khi kim vào vùng xanh!
      </button>
    </div>
  );
}

// 15. Pha chế thuốc kháng virus (Phòng thí nghiệm)
function CraftAntivirusMission({ onSolve }: { onSolve: () => void }) {
  const [step, setStep] = useState(0);
  const steps = ['Mẫu sinh học', 'Dung môi xanh', 'Kháng thể C'];
  return (
    <div className="space-y-3">
      <div className="text-center text-xs font-semibold text-emerald-300">
        Pha theo thứ tự để tạo 3 bình xịt kháng virus & định vị ổ dịch
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {steps.map((label, i) => (
          <button
            key={label}
            type="button"
            disabled={i !== step}
            onClick={() => {
              sound.playRepairStep(1.1 + i * 0.16);
              if (i === 2) {
                setStep(3);
                window.setTimeout(onSolve, 200);
              } else {
                setStep(i + 1);
              }
            }}
            className={`min-h-[82px] rounded-xl border-2 px-2 text-xs font-bold ${
              i < step
                ? 'border-emerald-400 bg-emerald-950/40 text-emerald-200'
                : i === step
                ? 'border-lime-300 bg-emerald-500/25 text-white'
                : 'border-slate-700 bg-slate-900 text-slate-500'
            }`}
          >
            {i < step ? `✓ ${label}` : label}
          </button>
        ))}
      </div>
    </div>
  );
}

// 16. Phân loại hàng tiếp tế (Kho hàng)
function SortCargoMission({ onSolve }: { onSolve: () => void }) {
  const [sorted, setSorted] = useState([false, false, false, false]);
  const items = ['Lương thực', 'Băng đạn', 'Thuốc xịt', 'Pin dự phòng'];
  const tap = (i: number) => {
    if (sorted[i]) return;
    sound.playClick();
    const next = sorted.map((v, idx) => (idx === i ? true : v));
    setSorted(next);
    if (next.every(Boolean)) window.setTimeout(onSolve, 180);
  };
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {items.map((item, i) => (
        <button
          key={item}
          type="button"
          onClick={() => tap(i)}
          className={`min-h-[68px] rounded-xl border-2 text-xs font-bold ${
            sorted[i]
              ? 'border-emerald-400 bg-emerald-950/35 text-emerald-200'
              : 'border-amber-500/60 bg-slate-900 text-amber-200 hover:bg-amber-500/20'
          }`}
        >
          {sorted[i] ? `✓ Đã xếp: ${item}` : `Xếp: ${item}`}
        </button>
      ))}
    </div>
  );
}

// 17. Thu hoạch rau thủy canh (Nhà kính)
function HydroHarvestMission({ onSolve }: { onSolve: () => void }) {
  const [picked, setPicked] = useState([false, false, false, false]);
  const tap = (i: number) => {
    if (picked[i]) return;
    sound.playRepairStep(1.15 + i * 0.12);
    const next = picked.map((v, idx) => (idx === i ? true : v));
    setPicked(next);
    if (next.every(Boolean)) window.setTimeout(onSolve, 200);
  };
  return (
    <div className="space-y-3 text-center">
      <div className="text-xs font-semibold text-lime-300">
        Chạm thu hoạch đủ 4 luống rau sạch cho bữa ăn & bổ sung ô xi
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {picked.map((ok, i) => (
          <button
            key={i}
            type="button"
            onClick={() => tap(i)}
            className={`min-h-[76px] rounded-xl border-2 text-sm font-bold ${
              ok
                ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                : 'border-lime-500/60 bg-slate-900 text-lime-200 hover:bg-lime-500/20'
            }`}
          >
            {ok ? '✓ Đã thu hoạch' : `🥬 Luống ${i + 1}`}
          </button>
        ))}
      </div>
    </div>
  );
}

// 18. Tập thể lực phục hồi (Phòng tập)
function GymWorkoutMission({ onSolve }: { onSolve: () => void }) {
  const [reps, setReps] = useState(0);
  const target = 6;
  const push = () => {
    sound.playRepairStep(0.9 + reps * 0.12);
    const next = reps + 1;
    setReps(next);
    if (next >= target) window.setTimeout(onSolve, 180);
  };
  return (
    <div className="space-y-4 text-center">
      <div className="text-xs font-semibold text-purple-200">
        Nhấn nhịp đều {target} lần để phục hồi thể lực & máu nhanh chóng
      </div>
      <div className="mx-auto h-3 w-full max-w-xs overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full bg-purple-400 transition-all"
          style={{ width: `${(reps / target) * 100}%` }}
        />
      </div>
      <button
        type="button"
        onClick={push}
        className="min-h-[60px] w-full rounded-xl bg-purple-500 text-base font-extrabold text-white shadow-lg hover:bg-purple-400 active:scale-95"
      >
        Đẩy tạ ({reps}/{target})
      </button>
    </div>
  );
}

// 19. Giải mã tín hiệu & dò ổ virus (Phòng liên lạc)
function CommsDecodeMission({ onSolve }: { onSolve: () => void }) {
  const [freq, setFreq] = useState(32);
  const target = 74;
  const locked = Math.abs(freq - target) <= 6;
  return (
    <div className="space-y-4">
      <div className="flex justify-between text-xs">
        <span className="text-cyan-200">Chỉnh tần số về vùng {target} MHz (±6) để quét ổ virus:</span>
        <span className={`font-mono-num font-bold ${locked ? 'text-emerald-300' : 'text-cyan-300'}`}>
          {freq} MHz
        </span>
      </div>
      <input
        type="range"
        min={10}
        max={100}
        value={freq}
        onChange={(e) => setFreq(Number(e.target.value))}
        className="h-2.5 w-full cursor-pointer accent-cyan-400"
      />
      <button
        type="button"
        disabled={!locked}
        onClick={onSolve}
        className={`min-h-[48px] w-full rounded-xl text-sm font-bold ${
          locked ? 'bg-emerald-400 text-emerald-950' : 'bg-slate-800 text-slate-400'
        }`}
      >
        {locked ? 'Khóa sóng & Định vị ổ virus!' : 'Dịch thanh trượt gần 74 MHz'}
      </button>
    </div>
  );
}

// 20. Thu thập quặng thiên thạch (Phòng thu thập thiên thạch)
function CollectAsteroidMission({ onSolve }: { onSolve: () => void }) {
  const [chunks, setChunks] = useState([false, false, false, false]);
  const doneCount = chunks.filter(Boolean).length;
  const mine = (i: number) => {
    if (chunks[i]) return;
    sound.playRepairStep(0.95 + i * 0.14);
    const next = chunks.map((v, idx) => (idx === i ? true : v));
    setChunks(next);
    if (next.every(Boolean)) window.setTimeout(onSolve, 200);
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-orange-200">
        <span>Chạm gắp đủ 4 mảnh thiên thạch thô đưa vào kho điều chế:</span>
        <span className="font-mono-num font-bold">{doneCount}/4</span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {chunks.map((collected, i) => (
          <button
            key={i}
            type="button"
            onClick={() => mine(i)}
            className={`min-h-[78px] rounded-xl border-2 text-sm font-bold transition-all active:scale-95 ${
              collected
                ? 'border-emerald-400 bg-emerald-950/35 text-emerald-200'
                : 'border-orange-400/70 bg-slate-900 text-orange-200 hover:bg-orange-500/20'
            }`}
          >
            {collected ? '✓ Đã thu thập' : `☄ Mảnh quặng ${i + 1}`}
          </button>
        ))}
      </div>
    </div>
  );
}

// 21. Nhận hàng tàu tiếp tế (Phòng nhận hàng tàu tiếp tế)
function ReceiveSupplyMission({ onSolve }: { onSolve: () => void }) {
  const [docked, setDocked] = useState(false);
  const [unloaded, setUnloaded] = useState([false, false, false]);
  const labels = ['Thùng tiếp tế', 'Lương thực', 'Túi y tế'];

  const unload = (i: number) => {
    if (!docked || unloaded[i]) return;
    sound.playRepairStep(1.1 + i * 0.15);
    const next = unloaded.map((v, idx) => (idx === i ? true : v));
    setUnloaded(next);
    if (next.every(Boolean)) window.setTimeout(onSolve, 200);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-sky-500/45 bg-sky-950/30 p-3">
        <div className="text-xs font-semibold text-sky-100">
          {docked ? 'Tàu tiếp tế đã neo đậu — hãy dỡ 3 lô hàng' : 'Xác nhận mở cổng neo tàu tiếp tế'}
        </div>
        <button
          type="button"
          disabled={docked}
          onClick={() => {
            sound.playClick();
            setDocked(true);
          }}
          className="min-h-[40px] shrink-0 rounded-lg bg-sky-400 px-3 text-xs font-bold text-slate-950 disabled:bg-emerald-500/25 disabled:text-emerald-200"
        >
          {docked ? 'Đã neo' : 'Mở cổng'}
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {labels.map((label, i) => (
          <button
            key={label}
            type="button"
            disabled={!docked || unloaded[i]}
            onClick={() => unload(i)}
            className={`min-h-[78px] rounded-xl border-2 px-2 text-xs font-bold transition-all active:scale-95 ${
              unloaded[i]
                ? 'border-emerald-400 bg-emerald-950/35 text-emerald-200'
                : docked
                ? 'border-sky-400/80 bg-slate-900 text-sky-100 hover:bg-sky-500/20'
                : 'border-slate-700 bg-slate-900/60 text-slate-500'
            }`}
          >
            {unloaded[i] ? `✓ ${label}` : label}
          </button>
        ))}
      </div>
    </div>
  );
}

// 22. Điều chế thiên thạch (Phòng điều chế thiên thạch)
function RefineOreMission({ onSolve }: { onSolve: () => void }) {
  const [loadedOre, setLoadedOre] = useState(false);
  const [temp, setTemp] = useState(30);
  const tempOk = temp >= 68 && temp <= 86;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-xl border border-amber-500/45 bg-amber-950/25 p-3">
        <div className="text-xs font-semibold text-amber-100">
          {loadedOre ? 'Đã nạp 1 Quặng thô vào lò điều chế' : 'Nạp 1 Quặng thô để tách Tinh thể, Dầu & Đạn'}
        </div>
        <button
          type="button"
          disabled={loadedOre}
          onClick={() => {
            sound.playRepairStep(1.05);
            setLoadedOre(true);
          }}
          className="min-h-[40px] shrink-0 rounded-lg bg-amber-400 px-3 text-xs font-bold text-slate-950 disabled:bg-emerald-500/25 disabled:text-emerald-200"
        >
          {loadedOre ? 'Đã nạp' : 'Nạp quặng'}
        </button>
      </div>

      <label className="block space-y-1.5 rounded-xl border border-slate-700 bg-[#0b1322] p-3.5">
        <div className="flex justify-between text-xs">
          <span className="text-slate-300">Nhiệt độ lò điều chế (cần 68%–86%):</span>
          <span className={`font-mono-num font-bold ${tempOk ? 'text-emerald-300' : 'text-amber-300'}`}>
            {temp}%
          </span>
        </div>
        <input
          type="range"
          min={10}
          max={100}
          disabled={!loadedOre}
          value={temp}
          onChange={(e) => setTemp(Number(e.target.value))}
          className="h-2.5 w-full cursor-pointer accent-amber-400 disabled:opacity-40"
        />
      </label>

      <button
        type="button"
        disabled={!loadedOre || !tempOk}
        onClick={onSolve}
        className={`min-h-[48px] w-full rounded-xl text-sm font-bold ${
          loadedOre && tempOk
            ? 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300'
            : 'bg-slate-800 text-slate-400'
        }`}
      >
        {loadedOre && tempOk
          ? 'Tinh chế ra Tinh thể, Dầu & Đạn!'
          : !loadedOre
          ? 'Hãy nạp quặng thô trước'
          : 'Chỉnh nhiệt lò vào vùng 68%–86%'}
      </button>
    </div>
  );
}

