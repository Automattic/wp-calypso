import { Button, Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { useMemo, useState } from 'react';
import { ButtonStack } from '../../../../components/button-stack';
import ModalStickyFooter from '../../../components/modal-sticky-footer';
import { useManagedSites } from '../../hooks/use-managed-sites';
import { getAvailableSites } from '../../utils/sites';
import GatewayStep from './gateway-step';
import SiteStep from './site-step';
import type { GatewaySite, ManagedSite, PaymentGatewayId } from '../../types';

interface AddGatewayToSiteModalProps {
	agencyId: number;
	/** Opens on the site list for this gateway. Without it, the agency picks the gateway first. */
	initialGateway?: PaymentGatewayId;
	/** The stores that already have a gateway. */
	gatewaySites: GatewaySite[];
	recordTracksEvent: ( eventName: string, properties?: Record< string, unknown > ) => void;
	onSelect: ( siteId: number, gateway: PaymentGatewayId ) => void;
	onClose: () => void;
}

function getTitle( step: 'gateway' | 'site', gateway: PaymentGatewayId ) {
	if ( step === 'gateway' ) {
		return __( 'Which payment gateway would you like to add?' );
	}
	return gateway === 'stripe'
		? __( 'Which site would you like to add Stripe to?' )
		: __( 'Which site would you like to add WooPayments to?' );
}

/** Picks a gateway, then the site to add it to. */
export default function AddGatewayToSiteModal( {
	agencyId,
	initialGateway,
	gatewaySites,
	recordTracksEvent,
	onSelect,
	onClose,
}: AddGatewayToSiteModalProps ) {
	const [ step, setStep ] = useState< 'gateway' | 'site' >( initialGateway ? 'site' : 'gateway' );
	const [ gateway, setGateway ] = useState< PaymentGatewayId >( initialGateway ?? 'woopayments' );
	const [ selectedSite, setSelectedSite ] = useState< ManagedSite | null >( null );
	const { sites: managedSites, isLoading } = useManagedSites( agencyId );

	const availableSites = useMemo(
		() => getAvailableSites( managedSites, gatewaySites, gateway ),
		[ managedSites, gatewaySites, gateway ]
	);

	const goToSites = () => {
		recordTracksEvent( 'calypso_a4a_payment_gateways_add_gateway_select', { gateway } );
		setStep( 'site' );
	};

	const goBack = () => {
		// The next gateway has its own list, where this site may not be an option.
		setSelectedSite( null );
		setStep( 'gateway' );
	};

	const confirm = () => {
		if ( selectedSite ) {
			recordTracksEvent( 'calypso_a4a_payment_gateways_add_site_confirm_click', { gateway } );
			onSelect( selectedSite.blogId, gateway );
		}
	};

	return (
		<Modal title={ getTitle( step, gateway ) } onRequestClose={ onClose } size="large">
			{ step === 'gateway' ? (
				<GatewayStep value={ gateway } onChange={ setGateway } />
			) : (
				<SiteStep
					// Each gateway starts from its own first page and search.
					key={ gateway }
					gateway={ gateway }
					sites={ availableSites }
					gatewaySites={ gatewaySites }
					isLoading={ isLoading }
					selectedSite={ selectedSite }
					onSelectSite={ ( site ) => {
						setSelectedSite( site );
						recordTracksEvent( 'calypso_a4a_payment_gateways_add_site_select', { gateway } );
					} }
					onSitesLinkClick={ () =>
						recordTracksEvent( 'calypso_a4a_payment_gateways_add_site_sites_link_click', {
							gateway,
						} )
					}
				/>
			) }
			<ModalStickyFooter>
				<ButtonStack justify="flex-end">
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						onClick={ step === 'site' ? goBack : onClose }
					>
						{ step === 'site' ? __( 'Back' ) : __( 'Cancel' ) }
					</Button>
					{ step === 'gateway' ? (
						<Button __next40pxDefaultSize variant="primary" onClick={ goToSites }>
							{ __( 'Choose a site' ) }
						</Button>
					) : (
						<Button
							__next40pxDefaultSize
							variant="primary"
							accessibleWhenDisabled
							disabled={ ! selectedSite }
							onClick={ confirm }
						>
							{ gateway === 'stripe'
								? __( 'Add Stripe to selected site' )
								: __( 'Add WooPayments to selected site' ) }
						</Button>
					) }
				</ButtonStack>
			</ModalStickyFooter>
		</Modal>
	);
}
