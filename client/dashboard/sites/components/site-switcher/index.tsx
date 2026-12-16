import { MenuGroup, MenuItem, Icon, Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { plus } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { useAnalytics } from '../../../app/analytics';
import AddNewSite from '../../site-list/components/add-new-site';
import { SiteSwitcherBase } from './base';
import type { SiteSwitcherProps } from './types';

const SiteSwitcher = ( props: SiteSwitcherProps ) => {
	const { recordTracksEvent } = useAnalytics();
	const [ isAddSiteModalOpen, setIsAddSiteModalOpen ] = useState( false );
	return (
		<>
			<SiteSwitcherBase { ...props }>
				{ ( { onClose } ) => (
					<MenuGroup>
						<MenuItem
							onClick={ () => {
								recordTracksEvent( 'calypso_dashboard_site_switcher_add_new_site_click' );
								onClose();
								setIsAddSiteModalOpen( true );
							} }
						>
							<Stack gap="sm" align="center" justify="flex-start">
								<Icon icon={ plus } />
								<span>{ __( 'Add new site' ) }</span>
							</Stack>
						</MenuItem>
					</MenuGroup>
				) }
			</SiteSwitcherBase>
			{ isAddSiteModalOpen && (
				<Modal
					title={ __( 'Add new site' ) }
					onRequestClose={ () => setIsAddSiteModalOpen( false ) }
				>
					<AddNewSite context="sites-dashboard" />
				</Modal>
			) }
		</>
	);
};

export default SiteSwitcher;
