import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { close } from '@wordpress/icons';
import { emit } from '../events';

const CloseButton = () => {
	const handleClose = () => {
		emit( { type: 'CLOSE_PANEL' } );
	};

	return <Button size="small" icon={ close } label={ __( 'Close' ) } onClick={ handleClose } />;
};

export default CloseButton;
