import { createContext, useContext, type MutableRefObject, type ReactNode } from 'react';
import type { LiveMessage, PlacedThread } from './model';
import { sameGuidePlace } from './model';
import { LiveThreadCard } from './LiveThreadCard';
import type { LiveReviewActions } from './useLiveReview';

/** A block of the guide that holds live threads: the overview's or a chapter's text, or its diagram. */
export interface LiveGuidePlace {
  part: 'text' | 'diagram';
  /** 0-based; absent: the overview. */
  chapter_index?: number;
}

/**
 * The live review's threads on the guide, for the guide's own blocks to draw under themselves (`LiveGuideThreads`).
 * Absent (no Inbox, a host without live threads): the guide draws no threads, exactly as before.
 */
export interface LiveGuideThreadsValue {
  threads: readonly PlacedThread[];
  messages: readonly LiveMessage[];
  actions: MutableRefObject<LiveReviewActions>;
}

export const LiveGuideThreadsContext = createContext<LiveGuideThreadsValue | null>(null);

/** The DOM id a guide thread is drawn under, for the Threads tab's jump to it. */
export function liveGuideThreadDomId(id: string): string {
  return `live-guide-thread-${id}`;
}

/**
 * The live threads on one block of the guide, each under the words or the diagram part it is on, drawn as a line
 * comment's thread is drawn under its line (`LiveThreadCard`: replies, resolve, take back).
 */
export function LiveGuideThreads({ place }: { place: LiveGuidePlace }): ReactNode {
  const live = useContext(LiveGuideThreadsContext);
  if (!live) return null;
  const here = live.threads.filter((t) => t.guide && sameGuidePlace(t.guide, place));
  if (here.length === 0) return null;
  return (
    <div className="mt-2 flex flex-col gap-1" data-live-guide-threads={place.chapter_index ?? 'overview'} data-live-guide-part={place.part}>
      {here.map((thread) => (
        <div key={thread.conversation.id} id={liveGuideThreadDomId(thread.conversation.id)} data-live-guide-thread={thread.conversation.id}>
          <GuideThreadQuote thread={thread} />
          <LiveThreadCard thread={thread} messages={live.messages} actions={live.actions} />
        </div>
      ))}
    </div>
  );
}

function GuideThreadQuote({ thread }: { thread: PlacedThread }) {
  const guide = thread.guide!;
  if (guide.part === 'diagram') {
    return (
      <div className="mx-2 truncate text-[12px] text-muted-foreground" data-live-guide-quote>
        {guide.quote ? <>On <span className="text-foreground">{guide.quote}</span></> : 'On the whole diagram'}
      </div>
    );
  }
  return (
    <blockquote className="mx-2 line-clamp-2 border-l-2 border-border pl-2 text-[12px] italic text-muted-foreground" data-live-guide-quote title={guide.quote}>
      {guide.quote}
    </blockquote>
  );
}
