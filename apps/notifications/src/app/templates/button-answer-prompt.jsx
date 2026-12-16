import { __ } from '@wordpress/i18n';
import { pin } from '@wordpress/icons';
import PropTypes from 'prop-types';
import { getNewPostLink } from '../../panel/helpers/notes';
import { emit } from '../events';
import ActionButton from './action-button';

const AnswerPromptButton = ( { note } ) => {
	const { site: siteId } = note?.meta?.ids ?? {};
	// Notifications are hosted on widgets.wp.com on WordPress.com
	const host =
		document.location.host === 'widgets.wp.com' ? 'wordpress.com' : document.location.host;
	const newPostLink = document.location.protocol + '//' + host + getNewPostLink( note );
	return (
		<ActionButton
			icon={ pin }
			isActive={ false }
			hotkey="e"
			onToggle={ () => emit( { type: 'ANSWER_PROMPT', siteId, href: newPostLink } ) }
			text={ __( 'Post Answer' ) }
			title={ __( 'Post Answer' ) }
		/>
	);
};

AnswerPromptButton.propTypes = {
	note: PropTypes.object.isRequired,
};

export default AnswerPromptButton;
