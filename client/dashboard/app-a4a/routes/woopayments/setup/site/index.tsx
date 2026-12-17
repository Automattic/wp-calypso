import { useNavigate } from '@tanstack/react-router';
import { __, sprintf } from '@wordpress/i18n';
import { useState } from 'react';
import {
	ApprovalGate,
	useIsApprovalGated,
} from '../../../../../agency/approval/components/approval-gate';
import SetupSteps from '../../../../../agency/woopayments/components/setup-steps';
import { useWooPaymentsSiteSetup } from '../../../../../agency/woopayments/hooks/use-woopayments-site-setup';
import { useAnalytics } from '../../../../../app/analytics';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import { TextSkeleton } from '../../../../../components/text-skeleton';
import { getSiteDisplayUrl } from '../../../../../utils/site-url';
import { wooPaymentsSetupRoute } from './route';

export default function WooPaymentsSetupScreen() {
	const { siteId: siteIdParam } = wooPaymentsSetupRoute.useParams();
	const siteId = Number( siteIdParam );
	const navigate = useNavigate();
	const { recordTracksEvent } = useAnalytics();

	const { site, isLoading, status, setupUrl, installAndActivate, isInstalling } =
		useWooPaymentsSiteSetup( siteId );
	const { woocommerceStatus, woocommercePaymentsStatus, isWooPaymentsActive } = status;

	const [ error, setError ] = useState( false );
	const [ isInstalled, setIsInstalled ] = useState( false );
	const isApprovalGated = useIsApprovalGated();
	const [ isGateOpen, setIsGateOpen ] = useState( false );

	const onInstallClick = async () => {
		if ( isApprovalGated ) {
			setIsGateOpen( true );
			return;
		}

		recordTracksEvent( 'calypso_a4a_woopayments_site_setup_install_plugin_click', {
			status: isInstalled ? 'installed' : 'not_installed',
			woocommerce_status: woocommerceStatus,
			woocommerce_payments_status: woocommercePaymentsStatus,
		} );

		if ( isInstalled || isWooPaymentsActive ) {
			if ( setupUrl ) {
				window.open( setupUrl, '_blank' );
			}
			return;
		}

		try {
			await installAndActivate();
			if ( setupUrl ) {
				window.open( setupUrl, '_blank' );
			}
			setIsInstalled( true );
		} catch {
			setError( true );
		}
	};

	if ( ! site || isLoading ) {
		return (
			<PageLayout
				size="small"
				header={
					<PageHeader
						title={ __( 'Set up WooPayments' ) }
						description={ <TextSkeleton length={ 60 } /> }
					/>
				}
			>
				<TextSkeleton length={ 30 } />
				<TextSkeleton length={ 30 } />
			</PageLayout>
		);
	}

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Set up WooPayments' ) }
					description={ sprintf(
						// translators: %s is the site domain, e.g. example.com
						__( 'Follow these steps to install WooPayments on %s and start earning commissions.' ),
						getSiteDisplayUrl( site )
					) }
				/>
			}
		>
			{ isGateOpen && <ApprovalGate kind="woopayments" onClose={ () => setIsGateOpen( false ) } /> }
			<SetupSteps
				wpAdminInstallUrl={ `${ site.URL }/wp-admin/plugin-install.php?s=woopayments&tab=search&type=term` }
				isWooPaymentsActive={ isWooPaymentsActive }
				isInstalled={ isInstalled }
				isInstalling={ isInstalling }
				hasError={ error }
				onInstallClick={ onInstallClick }
				onVisitWpAdminClick={ () =>
					recordTracksEvent( 'calypso_a4a_woopayments_site_setup_install_plugin_error_click' )
				}
				onViewCommissionsClick={ () => {
					recordTracksEvent( 'calypso_a4a_woopayments_site_setup_view_commissions_click' );
					navigate( { to: '/woopayments' } );
				} }
			/>
		</PageLayout>
	);
}
