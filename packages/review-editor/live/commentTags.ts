import { useSyncExternalStore } from 'react';
import type { MentionSource } from '@plannotator/ui/utils/mentions';
import type { LiveSendTag } from './api';
import type { CodeAnnotation } from '@plannotator/ui/types';

const HOLD_MS = 5_000;
let source: MentionSource | undefined;
let held: { tags: LiveSendTag[]; at: number } | null = null;
const listeners = new Set<() => void>();

export function setLiveCommentSource(next: MentionSource | undefined): void {
  if (next === source) return;
  source = next;
  for (const listener of listeners) listener();
}

export function useLiveCommentSource(): MentionSource | undefined {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => source,
    () => undefined,
  );
}

/**
 * Sends one saved comment to the review's agent as a live thread (the Comments tab's "Send as thread"). Set by
 * `useLiveReview` while an agent is on the review; undefined otherwise, so the button is not drawn.
 */
export type LiveCommentSender = (comment: CodeAnnotation) => Promise<void>;
let sender: LiveCommentSender | undefined;
const senderListeners = new Set<() => void>();

export function setLiveCommentSender(next: LiveCommentSender | undefined): void {
  if (next === sender) return;
  sender = next;
  for (const listener of senderListeners) listener();
}

export function useLiveCommentSender(): LiveCommentSender | undefined {
  return useSyncExternalStore(
    (listener) => {
      senderListeners.add(listener);
      return () => senderListeners.delete(listener);
    },
    () => sender,
    () => undefined,
  );
}

/** A comment the agent can take as a thread: on the guide (its text or a diagram), or on a file or its lines. */
export function sendableAsThread(comment: CodeAnnotation): boolean {
  if (!comment.text?.trim()) return false;
  if (comment.guideProse) return true;
  return (comment.scope ?? 'line') !== 'general' && !!comment.filePath;
}

export function holdCommentTags(tags: LiveSendTag[]): void {
  held = tags.length > 0 ? { tags, at: Date.now() } : null;
}

export function takeCommentTags(now = Date.now()): LiveSendTag[] | null {
  const taken = held && now - held.at <= HOLD_MS ? held.tags : null;
  held = null;
  return taken;
}

export function tagsFromIds(ids: readonly string[], from: MentionSource | undefined): LiveSendTag[] {
  return ids.flatMap((id) => {
    const at = id.indexOf(':');
    if (at <= 0) return [];
    const person = from?.people.find((p) => p.id === id);
    return [{ host: id.slice(0, at), session: id.slice(at + 1), ...(person ? { label: person.label } : {}) }];
  });
}
