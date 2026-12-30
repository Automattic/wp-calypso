import { useNavigate } from '@tanstack/react-router';
import { __, sprintf } from '@wordpress/i18n';
import { useState } from 'react';
import {
	ApprovalGate,
	useIsApprovalGated,
} from '../../../../../../agency/approval/components/approval-gate';
import SetupSteps from '../../../../../../agency/payment-gateways/components/setup-steps';
import { useGatewaySiteSetup } from '../../../../../../agency/payment-gateways/hooks/use-gateway-site-setup';
import {
	PAYMENT_GATEWAYS,
	getPluginInstallUrl,
} from '../../../../../../agency/payment-gateways/utils/gateways';
import { useAnalytics } from '../../../../../../app/analytics';
import { PageHeader } from '../../../../../../components/page-header';
import PageLayout from '../../../../../../components/page-layout';
import { TextSkeleton } from '../../../../../../components/text-skeleton';
import { urlToSlug } from '../../../../../../utils/url';
import { paymentGatewaysSetupRoute } from './route';
import type { PaymentGatewayId } from '../../../../../../agency/payment-gateways/types';

export default function PaymentGatewaysSetupScreen() {
	const params = paymentGatewaysSetupRoute.useParams();
	const gateway = params.gateway as PaymentGatewayId;
	const siteId = Number( params.siteId );
	const navigate = useNavigate();
	const { recordTracksEvent } = useAnalytics();
	const { name, getSetupUrl } = PAYMENT_GATEWAYS[ gateway ];

	const {
		site,
		isLoading,
		isGatewayActive,
		otherActiveGateways,
		hasThirdPartyStripePlugin,
		installAndActivate,
		isInstalling,
	} = useGatewaySiteSetup( siteId, gateway );

	const [ hasError, setHasError ] = useState( false );
	const [ hasInstalled, setHasInstalled ] = useState( false );
	const isApprovalGated = useIsApprovalGated();
	const [ isGateOpen, setIsGateOpen ] = useState( false );
	const isInstalled = hasInstalled || isGatewayActive;

	const title = sprintf(
		/* translators: %s: payment gateway, e.g. Stripe */
		__( 'Set up %s' ),
		name
	);

	if ( ! site || isLoading ) {
		return (
			<PageLayout
				size="small"
				header={ <PageHeader title={ title } description={ <TextSkeleton length={ 60 } /> } /> }
			>
				<TextSkeleton length={ 30 } />
				<TextSkeleton length={ 30 } />
			</PageLayout>
		);
	}

	const openWpAdmin = () => {
		window.open( getSetupUrl( site.URL ), '_blank' );
	};

	const onInstallClick = async () => {
		if ( isApprovalGated ) {
			setIsGateOpen( true );
			return;
		}

		recordTracksEvent( 'calypso_a4a_payment_gateways_site_setup_install_plugin_click', {
			gateway,
			status: isInstalled ? 'installed' : 'not_installed',
		} );

		if ( isInstalled ) {
			openWpAdmin();
			return;
		}

		try {
			await installAndActivate();
			setHasInstalled( true );
			openWpAdmin();
		} catch {
			setHasError( true );
		}
	};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ title }
					description={ sprintf(
						/* translators: %1$s: payment gateway, e.g. Stripe; %2$s: site domain, e.g. example.com */
						__( 'Follow these steps to install %1$s on %2$s and start earning commissions.' ),
						name,
						urlToSlug( site.URL )
					) }
				/>
			}
		>
			{ isGateOpen && (
				<ApprovalGate kind="payment-gateways" onClose={ () => setIsGateOpen( false ) } />
			) }
			<SetupSteps
				gateway={ gateway }
				wpAdminInstallUrl={ getPluginInstallUrl( site.URL, gateway ) }
				isInstalled={ isInstalled }
				isInstalling={ isInstalling }
				hasError={ hasError }
				otherActiveGateways={ otherActiveGateways }
				hasThirdPartyStripePlugin={ hasThirdPartyStripePlugin }
				onInstallClick={ onInstallClick }
				onVisitWpAdminClick={ () =>
					recordTracksEvent( 'calypso_a4a_payment_gateways_site_setup_install_error_click', {
						gateway,
					} )
				}
				onViewCommissionsClick={ () => {
					recordTracksEvent( 'calypso_a4a_payment_gateways_site_setup_view_commissions_click', {
						gateway,
					} );
					navigate( { to: '/payment-gateways' } );
				} }
			/>
		</PageLayout>
	);
}
