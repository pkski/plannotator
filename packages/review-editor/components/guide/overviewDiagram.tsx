import React, { useCallback, useMemo } from 'react';
import { ReviewDiagramFence } from '../ReviewDiagramFence';
import type { GuideOverviewDiagram } from '@plannotator/core/guide';
import { AnnotationType, type Annotation, type Block, type CodeAnnotation } from '@plannotator/ui/types';
import type { DiagramEngineUrls, DiagramFenceProps } from '../../utils/diagramEngineContract';
import type { GuideProseComment } from '../../reviewDecision';
import { LiveGuideThreads } from '../../live/guideThreads';

/**
 * Comments on the guide's diagrams, as the review app keeps them: global comments whose `guideProse` carries the
 * diagram part (`GuideProseAnchor.diagram`), the same comments the guide's text takes. Absent: the diagrams are
 * read-only, as before.
 */
export interface GuideDiagramComments {
  /** The review's comments on the guide (every block's); a diagram shows its own. */
  annotations: readonly CodeAnnotation[];
  /** Commit a comment on a part; false drops it. Absent: a decision is in flight, so the diagram takes none. */
  onAdd?: (text: string, prose: GuideProseComment) => boolean | void;
  /** A chapter's title, by its 0-based place, for the comment's heading. */
  chapterTitle: (index: number) => string | undefined;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}

/** The guide overview's Mermaid diagram, drawn by the diagram engine the
 * review server serves on demand (guides.show draws it with its own lazily
 * loaded engine). Without the engine, or for an HTML picture, null: the guide
 * chain shows the source or its note. */
export function overviewDiagramRenderer(urls: DiagramEngineUrls | null | undefined, comments?: GuideDiagramComments) {
  if (!urls) return undefined;
  return (diagram: GuideOverviewDiagram): React.ReactNode | null =>
    diagram.kind === 'mermaid' ? <GuideDiagram diagram={diagram} id="guide-overview-diagram" urls={urls} comments={comments} /> : null;
}

/** A chapter's Mermaid diagram (format version 5), the same drawing with one id per chapter. Without the engine, or
 * for an HTML picture, nothing: the chapter shows as it would with no diagram. */
export function chapterDiagramRenderer(urls: DiagramEngineUrls | null | undefined, comments?: GuideDiagramComments) {
  if (!urls) return undefined;
  return (diagram: GuideOverviewDiagram, index: number): React.ReactNode | null =>
    diagram.kind === 'mermaid' ? <GuideDiagram diagram={diagram} id={`guide-chapter-${index + 1}-diagram`} urls={urls} chapterIndex={index} comments={comments} /> : null;
}

/** True when a comment on the guide is on this diagram (the overview's without a chapter). */
function onThisDiagram(ann: CodeAnnotation, chapterIndex: number | undefined): boolean {
  return !!ann.guideProse?.diagram && ann.guideProse.chapterIndex === chapterIndex;
}

const GuideDiagram: React.FC<{
  diagram: GuideOverviewDiagram;
  id: string;
  urls: DiagramEngineUrls;
  chapterIndex?: number;
  comments?: GuideDiagramComments;
}> = ({ diagram, id, urls, chapterIndex, comments }) => {
  const block = useMemo<Block>(() => ({ id, type: 'code', language: 'mermaid', content: diagram.source, order: 0, startLine: 1 }), [id, diagram.source]);
  const all = comments?.annotations;
  // The diagram's comments not sent yet, as the diagram's overlay draws them (a ring and a number on the part).
  const annotations = useMemo<Annotation[]>(
    () =>
      (all ?? []).flatMap((ann) =>
        onThisDiagram(ann, chapterIndex)
          ? [{
              id: ann.id,
              blockId: id,
              startOffset: 0,
              endOffset: 0,
              type: AnnotationType.COMMENT,
              text: ann.text,
              originalText: ann.guideProse!.originalText,
              createdA: ann.createdAt,
              ...(ann.author ? { author: ann.author } : {}),
              diagramAnchor: ann.guideProse!.diagram!,
            }]
          : [],
      ),
    [all, chapterIndex, id],
  );
  const onAdd = comments?.onAdd;
  const chapterTitle = comments?.chapterTitle;
  const onAddAnnotation = useCallback(
    (ann: Annotation) => {
      const anchor = ann.diagramAnchor;
      if (!onAdd || !anchor || !ann.text?.trim()) return;
      const chapter = chapterIndex === undefined ? undefined : chapterTitle?.(chapterIndex);
      onAdd(ann.text, {
        id: ann.id,
        guideProse: {
          originalText: anchor.kind === 'diagram' ? '' : anchor.label,
          ...(chapterIndex !== undefined ? { chapterIndex, ...(chapter ? { chapter } : {}) } : {}),
          diagram: anchor,
        },
      });
    },
    [onAdd, chapterTitle, chapterIndex],
  );
  const onShow = comments?.onSelect;
  const onSelectAnnotation = useCallback((selected: string | null) => {
    if (selected) onShow?.(selected);
  }, [onShow]);
  const selectedId = comments?.selectedId ?? null;
  const fenceComments = useMemo<DiagramFenceProps['comments']>(
    () => (onAdd ? { annotations, onAddAnnotation, selectedAnnotationId: selectedId, onSelectAnnotation } : undefined),
    [onAdd, annotations, onAddAnnotation, selectedId, onSelectAnnotation],
  );
  // The same source block the guide chain shows without an engine.
  const source = (
    <pre className="overflow-x-auto whitespace-pre rounded-md bg-muted/50 p-3 font-mono text-[11px] text-muted-foreground">
      <code>{diagram.source}</code>
    </pre>
  );
  return (
    <>
      <ReviewDiagramFence block={block} kind="mermaid" urls={urls} fallback={source} {...(fenceComments ? { comments: fenceComments } : {})} />
      <LiveGuideThreads place={chapterIndex === undefined ? { part: 'diagram' } : { part: 'diagram', chapter_index: chapterIndex }} />
    </>
  );
};
