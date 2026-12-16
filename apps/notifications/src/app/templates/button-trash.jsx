import { __ } from '@wordpress/i18n';
import { trash } from '@wordpress/icons';
import PropTypes from 'prop-types';
import ActionButton from './action-button';
import { useRemoveNote } from './use-note-mutations';

const TrashButton = ( { note, goBack } ) => {
	const { isBusy, remove } = useRemoveNote( note, goBack );

	return (
		<ActionButton
			icon={ trash }
			isActive={ false }
			isDestructive
			isBusy={ isBusy }
			hotkey="t"
			onToggle={ () => remove( 'trash' ) }
			text={ __( 'Trash' ) }
			title={ __( 'Trash comment' ) }
		/>
	);
};

TrashButton.propTypes = {
	note: PropTypes.object.isRequired,
	goBack: PropTypes.func.isRequired,
};

export default TrashButton;
