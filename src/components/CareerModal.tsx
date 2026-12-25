import { useState } from 'react';
import { Award, Check, Coins, ShoppingBag, Sparkles, Shield, X } from 'lucide-react';
import {
  ACHIEVEMENT_MEDALS,
  PET_CATALOG,
  SUIT_SKIN_CATALOG,
  TRAIL_CATALOG,
  type CareerProfile,
} from '../shared/careerAndCosmetics';
import { getRankForPoints } from '../shared/crewProgress';

interface CareerModalProps {
  open: boolean;
  onClose: () => void;
  profile: CareerProfile;
  onPurchaseOrEquip: (category: 'pet' | 'trail' | 'skin', id: string) => void;
  waveDefenseActive?: boolean;
  waveDefenseWave?: number;
  onToggleWaveDefense?: () => void;
}

export function CareerModal({
  open,
  onClose,
  profile,
  onPurchaseOrEquip,
  waveDefenseActive,
  waveDefenseWave,
  onToggleWaveDefense,
}: CareerModalProps) {
  const [tab, setTab] = useState<'stats' | 'medals' | 'shop'>('shop');
  if (!open) return null;

  const rank = getRankForPoints(profile.stats.rankPoints);
  const unlockedMedalCount = ACHIEVEMENT_MEDALS.filter((m) => {
    const p = m.progress(profile.stats);
    return p.value >= p.target;
  }).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden rounded-2xl border border-cyan-500/35 bg-[#09111f]/95 shadow-2xl shadow-cyan-950/60"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-700/70 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Award className="h-5 w-5 shrink-0 text-amber-400" />
            <div className="min-w-0">
              <h2 className="truncate font-['Chakra_Petch'] text-base sm:text-lg font-bold tracking-wide text-slate-100">
                Hồ sơ & Ngoại trang K-8
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {rank.label} · {unlockedMedalCount}/{ACHIEVEMENT_MEDALS.length} huy chương
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-950/50 px-2.5 py-1 text-xs font-bold text-amber-300 font-['JetBrains_Mono']">
              <Coins className="h-3.5 w-3.5" />
              {profile.coins}
            </div>
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
              aria-label="Đóng"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tab bar */}
        <div className="flex gap-1 border-b border-slate-800 bg-slate-900/60 px-3 py-2">
          <button
            onClick={() => setTab('shop')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'shop' ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" /> Ngoại trang & Pet
          </button>
          <button
            onClick={() => setTab('medals')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'medals' ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Award className="h-3.5 w-3.5" /> Huy chương ({unlockedMedalCount})
          </button>
          <button
            onClick={() => setTab('stats')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'stats' ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> Thành tích
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4">
          {tab === 'shop' && (
            <>
              <section>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
                  Pet Bay Đi Theo
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PET_CATALOG.map((item) => {
                    const owned = profile.unlockedPets.includes(item.id);
                    const equipped = profile.equippedPet === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => onPurchaseOrEquip('pet', item.id)}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-all ${
                          equipped
                            ? 'border-cyan-400 bg-cyan-950/45'
                            : 'border-slate-700/80 bg-slate-900/60 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xl shrink-0">{item.icon}</span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-100 truncate">{item.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">{item.desc}</div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-bold ${
                            equipped
                              ? 'bg-cyan-500/30 text-cyan-200'
                              : owned
                              ? 'bg-slate-700 text-slate-200'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                          }`}
                        >
                          {equipped ? <Check className="h-3 w-3 inline" /> : owned ? 'Trang bị' : `${item.costCoins} xu`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                  Vệt Chân Khi Chạy
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {TRAIL_CATALOG.map((item) => {
                    const owned = profile.unlockedTrails.includes(item.id);
                    const equipped = profile.equippedTrail === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => onPurchaseOrEquip('trail', item.id)}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-all ${
                          equipped
                            ? 'border-amber-400 bg-amber-950/35'
                            : 'border-slate-700/80 bg-slate-900/60 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xl shrink-0">{item.icon}</span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-100 truncate">{item.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">{item.desc}</div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-bold ${
                            equipped
                              ? 'bg-amber-500/30 text-amber-200'
                              : owned
                              ? 'bg-slate-700 text-slate-200'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                          }`}
                        >
                          {equipped ? <Check className="h-3 w-3 inline" /> : owned ? 'Trang bị' : `${item.costCoins} xu`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-purple-300">
                  Viền Đồ Bảo Hộ
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SUIT_SKIN_CATALOG.map((item) => {
                    const owned = profile.unlockedSkins.includes(item.id);
                    const equipped = profile.equippedSkin === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => onPurchaseOrEquip('skin', item.id)}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition-all ${
                          equipped
                            ? 'border-purple-400 bg-purple-950/35'
                            : 'border-slate-700/80 bg-slate-900/60 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xl shrink-0">{item.icon}</span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-100 truncate">{item.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">{item.desc}</div>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-bold ${
                            equipped
                              ? 'bg-purple-500/30 text-purple-200'
                              : owned
                              ? 'bg-slate-700 text-slate-200'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                          }`}
                        >
                          {equipped ? <Check className="h-3 w-3 inline" /> : owned ? 'Trang bị' : `${item.costCoins} xu`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {tab === 'medals' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ACHIEVEMENT_MEDALS.map((m) => {
                const p = m.progress(profile.stats);
                const unlocked = p.value >= p.target;
                const pct = Math.min(100, Math.round((p.value / Math.max(1, p.target)) * 100));
                return (
                  <div
                    key={m.id}
                    className={`rounded-xl border p-3 ${
                      unlocked
                        ? 'border-amber-400/50 bg-amber-950/25'
                        : 'border-slate-800 bg-slate-900/50 opacity-80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">{m.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                          <span className="truncate">{m.name}</span>
                          {unlocked && <span className="text-[10px] text-amber-300">✓</span>}
                        </div>
                        <div className="text-[10px] text-slate-400">{m.desc}</div>
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, backgroundColor: unlocked ? m.color : '#475569' }}
                      />
                    </div>
                    <div className="mt-1 text-right text-[10px] font-['JetBrains_Mono'] text-slate-400">
                      {Math.min(p.value, p.target)}/{p.target}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'stats' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[
                  { label: 'Trận đã chơi', val: profile.stats.matchesPlayed },
                  { label: 'Trận thắng', val: profile.stats.matchesWon },
                  { label: 'Địch đã hạ', val: profile.stats.enemiesDefeated },
                  { label: 'Thiên thạch hạ/né', val: profile.stats.asteroidsCleared },
                  { label: 'Đám cháy đã dập', val: profile.stats.firesExtinguished },
                  { label: 'Người đã cứu', val: profile.stats.survivorsRescued },
                  { label: 'Kỷ lục Thủ thành', val: `Đợt ${profile.stats.bestWave}` },
                  { label: 'Tổng lương', val: `${profile.stats.totalCreditsEarned}đ` },
                  { label: 'Điểm cấp bậc', val: profile.stats.rankPoints },
                ].map((row) => (
                  <div key={row.label} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                    <div className="text-[10px] text-slate-400">{row.label}</div>
                    <div className="mt-0.5 font-['JetBrains_Mono'] text-base font-bold text-slate-100">
                      {row.val}
                    </div>
                  </div>
                ))}
              </div>

              {onToggleWaveDefense && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-400/40 bg-indigo-950/35 p-3">
                  <div className="flex items-center gap-2.5">
                    <Shield className="h-5 w-5 text-indigo-300 shrink-0" />
                    <div>
                      <div className="text-xs font-bold text-indigo-100">
                        Chế độ Thủ thành theo đợt (Wave Defense)
                      </div>
                      <div className="text-[10px] text-indigo-300/80">
                        {waveDefenseActive
                          ? `Đang chiến đấu Đợt ${waveDefenseWave ?? 1} — nhiều phần thưởng & soái hạm!`
                          : 'Đánh liên tiếp các đợt tàu cướp biển & cháy khoang tăng dần độ khó.'}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      onToggleWaveDefense();
                      onClose();
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                      waveDefenseActive
                        ? 'bg-rose-600 hover:bg-rose-500 text-white'
                        : 'bg-indigo-500 hover:bg-indigo-400 text-white'
                    }`}
                  >
                    {waveDefenseActive ? 'Tạm dừng' : 'Bắt đầu ngay'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
