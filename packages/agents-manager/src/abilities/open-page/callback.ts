import apiFetch from '@wordpress/api-fetch';
import { select } from '@wordpress/data';
import { getEditorHistory } from '../../utils/editor-history';
import { isEditorPage } from '../../utils/is-editor-page';
import { loadWholePage } from '../../utils/load-whole-page';
import { errorResult, successResult } from '../ability-result';
import {
	adminUrl,
	getLoadedPageId,
	navigateEditorWithoutSaving,
} from '../editor-navigate/callback';
import type { DirtyEntityRecord } from '../save-changes/callback';
import type { AbilityResult } from '../types';

function getUnsavedTitles(): string[] {
	const dirtyRecords: ( DirtyEntityRecord & { title: string } )[] =
		select( 'core' ).__experimentalGetDirtyEntityRecords();

	// Some records have no title, such as the site settings.
	return dirtyRecords.map( ( { title, name } ) => title || name );
}

/**
 * Opens a page and keeps every unsaved change. Without a router it takes a page load, which would
 * lose them and ask the user to confirm leaving, so it's refused while there are any.
 */
export async function openPageCallback( {
	pageId,
}: {
	pageId?: unknown;
} ): Promise< AbilityResult > {
	if ( ! isEditorPage() ) {
		return errorResult( 'The editor is not open.' );
	}

	if ( ! Number.isInteger( pageId ) ) {
		return errorResult( 'The editor stayed put: pageId must be the ID of a page.' );
	}

	try {
		// From the server, because core-data keeps answering with what it fetched first. The editor
		// shows only an error for a page that isn't there.
		const { status } = await apiFetch< { status: string } >( {
			path: `/wp/v2/pages/${ pageId }?context=edit&_fields=status`,
		} );

		if ( status === 'trash' ) {
			return errorResult( 'The editor stayed put: that page is in the trash.' );
		}
	} catch ( error ) {
		return errorResult( `The editor stayed put: ${ ( error as Error ).message }` );
	}

	if ( getEditorHistory() ) {
		return navigateEditorWithoutSaving( `page/${ pageId }`, 'Opened the page.' );
	}

	if ( getLoadedPageId() === pageId ) {
		return successResult( 'The page is already open.' );
	}

	const unsavedTitles = getUnsavedTitles();

	if ( unsavedTitles.length ) {
		return errorResult(
			`The editor stayed put: opening a page here reloads the editor, which would lose the unsaved changes to ${ unsavedTitles.join(
				', '
			) }. Ask the user to save or discard them first.`
		);
	}

	// The post editor, because the site editor needs a block theme and more capabilities. An edit
	// made before the load would bring up the "Leave site?" prompt.
	loadWholePage(
		adminUrl( `post.php?post=${ pageId }&action=edit` ),
		() => ! getUnsavedTitles().length
	);

	return successResult( 'Opening the page…', { fullPageLoad: true } );
}
