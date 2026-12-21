import { select } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { getCurrentPost } from '../../utils/editor-blocks';
import { successResult } from '../ability-result';
import type { DirtyEntityRecord } from '../save-changes/callback';
import type { AbilityResult } from '../types';

// Unsaved edits included, so an agent can change a list without dropping what's there.
const EDITED_POST_FIELDS = [ 'featured_media', 'categories', 'tags' ];

export function getEditorStateCallback(): AbilityResult {
	const editor = select( 'core/editor' );
	const post = getCurrentPost();
	const dirtyRecords: ( DirtyEntityRecord & { title: string } )[] =
		select( 'core' ).__experimentalGetDirtyEntityRecords();

	return successResult( __( 'Read the editor state.', __i18n_text_domain__ ), {
		open: post
			? {
					...post,
					status: editor.getCurrentPostAttribute( 'status' ),
					...Object.fromEntries(
						EDITED_POST_FIELDS.map( ( field ) => [
							field,
							editor.getEditedPostAttribute( field ),
						] ).filter( ( [ , value ] ) => value !== undefined )
					),
				}
			: null,
		unsavedChanges: dirtyRecords.map( ( { name, key, title } ) => ( {
			type: name,
			id: key,
			title,
		} ) ),
	} );
}
