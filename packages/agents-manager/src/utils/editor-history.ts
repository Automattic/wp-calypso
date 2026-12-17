/**
 * The site editor's router history, published by `EditorHistoryBridge` for the
 * ability callbacks — which, being plain functions, cannot read the React
 * context it comes from.
 *
 * No history means no client-side router, so a callback has to load the whole
 * page instead.
 */

export interface EditorHistory {
	navigate: ( path: string ) => Promise< void >;
}

let editorHistory: EditorHistory | undefined;

export function setEditorHistory( history: EditorHistory | undefined ): void {
	editorHistory = history;
}

export function getEditorHistory(): EditorHistory | undefined {
	return editorHistory;
}
