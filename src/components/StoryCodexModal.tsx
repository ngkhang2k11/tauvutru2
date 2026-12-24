import { useState } from 'react';
import { BookOpen, FileText, Lock, X } from 'lucide-react';
import { BLACK_BOX_LOGS, STORY_CHAPTERS } from '../shared/storyLore';

interface StoryCodexModalProps {
  open: boolean;
  onClose: () => void;
  unlockedLogIds: string[];
}

export function StoryCodexModal({ open, onClose, unlockedLogIds }: StoryCodexModalProps) {
  const [tab, setTab] = useState<'story' | 'logs'>('story');

  if (!open) return null;

  const unlockedSet = new Set(unlockedLogIds);
  const totalLogs = BLACK_BOX_LOGS.length;
  const unlockedCount = BLACK_BOX_LOGS.filter((l) => unlockedSet.has(l.id)).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/78 p-3 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="hud-surface flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-700/60 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-sky-300" />
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-slate-100">
                HỒ SƠ MẬT · TÀU K-8
              </h2>
              <p className="font-mono text-xs text-slate-400">
                Nhật ký hộp đen đã giải mã: <span className="text-sky-300">{unlockedCount}/{totalLogs}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hồ sơ"
            className="rounded-lg border border-slate-700 bg-slate-800/80 p-1.5 text-slate-300 hover:border-sky-400/50 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-slate-700/50 px-4 py-2.5 sm:px-5">
          <button
            type="button"
            onClick={() => setTab('story')}
            className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === 'story'
                ? 'border-sky-400/70 bg-sky-500/20 text-sky-100'
                : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            <BookOpen className="mr-1.5 inline h-4 w-4" />
            Cốt truyện (3 chương)
          </button>
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
              tab === 'logs'
                ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                : 'border-slate-700 bg-slate-900/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="mr-1.5 inline h-4 w-4" />
            Hộp đen ({unlockedCount}/{totalLogs})
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
          {tab === 'story' ? (
            STORY_CHAPTERS.map((ch) => (
              <article
                key={ch.id}
                className="rounded-xl border border-slate-700/70 bg-slate-900/72 p-4"
                style={{ borderLeftWidth: 3, borderLeftColor: ch.accent }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span
                      className="font-mono text-[11px] font-bold tracking-wider"
                      style={{ color: ch.accent }}
                    >
                      {ch.numeral}
                    </span>
                    <h3 className="font-display text-base font-bold text-white">{ch.title}</h3>
                  </div>
                  <span
                    className="rounded border px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      borderColor: `${ch.accent}70`,
                      color: ch.accent,
                      backgroundColor: 'rgba(6, 10, 18, 0.75)',
                    }}
                  >
                    {ch.modeTag}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-slate-400">{ch.subtitle}</p>
                <div className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-200 sm:text-[13px]">
                  {ch.paragraphs.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
                <p className="mt-2.5 rounded-lg border border-slate-700/60 bg-slate-950/60 px-2.5 py-1.5 text-[11px] text-slate-300">
                  <span className="font-semibold text-white">Mục tiêu:</span> {ch.objectiveHint}
                </p>
              </article>
            ))
          ) : (
            <>
              <p className="text-xs text-slate-400">
                Di chuyển tới các phòng trọng yếu trên tàu K-8 để tự động thu thập và giải mã nhật ký hộp đen.
              </p>
              <div className="space-y-2.5">
                {BLACK_BOX_LOGS.map((log) => {
                  const unlocked = unlockedSet.has(log.id);
                  return (
                    <article
                      key={log.id}
                      className={`rounded-xl border p-3.5 ${
                        unlocked
                          ? 'border-amber-500/40 bg-slate-900/80'
                          : 'border-slate-800 bg-slate-950/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-amber-300">
                          {log.code} · {log.roomLabel}
                        </span>
                        {unlocked ? (
                          <span className="font-mono text-[10px] text-slate-400">{log.timestamp}</span>
                        ) : (
                          <span className="flex items-center gap-1 text-[10px] font-semibold text-slate-500">
                            <Lock className="h-3 w-3" /> Chưa mở khóa
                          </span>
                        )}
                      </div>
                      {unlocked ? (
                        <>
                          <h4 className="mt-1 text-sm font-bold text-white">{log.title}</h4>
                          <p className="mt-1 text-xs leading-relaxed text-slate-200">{log.content}</p>
                          <p className="mt-2 text-[11px] text-slate-400">
                            — {log.author} ({log.role})
                          </p>
                        </>
                      ) : (
                        <p className="mt-1.5 text-xs text-slate-500">
                          Ghé thăm <span className="font-semibold text-slate-300">{log.roomLabel}</span> trong ván chơi để giải mã dữ liệu này.
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
