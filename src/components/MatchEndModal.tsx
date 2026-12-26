import { LogOut, RotateCcw, ShieldCheck, Skull, Trophy } from 'lucide-react';
import type { MatchEndState } from '../shared/types';

interface MatchEndModalProps {
  matchEnd: MatchEndState;
  bonusCoinsAwarded?: number;
  onRestart: () => void;
  onLeave: () => void;
}

export function MatchEndModal({ matchEnd, bonusCoinsAwarded = 0, onRestart, onLeave }: MatchEndModalProps) {
  const crewWon = matchEnd.winner === 'crew';
  const zombiesWon = matchEnd.winner === 'zombies';

  const reasonText =
    matchEnd.reason === 'zombies_eradicated'
      ? 'Toàn bộ ổ dịch và zombie đã bị tiêu diệt sạch sẽ!'
      : matchEnd.reason === 'zombie_wiped'
      ? 'Đại dịch zombie đã chiếm hoàn toàn con tàu K-8!'
      : matchEnd.reason === 'impostors_eliminated'
      ? 'Toàn bộ kẻ sát nhân đã bị loại bỏ khỏi tàu K-8!'
      : matchEnd.reason === 'emergency_expired'
      ? 'Không kịp sửa lỗi khẩn cấp trong 60 giây!'
      : matchEnd.reason === 'ship_sabotaged'
      ? 'Kẻ phá hoại bí mật đã khiến tàu K-8 hư hại hoàn toàn!'
      : 'Kẻ sát nhân đã tiêu diệt toàn bộ phi hành đoàn!';

  const awards = matchEnd.mvpAwards ?? [];
  const board = (matchEnd.leaderboard ?? []).slice().sort((a, b) => {
    const sa = a.repairsDone * 3 + a.missionsDone * 2 + a.breachesWelded * 3 + a.revivesDone * 4 + a.survivorsRescued * 3 + a.combatWins * 2;
    const sb = b.repairsDone * 3 + b.missionsDone * 2 + b.breachesWelded * 3 + b.revivesDone * 4 + b.survivorsRescued * 3 + b.combatWins * 2;
    return sb - sa;
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/84 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        className={`flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border bg-[#0d1220]/96 shadow-2xl ${
          crewWon
            ? 'border-emerald-500/70 shadow-emerald-950/60'
            : zombiesWon
            ? 'border-lime-500/70 shadow-lime-950/60'
            : 'border-rose-500/70 shadow-rose-950/60'
        }`}
      >
        <div
          className={`h-1.5 w-full shrink-0 ${
            crewWon
              ? 'bg-gradient-to-r from-emerald-500 via-cyan-400 to-emerald-500'
              : zombiesWon
              ? 'bg-gradient-to-r from-lime-600 via-emerald-500 to-lime-600'
              : 'bg-gradient-to-r from-rose-600 via-red-500 to-rose-600'
          }`}
        />

        <div className="min-h-0 flex-1 overflow-y-auto p-5 text-center sm:p-6">
          <div
            className={`mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border ${
              crewWon
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                : zombiesWon
                ? 'border-lime-500/60 bg-lime-500/15 text-lime-300'
                : 'border-rose-500/60 bg-rose-500/15 text-rose-400'
            }`}
          >
            {crewWon ? <ShieldCheck className="h-8 w-8" /> : <Skull className="h-8 w-8" />}
          </div>

          <h2
            className={`font-display text-2xl font-extrabold tracking-wide sm:text-3xl ${
              crewWon ? 'text-emerald-300' : zombiesWon ? 'text-lime-300' : 'text-rose-300'
            }`}
          >
            {matchEnd.reason === 'zombies_eradicated'
              ? 'ĐẠI DỊCH BỊ DẬP TẮT'
              : matchEnd.reason === 'ship_sabotaged'
              ? 'TÀU HƯ HẠI HOÀN TOÀN'
              : zombiesWon
              ? 'ZOMBIE CHIẾM TÀU'
              : crewWon
              ? 'PHI HÀNH ĐOÀN THẮNG'
              : 'SÁT NHÂN THẮNG'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-300">{reasonText}</p>

          {bonusCoinsAwarded > 0 && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/15 px-3.5 py-1 text-xs font-bold text-amber-200">
              <span>🪙</span>
              <span>Thưởng đóng góp & MVP: +{bonusCoinsAwarded} xu vinh danh</span>
            </div>
          )}

          {matchEnd.impostorNames.length > 0 && (
            <div className="mt-4 rounded-xl border border-slate-700/70 bg-slate-900/75 p-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {matchEnd.reason === 'ship_sabotaged' ? 'Kẻ phá hoại bí mật trong ván' : 'Kẻ sát nhân trong ván này'}
              </span>
              <p className="mt-1 text-base font-bold text-rose-300">
                {matchEnd.impostorNames.join(' · ')}
              </p>
            </div>
          )}

          {awards.length > 0 && (
            <div className="mt-4 text-left">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Trophy className="h-3.5 w-3.5" />
                Danh hiệu MVP
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {awards.map((a) => (
                  <div
                    key={`${a.title}-${a.playerId}`}
                    className="rounded-xl border border-slate-700/70 bg-slate-900/80 p-2.5"
                  >
                    <div className="text-[11px] font-bold" style={{ color: a.color }}>
                      {a.icon} {a.title}
                    </div>
                    <div className="mt-0.5 truncate text-xs font-semibold text-white">
                      {a.playerName}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400">{a.metric}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {board.length > 0 && (
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-700/70 bg-slate-900/70 text-left">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-700/70 text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="px-2.5 py-2">Thành viên</th>
                    <th className="px-2 py-2 text-center">Sửa</th>
                    <th className="px-2 py-2 text-center">Việc</th>
                    <th className="px-2 py-2 text-center">Cứu</th>
                    <th className="px-2 py-2 text-center">Hạ</th>
                    <th className="px-2 py-2 text-right">Lương</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {board.slice(0, 8).map((row) => (
                    <tr key={row.playerId} className="text-slate-200">
                      <td className="px-2.5 py-1.5 font-semibold truncate max-w-[140px]">
                        {row.name}
                        {row.isBot ? <span className="ml-1 text-[9px] text-slate-400">AI</span> : null}
                      </td>
                      <td className="font-mono px-2 py-1.5 text-center text-amber-300">
                        {row.repairsDone + row.breachesWelded}
                      </td>
                      <td className="font-mono px-2 py-1.5 text-center text-teal-300">
                        {row.missionsDone}
                      </td>
                      <td className="font-mono px-2 py-1.5 text-center text-emerald-300">
                        {row.revivesDone + row.survivorsRescued}
                      </td>
                      <td className="font-mono px-2 py-1.5 text-center text-sky-300">
                        {row.combatWins}
                      </td>
                      <td className="font-mono px-2 py-1.5 text-right text-yellow-300">
                        {row.creditsEarned}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2.5 border-t border-slate-700/70 bg-slate-950/85 p-4 sm:flex-row">
          <button
            type="button"
            onClick={onRestart}
            className={`flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white transition-colors ${
              crewWon ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-500 hover:bg-rose-400'
            }`}
          >
            <RotateCcw className="h-4 w-4" />
            Chơi ván mới
          </button>
          <button
            type="button"
            onClick={onLeave}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-600/80 bg-slate-800/90 px-4 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700 sm:min-w-[132px]"
          >
            <LogOut className="h-4 w-4" />
            Rời phòng
          </button>
        </div>
      </div>
    </div>
  );
}
