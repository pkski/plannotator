/**
 * The code-review diagram engine's entry (see build.ts and
 * packages/review-editor/utils/diagramEngineContract.ts). Never imported by
 * the review page's own graph: the page imports the BUILT file by URL.
 *
 * Read-only, except a guide's diagram: the Markdown preview comments on
 * rendered text, not on diagram parts; a guide's diagram (`comments`) takes
 * comments on its parts, which the review sends as live threads. No Ask AI.
 */
import React from 'react';
import { MermaidBlock } from '@plannotator/ui/components/MermaidBlock';
import { GraphvizBlock } from '@plannotator/ui/components/GraphvizBlock';
import {
  DIAGRAM_ENGINE_API_VERSION,
  type DiagramFenceProps,
} from '../../../packages/review-editor/utils/diagramEngineContract';

export const apiVersion = DIAGRAM_ENGINE_API_VERSION;

export function DiagramFence({ kind, block, comments }: DiagramFenceProps) {
  // A guide's diagram takes comments on its parts (`comments`); every other fence is read-only.
  const props = comments
    ? {
        block,
        annotations: comments.annotations,
        onAddAnnotation: comments.onAddAnnotation,
        selectedAnnotationId: comments.selectedAnnotationId ?? null,
        ...(comments.onSelectAnnotation ? { onSelectAnnotation: comments.onSelectAnnotation } : {}),
        sourceOnError: true,
        scrollOnSelect: false,
      }
    : { block, readOnly: true };
  return kind === 'mermaid' ? <MermaidBlock {...props} /> : <GraphvizBlock {...props} />;
}
