/**
 * Comments on a Guided Review's text and diagrams in the review sidebar (DOM_TESTS=1).
 *
 * They are not drawn on the diff, so the diff's inline editor cannot reach them: the sidebar card
 * is where their words are changed. Regressions guarded:
 *  - a comment on a chapter's text and one on a diagram part gain an edit action, a line comment does not;
 *  - the edit commits the trimmed text once, and Escape commits nothing.
 */
import { afterEach, describe, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { CodeAnnotation } from '@plannotator/ui/types';
import { ReviewSidebar } from './ReviewSidebar';

const hasDom = typeof document !== 'undefined';

const LINE: CodeAnnotation = {
  id: 'line',
  type: 'comment',
  scope: 'line',
  filePath: 'src/a.ts',
  lineStart: 3,
  lineEnd: 3,
  side: 'new',
  text: 'line remark',
  createdAt: 1,
};
const PROSE: CodeAnnotation = {
  id: 'prose',
  type: 'comment',
  scope: 'general',
  filePath: '',
  lineStart: 0,
  lineEnd: 0,
  side: 'new',
  text: 'prose remark',
  createdAt: 2,
  guideProse: { originalText: 'the frame waits', chapterIndex: 0, chapter: 'Introduction' },
};
const DIAGRAM: CodeAnnotation = {
  ...PROSE,
  id: 'diagram',
  text: 'diagram remark',
  createdAt: 3,
  guideProse: {
    originalText: 'hold the frame',
    chapterIndex: 0,
    chapter: 'Introduction',
    diagram: { v: 1, family: 'flowchart', kind: 'node', id: 'H', label: 'hold the frame', sourceLine: null },
  },
};

let root: Root | null = null;
let host: HTMLElement | null = null;
let edits: Array<[string, string]> = [];

async function render(annotations: CodeAnnotation[]): Promise<void> {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <ReviewSidebar
        isOpen
        onClose={() => {}}
        activeTab="annotations"
        annotations={annotations}
        files={[]}
        selectedAnnotationId={null}
        onSelectAnnotation={() => {}}
        onNavigateToAnnotation={() => {}}
        onDeleteAnnotation={() => {}}
        onEditAnnotationText={(id, text) => edits.push([id, text])}
      />,
    );
  });
}

function card(text: string): HTMLElement {
  const el = [...document.querySelectorAll<HTMLElement>('div.group')].find((d) => d.textContent?.includes(text));
  if (!el) throw new Error(`no card for ${text}`);
  return el;
}

function editButton(scope: HTMLElement): HTMLButtonElement | null {
  return scope.querySelector<HTMLButtonElement>('button[title="Edit"]');
}

async function type(value: string): Promise<HTMLTextAreaElement> {
  const input = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Edit comment"]')!;
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  return input;
}

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  edits = [];
  if (hasDom) document.body.replaceChildren();
});

describe.if(hasDom)('guide comments in the review sidebar', () => {
  test('comments on the guide text and on a diagram part can be edited, a line comment cannot', async () => {
    await render([LINE, PROSE, DIAGRAM]);
    expect(editButton(card('prose remark'))).not.toBeNull();
    expect(editButton(card('diagram remark'))).not.toBeNull();
    expect(editButton(card('line remark'))).toBeNull();
  });

  test('editing a guide comment commits the trimmed text once', async () => {
    await render([DIAGRAM]);
    await act(async () => editButton(card('diagram remark'))!.click());
    await type('  a better remark  ');
    const save = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Save')!;
    await act(async () => save.click());
    expect(edits).toEqual([['diagram', 'a better remark']]);
    expect(document.querySelector('textarea[aria-label="Edit comment"]')).toBeNull();
  });

  test('Escape leaves the comment as it was', async () => {
    await render([PROSE]);
    await act(async () => editButton(card('prose remark'))!.click());
    const input = await type('changed my mind');
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(edits).toEqual([]);
    expect(document.querySelector('textarea[aria-label="Edit comment"]')).toBeNull();
  });
});
