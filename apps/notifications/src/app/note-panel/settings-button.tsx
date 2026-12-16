import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { cog } from '@wordpress/icons';
import { recordTracksEvent } from '../../panel/helpers/stats';
import { emit } from '../events';

export default function NoteSettingsButton( {
	onViewSettings,
}: {
	/** Opens the settings without notifying every host. */
	onViewSettings?: () => void;
} ) {
	return (
		<Button
			size="small"
			icon={ cog }
			label={ __( 'Settings' ) }
			onClick={ () => {
				recordTracksEvent( 'calypso_notification_settings_click' );
				if ( onViewSettings ) {
					onViewSettings();
				} else {
					emit( { type: 'VIEW_SETTINGS' } );
				}
			} }
		/>
	);
}
