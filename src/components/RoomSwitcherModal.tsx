import React, { useState } from 'react';
import { Check, Copy, Layers, Lock, Pencil, Plus, Trash2, Unlock, X } from 'lucide-react';
import { Language } from '../types/broadcast';
import { buildRoomShareUrl, MatchRoomMeta } from '../lib/rooms';

interface RoomSwitcherModalProps {
  language: Language;
  rooms: MatchRoomMeta[];
  activeRoom: MatchRoomMeta;
  onCreateRoom: (name: string) => void;
  onSwitchRoom: (roomId: string) => void;
  onRenameRoom: (roomId: string, name: string) => void;
  onUpdateRoomPin: (roomId: string, pin: string | undefined) => void;
  onDeleteRoom: (roomId: string) => void;
  onClose: () => void;
}

export const RoomSwitcherModal: React.FC<RoomSwitcherModalProps> = ({
  language,
  rooms,
  activeRoom,
  onCreateRoom,
  onSwitchRoom,
  onRenameRoom,
  onUpdateRoomPin,
  onDeleteRoom,
  onClose,
}) => {
  const [newName, setNewName] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [pinEditingId, setPinEditingId] = useState<string | null>(null);
  const [draftPin, setDraftPin] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newName.trim() || `Match ${rooms.length + 1}`;
    onCreateRoom(label);
    setNewName('');
  };

  const handleCopyLink = async (roomId: string) => {
    try {
      await navigator.clipboard.writeText(buildRoomShareUrl(roomId));
      setCopiedId(roomId);
      window.setTimeout(() => setCopiedId((prev) => (prev === roomId ? null : prev)), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const commitRename = (roomId: string) => {
    const trimmed = draftName.trim();
    if (trimmed) onRenameRoom(roomId, trimmed);
    setEditingId(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={language === 'bn' ? 'ম্যাচ রুম' : 'Match Rooms'}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-[#0D131D] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-sky-400" />
            <h2 className="font-display text-lg font-bold text-white">
              {language === 'bn' ? 'ম্যাচ রুম (আলাদা লাইভ)' : 'Match Rooms'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          <p className="rounded-lg border border-sky-500/25 bg-sky-950/30 px-3 py-2 text-xs leading-relaxed text-sky-200">
            {language === 'bn'
              ? 'প্রতিটি রুমে আলাদা Studio ID, ক্যামেরা QR, স্কোরার QR এবং স্কোর থাকে। লগইন ছাড়াই একই সময়ে ২টি আলাদা ম্যাচ চালাতে নতুন রুম বানান — কোনোটিই আরেকটির সাথে মিশবে না।'
              : 'Each room has its own Studio ID, Camera QR, Scorer QR, and saved score. Run multiple matches simultaneously with zero login and zero collision.'}
          </p>

          {/* Create New Match Room */}
          <form onSubmit={handleCreate} className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              maxLength={32}
              placeholder={
                language === 'bn'
                  ? 'নতুন ম্যাচের নাম (যেমন: মাঠ ২)'
                  : 'New match name (e.g. Ground 2)'
              }
              className="min-h-[42px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-sky-500"
            >
              <Plus className="h-4 w-4" />
              {language === 'bn' ? 'নতুন রুম' : 'New'}
            </button>
          </form>

          {/* Room List */}
          <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
            {rooms.map((room) => {
              const isActive = room.id === activeRoom.id;
              const isEditing = editingId === room.id;

              return (
                <div
                  key={room.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                    isActive
                      ? 'border-emerald-500/60 bg-emerald-950/20'
                      : 'border-slate-800 bg-slate-900/60'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <input
                        type="text"
                        autoFocus
                        maxLength={32}
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onBlur={() => commitRename(room.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(room.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="w-full rounded border border-sky-500 bg-slate-950 px-2 py-1 text-sm text-white focus:outline-none"
                      />
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-white">
                          {room.name}
                        </span>
                        {isActive && (
                          <span className="shrink-0 rounded bg-emerald-600/30 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            {language === 'bn' ? 'চালু' : 'ACTIVE'}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="mt-0.5 flex items-center gap-2 font-mono-tabular text-[11px] text-slate-400">
                      <span>{room.peerId}</span>
                      <span>·</span>
                      <span>?room={room.id}</span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleCopyLink(room.id)}
                      className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
                      title={language === 'bn' ? 'রুম লিংক কপি করুন' : 'Copy room link'}
                    >
                      {copiedId === room.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(room.id);
                        setDraftName(room.name);
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
                      title={language === 'bn' ? 'নাম বদলান' : 'Rename room'}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPinEditingId((cur) => (cur === room.id ? null : room.id));
                        setDraftPin(room.pin ?? '');
                      }}
                      className={`rounded-lg border p-2 transition-colors ${
                        room.pin
                          ? 'border-amber-500/60 bg-amber-950/40 text-amber-300 hover:bg-amber-900/50'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                      title={
                        room.pin
                          ? language === 'bn'
                            ? 'রুম PIN পরিবর্তন বা বন্ধ করুন'
                            : 'Edit or remove Room PIN'
                          : language === 'bn'
                          ? '৪-ডিজিট PIN লক দিন'
                          : 'Set 4-digit Room PIN'
                      }
                    >
                      {room.pin ? (
                        <Lock className="h-3.5 w-3.5" />
                      ) : (
                        <Unlock className="h-3.5 w-3.5" />
                      )}
                    </button>

                    {!isActive && (
                      <>
                        <button
                          type="button"
                          onClick={() => onSwitchRoom(room.id)}
                          className="min-h-[34px] rounded-lg bg-sky-600 px-2.5 text-xs font-bold text-white hover:bg-sky-500"
                        >
                          {language === 'bn' ? 'খুলুন' : 'Open'}
                        </button>
                        {rooms.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onDeleteRoom(room.id)}
                            className="rounded-lg border border-red-900/60 bg-red-950/40 p-2 text-red-400 hover:bg-red-900/50 hover:text-red-200"
                            title={language === 'bn' ? 'ডিলিট করুন' : 'Delete room'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {pinEditingId && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = draftPin.replace(/\D/g, '').slice(0, 4);
                onUpdateRoomPin(pinEditingId, cleaned.length === 4 ? cleaned : undefined);
                setPinEditingId(null);
              }}
              className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/20 p-2.5"
            >
              <Lock className="h-4 w-4 shrink-0 text-amber-400" />
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={draftPin}
                onChange={(e) => setDraftPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder={language === 'bn' ? '৪-ডিজিট PIN (খালি=বন্ধ)' : '4-digit PIN (blank=off)'}
                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-tabular text-xs text-white focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-500"
              >
                {language === 'bn' ? 'সেভ' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateRoomPin(pinEditingId, undefined);
                  setPinEditingId(null);
                }}
                className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                {language === 'bn' ? 'বন্ধ' : 'Off'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
