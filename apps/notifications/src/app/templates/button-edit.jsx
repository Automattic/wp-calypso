import { __ } from '@wordpress/i18n';
import { pencil as edit } from '@wordpress/icons';
import PropTypes from 'prop-types';
import { getEditCommentLink } from '../../panel/helpers/notes';
import { emit } from '../events';
import ActionButton from './action-button';

const EditButton = ( { note } ) => {
	const { site: siteId, post: postId, comment: commentId } = note?.meta?.ids ?? {};
	return (
		<ActionButton
			icon={ edit }
			isActive={ false }
			hotkey="e"
			onToggle={ () =>
				emit( {
					type: 'EDIT_COMMENT',
					siteId,
					postId,
					commentId,
					href: getEditCommentLink( note ),
				} )
			}
			text={ __( 'Edit' ) }
			title={ __( 'Edit comment' ) }
		/>
	);
};

EditButton.propTypes = {
	note: PropTypes.object.isRequired,
};

export default EditButton;
