import { Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { DevSiteConfigurationModal } from '../../marketplace/purchases/site-configuration-modal';
import ConnectSiteModal from './connect-site-modal';
import ImportFromPlatformModal from './import-from-platform-modal';
import ImportFromWPCOMModal from './import-from-wpcom-modal';
import AddNewSite from '.';
import type { AddNewSiteAction } from './types';

export type AddNewSiteModal = 'menu' | AddNewSiteAction | null;

/**
 * The "Add new site" menu and the modal each of its entries opens. The caller owns which one
 * is open, so the Sites page and the Home can each start it from their own button.
 */
export default function AddNewSiteModals( {
	active,
	onChange,
}: {
	active: AddNewSiteModal;
	onChange: ( next: AddNewSiteModal ) => void;
} ) {
	const close = () => onChange( null );
	switch ( active ) {
		case 'menu':
			return (
				<Modal title={ __( 'Add new site' ) } onRequestClose={ close }>
					<AddNewSite onSelectAction={ onChange } />
				</Modal>
			);
		case 'dev-site-configurations':
			return <DevSiteConfigurationModal closeModal={ close } />;
		case 'a4a-connection':
		case 'jetpack-connection':
			return <ConnectSiteModal action={ active } onClose={ close } />;
		case 'import-from-wpcom':
			return <ImportFromWPCOMModal onClose={ close } />;
		case 'import-from-platform':
			return <ImportFromPlatformModal onClose={ close } />;
		default:
			return null;
	}
}
