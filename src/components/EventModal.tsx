import type { PendingEvent } from "../game/types";
import { PxIcon } from "./PixelIcons";

interface EventModalProps {
  event: PendingEvent;
  onChoose: (choiceId: string) => void;
}

export function EventModal({ event, onChoose }: EventModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-2 sm:p-3">
      <div className="px-box bg-[#fdf6e3] w-full max-w-lg max-h-[92dvh] overflow-y-auto p-3 sm:p-4 space-y-3">
        <div className="flex items-center justify-between border-b-2 border-[#1e1b2e] pb-2 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 text-xs font-black bg-rose-500 text-white border border-[#1e1b2e] shrink-0">
              {event.category}
            </span>
            <h2 className="text-sm sm:text-base font-black truncate">{event.title}</h2>
          </div>
          <span className="text-xs font-bold text-[#5b5570] shrink-0">汇报人：{event.speaker}</span>
        </div>

        <div className="border-2 border-[#1e1b2e] bg-white p-3 text-sm leading-relaxed text-[#1e1b2e]">
          {event.text}
        </div>

        <div className="space-y-2">
          {event.choices.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => onChoose(ch.id)}
              className="px-btn w-full text-left p-2.5 bg-[#f4ebd0] hover:bg-amber-200 flex flex-col gap-0.5"
            >
              <span className="font-black text-sm flex items-center gap-1.5">
                <PxIcon name="play" size={11} />
                <span>{ch.label}</span>
              </span>
              <span className="text-xs text-[#5b5570] font-normal">{ch.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
