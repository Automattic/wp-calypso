import { activeAgencyQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { lazy, Suspense, useCallback, useState } from 'react';
import {
	ApprovalGate,
	useIsApprovalGated,
} from '../../../agency/approval/components/approval-gate';
import { AgencyNotices } from '../../../agency/components/agency-notices';
import AddGatewayToSiteModal from '../../../agency/payment-gateways/components/add-gateway-to-site';
import CommissionsTable from '../../../agency/payment-gateways/components/commissions-table';
import GatewayEarnings from '../../../agency/payment-gateways/components/gateway-earnings';
import GatewaySuggestion from '../../../agency/payment-gateways/components/gateway-suggestion';
import {
	hasReport,
	useDownloadReport,
} from '../../../agency/payment-gateways/hooks/use-download-report';
import { usePaymentGatewaysData } from '../../../agency/payment-gateways/hooks/use-payment-gateways-data';
import {
	PAYMENT_GATEWAY_IDS,
	isPaymentGatewayId,
} from '../../../agency/payment-gateways/utils/gateways';
import MissingPaymentSettingsNotice, {
	useMissingPaymentSettings,
} from '../../../agency/payouts/components/missing-payment-settings-notice';
import { useAnalytics } from '../../../app/analytics';
import { useConsumeSearchParams } from '../../../app/hooks/use-consume-search-params';
import { useLocale } from '../../../app/locale';
import { DataViewsCard } from '../../../components/dataviews-card';
import EmptyState from '../../../components/empty-state';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import { paymentGatewaysSetupRoute } from './setup/gateway/site/route';
import type { PaymentGatewayId } from '../../../agency/payment-gateways/types';

import './style.scss';

// Agencies with stores only need the program content once they open “Learn more”.
const PaymentGatewaysLanding = lazy(
	() =>
		import(
			/* webpackChunkName: "async-load-a4a-payment-gateways-landing" */ '../../../agency/payment-gateways/components/landing'
		)
);
const PaymentGatewaysLearnMoreModal = lazy(
	() =>
		import(
			/* webpackChunkName: "async-load-a4a-payment-gateways-learn-more-modal" */ '../../../agency/payment-gateways/components/landing/learn-more-modal'
		)
);
const StripeLearnMoreModal = lazy(
	() =>
		import(
			/* webpackChunkName: "async-load-a4a-stripe-learn-more-modal" */ '../../../agency/payment-gateways/components/stripe-learn-more-modal'
		)
);
const WooPaymentsLearnMoreModal = lazy(
	() =>
		import(
			/* webpackChunkName: "async-load-a4a-woopayments-learn-more-modal" */ '../../../agency/woopayments/components/woopayments-landing/learn-more-modal'
		)
);

export default function PaymentGatewaysScreen() {
	const { data: agency } = useQuery( activeAgencyQuery() );
	const agencyId = agency?.id ?? 0;
	const router = useRouter();
	const { recordTracksEvent } = useAnalytics();
	const locale = useLocale();
	const isApprovalGated = useIsApprovalGated();

	const { isLoading, sites, connectedGateways, earnings, isLoadingEarnings } =
		usePaymentGatewaysData( agencyId );
	const hasSites = sites.length > 0;
	const downloadReport = useDownloadReport( agencyId );
	const missingPaymentSettings = useMissingPaymentSettings( {
		hasCommissionActivity: hasSites,
		isLoadingActivity: isLoading,
	} );

	const [ isGateOpen, setIsGateOpen ] = useState( false );
	const [ learnMore, setLearnMore ] = useState< 'program' | PaymentGatewayId | null >( null );
	// `gateway` is unset when the agency has yet to pick one.
	const [ adding, setAdding ] = useState< { gateway?: PaymentGatewayId } | null >( null );

	const openAdd = ( gateway?: PaymentGatewayId ) => {
		setLearnMore( null );
		if ( isApprovalGated ) {
			setIsGateOpen( true );
			return;
		}
		recordTracksEvent( 'calypso_a4a_payment_gateways_add_site_button_click', {
			gateway: gateway ?? 'unset',
		} );
		setAdding( { gateway } );
	};

	const openLearnMore = ( topic: 'program' | PaymentGatewayId ) => {
		recordTracksEvent( 'calypso_a4a_payment_gateways_learn_more_click', { topic } );
		setLearnMore( topic );
	};

	// Links ask for the picker with a gateway’s id, or with any other value to start from the choice.
	useConsumeSearchParams( [ 'add-gateway' ], {
		onConsume: ( { 'add-gateway': gateway } ) =>
			openAdd( isPaymentGatewayId( gateway ) ? gateway : undefined ),
	} );

	const goToSetup = useCallback(
		( siteId: number, gateway: PaymentGatewayId ) =>
			router.navigate( {
				to: paymentGatewaysSetupRoute.fullPath,
				params: { gateway, siteId: String( siteId ) },
			} ),
		[ router ]
	);

	const header = (
		<PageHeader
			title={ __( 'Payment gateways' ) }
			description={ __(
				'Earn revenue share when your clients’ stores take payments with WooPayments or Stripe.'
			) }
			actions={
				hasSites ? (
					<Stack gap="sm" align="center" justify="flex-start" wrap="wrap">
						<Button
							__next40pxDefaultSize
							variant="tertiary"
							className="dashboard-payment-gateways-learn-more-button"
							onClick={ () => openLearnMore( 'program' ) }
						>
							{ __( 'Learn more' ) }
						</Button>
						<Button __next40pxDefaultSize variant="primary" onClick={ () => openAdd() }>
							{ __( 'Add payment gateway to site' ) }
						</Button>
					</Stack>
				) : undefined
			}
		/>
	);

	if ( isLoading ) {
		return <PageLayout header={ header } />;
	}

	const missingGateway = PAYMENT_GATEWAY_IDS.find( ( id ) => ! connectedGateways.includes( id ) );

	return (
		<PageLayout
			header={ header }
			notices={
				<AgencyNotices
					candidates={ [
						{
							id: 'missing-payment-settings',
							...missingPaymentSettings,
							notice: <MissingPaymentSettingsNotice hasCommissionActivity={ hasSites } />,
						},
					] }
				/>
			}
		>
			{ hasSites ? (
				<Stack direction="column" gap="xl">
					<GatewayEarnings
						earnings={ earnings }
						connectedGateways={ connectedGateways }
						isLoading={ isLoadingEarnings }
						locale={ locale }
					/>
					<DataViewsCard>
						<CommissionsTable
							sites={ sites }
							earnings={ earnings }
							isLoadingEarnings={ isLoadingEarnings }
							recordTracksEvent={ recordTracksEvent }
							hasReport={ hasReport }
							onDownloadReport={ downloadReport }
							onSetUp={ goToSetup }
						/>
					</DataViewsCard>
					{ missingGateway && (
						<GatewaySuggestion
							gateway={ missingGateway }
							onAdd={ () => openAdd( missingGateway ) }
							onLearnMore={ () => openLearnMore( missingGateway ) }
						/>
					) }
				</Stack>
			) : (
				<div className="dashboard-woopayments-landing-view">
					<EmptyState.Wrapper>
						<Suspense fallback={ null }>
							<PaymentGatewaysLanding onAdd={ openAdd } onLearnMore={ openLearnMore } />
						</Suspense>
					</EmptyState.Wrapper>
				</div>
			) }

			{ isGateOpen && (
				<ApprovalGate kind="payment-gateways" onClose={ () => setIsGateOpen( false ) } />
			) }
			{ adding && (
				<AddGatewayToSiteModal
					agencyId={ agencyId }
					initialGateway={ adding.gateway }
					gatewaySites={ sites }
					recordTracksEvent={ recordTracksEvent }
					onSelect={ goToSetup }
					onClose={ () => setAdding( null ) }
				/>
			) }
			<Suspense fallback={ null }>
				{ learnMore === 'program' && (
					<PaymentGatewaysLearnMoreModal
						onAdd={ openAdd }
						onLearnMore={ openLearnMore }
						onClose={ () => setLearnMore( null ) }
					/>
				) }
				{ learnMore === 'stripe' && (
					<StripeLearnMoreModal
						onAdd={ () => openAdd( 'stripe' ) }
						onClose={ () => setLearnMore( null ) }
					/>
				) }
				{ learnMore === 'woopayments' && (
					<WooPaymentsLearnMoreModal onClose={ () => setLearnMore( null ) } />
				) }
			</Suspense>
		</PageLayout>
	);
}
