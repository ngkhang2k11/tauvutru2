import { useState, type FormEvent } from 'react';
import { Megaphone, Send, Skull, Vote } from 'lucide-react';
import { getRoomById } from '../shared/shipLayout';
import { SUIT_COLORS, type ChatMessage, type MeetingState, type PlayerState } from '../shared/types';

interface MeetingModalProps {
  meeting: MeetingState;
  players: PlayerState[];
  selfId: string;
  selfIsDead: boolean;
  fellowImpostorIds: Set<string>;
  chatMessages: ChatMessage[];
  nowMs: number;
  onVote: (targetId: string) => void;
  onSendChat: (text: string) => void;
}

const SUIT_MAP = new Map(SUIT_COLORS.map((c) => [c.id, c]));

export function MeetingModal({
  meeting,
  players,
  selfId,
  selfIsDead,
  fellowImpostorIds,
  chatMessages,
  nowMs,
  onVote,
  onSendChat,
}: MeetingModalProps) {
  const [draft, setDraft] = useState('');
  const leftSec = Math.max(0, Math.ceil((meeting.endsAt - nowMs) / 1000));
  const myVote = meeting.votes[selfId] ?? null;
  const bodyRoomName = getRoomById(meeting.bodyRoomId)?.name ?? 'Hành lang';

  const voteCounts = new Map<string, number>();
  for (const targetId of Object.values(meeting.votes)) {
    voteCounts.set(targetId, (voteCounts.get(targetId) ?? 0) + 1);
  }

  const totalLiving = players.filter((p) => !p.isDead).length;
  const totalVoted = Object.keys(meeting.votes).length;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onSendChat(text);
    setDraft('');
  };

  const recentChat = chatMessages.slice(-20);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Họp khẩn cấp bỏ phiếu"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-3 backdrop-blur-sm sm:p-5"
    >
      <div className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-500/70 bg-[#0d1220]/96 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/80 bg-rose-950/35 px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-500/60 bg-rose-500/20 text-rose-300">
              <Megaphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-white sm:text-xl">
                HỌP KHẨN CẤP · BỎ PHIẾU TRỤC XUẤT
              </h2>
              <p className="text-xs text-slate-300">
                {meeting.reporterName} báo cáo xác <span className="font-semibold text-rose-300">{meeting.victimName}</span> tại {bodyRoomName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono-num rounded-lg border border-slate-600 bg-slate-900/90 px-2.5 py-1 text-xs font-semibold text-slate-200">
              Đã bầu: {totalVoted}/{totalLiving}
            </span>
            <span
              className={`font-mono-num rounded-lg px-3 py-1 text-sm font-extrabold ${
                leftSec <= 10 ? 'bg-rose-600 text-white animate-pulse' : 'bg-amber-500/25 text-amber-200'
              }`}
            >
              {leftSec}s
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 md:grid-cols-3">
          {/* Player Voting Grid */}
          <div className="space-y-2 md:col-span-2">
            <p className="text-xs font-medium text-slate-400">
              {selfIsDead
                ? 'Bạn đang là linh hồn — chỉ có thể quan sát và chờ kết quả.'
                : myVote
                ? 'Bạn đã bỏ phiếu. Đang chờ các thành viên còn lại...'
                : 'Chọn 1 người tình nghi để ném ra ngoài không gian (dù đúng hay sai vẫn bị trục xuất!):'}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {players.map((p) => {
                const suit = SUIT_MAP.get(p.colorId) ?? SUIT_COLORS[0];
                const isMe = p.id === selfId;
                const isVotedFor = myVote === p.id;
                const hasVoted = Boolean(meeting.votes[p.id]);
                const votes = voteCounts.get(p.id) ?? 0;
                const canVote = !selfIsDead && !p.isDead && !myVote && !isMe;
                const isFellow = fellowImpostorIds.has(p.id);

                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!canVote}
                    onClick={() => canVote && onVote(p.id)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all ${
                      p.isDead
                        ? 'border-slate-800 bg-slate-900/40 opacity-50'
                        : isVotedFor
                        ? 'border-rose-400 bg-rose-950/55 ring-1 ring-rose-400'
                        : canVote
                        ? 'border-slate-700/80 bg-slate-900/75 hover:border-amber-400 hover:bg-slate-800/90'
                        : 'border-slate-700/60 bg-slate-900/65'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-7 w-7 shrink-0 rounded-full border-2 border-slate-950"
                        style={{ backgroundColor: suit.primary }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`truncate text-sm font-semibold ${
                              isFellow ? 'text-rose-300' : 'text-white'
                            }`}
                          >
                            {p.name}
                          </span>
                          {isMe && <span className="text-[10px] text-sky-300">(Bạn)</span>}
                          {p.isDead && <Skull className="h-3.5 w-3.5 text-slate-400" />}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {p.isDead ? 'Đã tử vong' : hasVoted ? 'Đã bỏ phiếu' : 'Đang suy nghĩ...'}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {votes > 0 && (
                        <span className="font-mono-num flex h-6 min-w-[24px] items-center justify-center rounded-md bg-rose-500/25 px-1.5 text-xs font-extrabold text-rose-200">
                          {votes}
                        </span>
                      )}
                      {canVote && <Vote className="h-4 w-4 text-slate-400" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Meeting Chat */}
          <div className="flex min-h-[220px] flex-col rounded-xl border border-slate-700/80 bg-slate-900/75 p-3">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              Thảo luận ({selfIsDead ? 'Kênh linh hồn' : 'Kênh chung'})
            </h3>
            <div className="flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {recentChat.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg px-2 py-1.5 ${
                    m.playerId === 'system'
                      ? 'bg-amber-500/15 text-amber-200'
                      : m.isGhost
                      ? 'bg-sky-950/60 text-sky-200'
                      : 'bg-slate-800/75 text-slate-100'
                  }`}
                >
                  <span className="font-bold">{m.playerName}: </span>
                  <span>{m.text}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleSubmit} className="mt-2 flex gap-1.5">
              <input
                type="text"
                maxLength={140}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={selfIsDead ? 'Nói chuyện với linh hồn...' : 'Nhập nghi ngờ...'}
                className="min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-950 px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Gửi"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500 text-slate-950 hover:bg-sky-400"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
