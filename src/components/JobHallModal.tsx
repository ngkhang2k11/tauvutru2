import { useMemo, useState } from 'react';
import { Briefcase, Check, Coins, MapPin, Search, X } from 'lucide-react';
import { CREW_JOB_LIST } from '../shared/jobs';
import { getRoomById } from '../shared/shipLayout';
import type { CrewJobId } from '../shared/types';

interface JobHallModalProps {
  open: boolean;
  currentJob?: CrewJobId;
  credits?: number;
  onSelectJob: (job: CrewJobId) => void;
  onClose: () => void;
}

export function JobHallModal({
  open,
  currentJob,
  credits = 0,
  onSelectJob,
  onClose,
}: JobHallModalProps) {
  const [query, setQuery] = useState('');

  const filteredJobs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return CREW_JOB_LIST;
    return CREW_JOB_LIST.filter((j) => {
      const roomName = getRoomById(j.homeRoomId)?.name?.toLowerCase() ?? '';
      return (
        j.name.toLowerCase().includes(q) ||
        j.description.toLowerCase().includes(q) ||
        roomName.includes(q)
      );
    });
  }, [query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm">
      <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-sky-400/35 bg-[#0B1220]/96 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold uppercase tracking-wide text-white sm:text-lg">
                Phòng Phân công Nghề ({CREW_JOB_LIST.length} nghề · 0–1 nghề/phòng)
              </h2>
              <p className="text-[11px] text-slate-300">
                Làm việc đúng phòng nghề nhận lương cao hơn · dùng tiền lương mua đồ ăn tại Căng tin
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="font-mono-num flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 py-1.5 text-sm font-bold text-amber-200">
              <Coins className="h-4 w-4 text-amber-300" />
              <span>{credits}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label="Đóng"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="border-b border-white/10 bg-black/20 px-4 py-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo tên nghề hoặc phòng (vd: Bác sĩ, Đầu bếp, Điện, Radar, Lọc nước...)"
              className="w-full rounded-xl border border-white/10 bg-[#080E1A] py-2 pr-3 pl-9 text-xs text-white placeholder-slate-500 outline-none focus:border-sky-400/60"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredJobs.map((job) => {
              const active = currentJob === job.id;
              const roomName = getRoomById(job.homeRoomId)?.shortName ?? job.homeRoomId;
              return (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => onSelectJob(job.id)}
                  className={`flex flex-col items-start justify-between rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-sky-400/80 bg-sky-500/20 shadow-lg shadow-sky-500/10'
                      : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.07]'
                  }`}
                >
                  <div className="w-full">
                    <div className="flex w-full items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="shrink-0 text-lg leading-none">{job.icon}</span>
                        <span
                          className="truncate font-display text-xs font-bold tracking-wide sm:text-sm"
                          style={{ color: active ? '#e0f2fe' : job.color }}
                        >
                          {job.name}
                        </span>
                      </div>
                      {active ? (
                        <span className="flex shrink-0 items-center gap-0.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                          <Check className="h-2.5 w-2.5" /> Chọn
                        </span>
                      ) : (
                        <span className="font-mono-num shrink-0 rounded-md border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                          +{job.baseSalary}🪙
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex items-center gap-1 text-[10px] font-medium text-sky-300/90">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">Phòng: {roomName}</span>
                    </div>

                    <p className="mt-1.5 text-[11px] leading-snug text-slate-300">
                      {job.description}
                    </p>
                  </div>

                  <div
                    className="mt-2 w-full rounded-lg border border-white/10 bg-black/25 px-2 py-1 text-[10px] font-semibold"
                    style={{ color: job.color }}
                  >
                    {job.bonusLabel}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#080E1A] px-5 py-3">
          <div className="text-[11px] text-slate-400">
            5 phòng sinh hoạt chung (Phòng khách, WC, Ký túc xá, Ngủ đông, Phân công nghề) không gán nghề cố định.
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
          >
            Đóng [Esc]
          </button>
        </div>
      </div>
    </div>
  );
}
