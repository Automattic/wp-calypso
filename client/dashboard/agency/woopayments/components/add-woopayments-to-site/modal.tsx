import { Button, Modal } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Link, Stack } from '@wordpress/ui';
import { useState } from 'react';
import { ButtonStack } from '../../../../components/button-stack';
import RouterLink from '../../../../components/router-link';
import { Text } from '../../../../components/text';
import ModalStickyFooter from '../../../components/modal-sticky-footer';
import AddWooPaymentsToSiteTable, { type WooPaymentsSiteItem } from './add-site-table';
import type { RecordTracksEvent } from '../../types';

const A4A_SITES_LINK = '/sites';

interface AddWooPaymentsToSiteModalProps {
	agencyId: number;
	excludedSiteIds: number[];
	recordTracksEvent: RecordTracksEvent;
	onSelectSite: ( siteId: number ) => void;
	onClose: () => void;
	/**
	 * Set to false in apps without the dashboard's TanStack Router, so the
	 * Sites link renders a plain anchor for the host app's own router.
	 */
	shouldUseRouterLink?: boolean;
}

export default function AddWooPaymentsToSiteModal( {
	agencyId,
	excludedSiteIds,
	recordTracksEvent,
	onSelectSite,
	onClose,
	shouldUseRouterLink = false,
}: AddWooPaymentsToSiteModalProps ) {
	const [ selectedSite, setSelectedSite ] = useState< WooPaymentsSiteItem | null >( null );

	const onSitesDashboardClick = () =>
		recordTracksEvent( 'calypso_a4a_woopayments_add_site_modal_sites_dashboard_click' );

	const handleAddSite = () => {
		if ( selectedSite ) {
			recordTracksEvent( 'calypso_a4a_woopayments_add_site_confirm_click' );
			onSelectSite( selectedSite.rawSite.blog_id );
		}
	};

	return (
		<Modal
			title={ __( 'Which site would you like to add WooPayments to?' ) }
			onRequestClose={ onClose }
			size="large"
		>
			<Stack direction="column" gap="xl">
				<Text>
					{ createInterpolateElement(
						__(
							"If you don't see the site in the list, connect it first via the <a>Sites Dashboard</a>."
						),
						{
							a: shouldUseRouterLink ? (
								<RouterLink to={ A4A_SITES_LINK } onClick={ onSitesDashboardClick } />
							) : (
								<Link href={ A4A_SITES_LINK } onClick={ onSitesDashboardClick } />
							),
						}
					) }
				</Text>
				<AddWooPaymentsToSiteTable
					agencyId={ agencyId }
					excludedSiteIds={ excludedSiteIds }
					selectedSite={ selectedSite }
					setSelectedSite={ setSelectedSite }
					recordTracksEvent={ recordTracksEvent }
				/>
			</Stack>
			<ModalStickyFooter>
				<ButtonStack justify="flex-end">
					<Button __next40pxDefaultSize variant="tertiary" onClick={ onClose }>
						{ __( 'Cancel' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						onClick={ handleAddSite }
						disabled={ ! selectedSite }
					>
						{ __( 'Add WooPayments to selected site' ) }
					</Button>
				</ButtonStack>
			</ModalStickyFooter>
		</Modal>
	);
}
