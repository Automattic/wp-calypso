/**
 * The editor ability implementations. This module carries the editor stack
 * (checkpoint engine, style application), so it must only be reached through
 * the lazy facade in `./index.ts` — never import it statically from shared
 * chat code.
 */

import { registerAbility, registerAbilityCategory } from '@wordpress/abilities';
import {
	canSwapCheckpoint,
	clearCheckpoint,
	hasCheckpoint,
	restoreCheckpoint,
	swapCheckpoint,
} from '../utils/checkpoints';
import { applyBlockEditsAbility } from './apply-block-edits';
import { applyUpdateThemeAbility } from './apply-update-theme';
import { captureCanvasAbility } from './capture-canvas';
import { BIG_SKY_ABILITY_CATEGORY } from './constants';
import { editEntityRecordAbility } from './edit-entity-record';
import { editorNavigateAbility } from './editor-navigate';
import { getBlockTreeAbility } from './get-block-tree';
import { getEditorStateAbility } from './get-editor-state';
import { getGlobalStylesAbility } from './get-global-styles';
import { openHelpCenterAbility } from './open-help-center';
import { openPageAbility } from './open-page';
import { restoreCheckpointAbility } from './restore-checkpoint';
import { saveChangesAbility } from './save-changes';
import { setSiteLogoAbility } from './set-site-logo';
import { showComponentAbility } from './show-component';
import { showTemplateAbility } from './show-template';
import { streamPageDesignAbility } from './stream-page-design';
import type { Ability } from '@wordpress/abilities';

// The editor abilities AM owns. Adding an ability = add its folder under
// `abilities/` and list it here.
export const EDITOR_ABILITIES: Ability[] = [
	applyBlockEditsAbility,
	applyUpdateThemeAbility,
	captureCanvasAbility,
	editEntityRecordAbility,
	editorNavigateAbility,
	openHelpCenterAbility,
	openPageAbility,
	restoreCheckpointAbility,
	saveChangesAbility,
	setSiteLogoAbility,
	showComponentAbility,
	streamPageDesignAbility,
	getBlockTreeAbility,
	getEditorStateAbility,
	getGlobalStylesAbility,
	showTemplateAbility,
];

// Registration is one-time per page load.
let hasRegistered = false;

/**
 * Registers the editor abilities in the `@wordpress/abilities` registry.
 *
 * The chat runs them through `amToolProvider`; Big Sky's site build calls
 * `apply-block-edits` from the registry.
 */
export async function registerEditorAbilities(): Promise< void > {
	if ( hasRegistered ) {
		return;
	}

	hasRegistered = true;

	// Register the category before the abilities that reference it.
	try {
		await registerAbilityCategory( BIG_SKY_ABILITY_CATEGORY, {
			label: 'Big Sky',
			description: 'Big Sky abilities',
		} );
	} catch {
		// Category may already be registered.
	}

	for ( const ability of EDITOR_ABILITIES ) {
		try {
			await registerAbility( ability );
		} catch ( error ) {
			// eslint-disable-next-line no-console
			console.warn( `[AgentsManager] Failed to register ability: ${ ability.name }`, error );
		}
	}
}

// Re-exported for the facade.
export { useBlockSuggestions } from '../hooks/use-block-suggestions';
export { getAgentBlockId } from '../utils/block-ids';
export { getAvailableCheckpoints } from '../utils/checkpoints';
export {
	getEditorContentContext,
	preloadEditorContentContext,
} from '../utils/editor-content-context';
export { getEditorPostContext } from '../utils/editor-post-context';
export { getEditorEmptyViewSuggestions } from '../utils/editor-suggestions';
export { getPageContentMarkup } from '../utils/page-content-markup';
export { getPageStructure } from '../utils/page-structure';

/** What the chat's Undo needs of AM's checkpoint store. */
export const checkpointActions = {
	hasCheckpoint,
	restoreCheckpoint,
	canSwapCheckpoint,
	swapCheckpoint,
	clearCheckpoint,
};
