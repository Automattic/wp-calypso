import {
	activeAgencyQuery,
	agencyProductsQuery,
	referralsQuery,
	referralCommissionPayoutQuery,
} from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { details } from '@wordpress/icons';
import { useMemo, useState } from 'react';
import { isAgencyApproved } from '../../../agency/approval/utils';
import { AgencyNotices } from '../../../agency/components/agency-notices';
import BankDetailsNotice from '../../../agency/payouts/components/bank-details-notice';
import MissingPaymentSettingsNotice, {
	useMissingPaymentSettings,
} from '../../../agency/payouts/components/missing-payment-settings-notice';
import PayoutStatusNotice, {
	usePayoutStatusNotice,
} from '../../../agency/payouts/components/payout-status-notice';
import { useMarketplaceType } from '../../../agency/referral-mode/hooks/use-marketplace-type';
import ConsolidatedViews from '../../../agency/referrals/components/consolidated-views';
import NewReferralFeedback from '../../../agency/referrals/components/new-referral-feedback';
import NewReferralNotice from '../../../agency/referrals/components/new-referral-notice';
import ReferralsEmptyState from '../../../agency/referrals/components/referrals-empty-state';
import ReferralsList from '../../../agency/referrals/components/referrals-list';
import { DEFAULT_VIEW } from '../../../agency/referrals/dataviews/views';
import { MARKETPLACE_HOSTING_ROUTE } from '../../../agency/utils/marketplace-paths';
import { useAnalytics } from '../../../app/analytics';
import { useLocale } from '../../../app/locale';
import { DataViewsCard } from '../../../components/dataviews-card';
import { PageHeader } from '../../../components/page-header';
import PageLayout from '../../../components/page-layout';
import RouterLinkButton from '../../../components/router-link-button';
import type { Referral } from '@automattic/api-core';
import type { Action, View } from '@wordpress/dataviews';

export default function ReferralsScreen() {
	const locale = useLocale();
	const { data: agency } = useQuery( activeAgencyQuery() );
	const agencyId = agency?.id ?? 0;

	const { data: referrals = [], isLoading: isLoadingReferrals } = useQuery(
		referralsQuery( agencyId )
	);
	const { data: commissionPayout, isLoading: isLoadingCommissionPayout } = useQuery(
		referralCommissionPayoutQuery( agencyId )
	);
	const { data: products } = useQuery( agencyProductsQuery( agencyId ) );
	const { recordTracksEvent } = useAnalytics();
	const { updateMarketplaceType } = useMarketplaceType();

	const [ view, setView ] = useState< View >( DEFAULT_VIEW );
	const navigate = useNavigate();

	const actions = useMemo< Action< Referral >[] >(
		() => [
			{
				id: 'view-details',
				label: __( 'View details' ),
				isPrimary: true,
				icon: details,
				callback: ( items ) => {
					const item = items[ 0 ];
					if ( ! item ) {
						return;
					}
					recordTracksEvent( 'calypso_a4a_referrals_list_view_details_click' );
					navigate( {
						to: '/referrals/$referralId',
						params: { referralId: String( item.id ) },
					} );
				},
			},
		],
		[ navigate, recordTracksEvent ]
	);

	// Counts the pre-agency window as loading, so the empty state doesn't flash.
	const isLoading = agency === undefined || isLoadingReferrals;
	const hasReferrals = referrals.length > 0;
	const missingPaymentSettings = useMissingPaymentSettings( {
		hasCommissionActivity: hasReferrals,
		isLoadingActivity: isLoading,
	} );
	// After the first referral, the missing payment settings notice takes over.
	const payoutStatusNotice = usePayoutStatusNotice( {
		agencyId,
		enabled: ! hasReferrals && isAgencyApproved( agency ),
		isLoadingPage: isLoading,
	} );

	return (
		<PageLayout
			header={
				<PageHeader
					title={ __( 'Referrals' ) }
					description={ __( 'Refer products and services and earn commissions.' ) }
					actions={
						! isLoading && isAgencyApproved( agency ) ? (
							<RouterLinkButton
								variant="primary"
								__next40pxDefaultSize
								to={ MARKETPLACE_HOSTING_ROUTE }
								onClick={ () => {
									updateMarketplaceType( 'referral' );
									recordTracksEvent( 'calypso_a4a_referrals_make_a_referral_button_click' );
								} }
							>
								{ hasReferrals ? __( 'New referral' ) : __( 'Make a referral' ) }
							</RouterLinkButton>
						) : undefined
					}
				/>
			}
			notices={
				<>
					<NewReferralNotice />
					<AgencyNotices
						candidates={ [
							{
								id: 'missing-payment-settings',
								...missingPaymentSettings,
								notice: (
									<MissingPaymentSettingsNotice
										hasCommissionActivity={ hasReferrals }
										commissionType="referrals"
									/>
								),
							},
							{
								id: 'payout-status',
								...payoutStatusNotice,
								notice: <PayoutStatusNotice agencyId={ agencyId } source="referrals" />,
							},
						] }
					/>
					{ ! isLoading && ! hasReferrals && <BankDetailsNotice agencyId={ agencyId } /> }
				</>
			}
		>
			{ ! isLoading && ! hasReferrals ? (
				<ReferralsEmptyState agencyId={ agencyId } />
			) : (
				<>
					<ConsolidatedViews
						referrals={ referrals }
						referralCommissionPayout={ commissionPayout }
						isLoading={ isLoading }
						isLoadingCommissionPayout={ isLoadingCommissionPayout }
						locale={ locale }
						products={ products }
						recordTracksEvent={ recordTracksEvent }
					/>
					<DataViewsCard>
						<ReferralsList
							referrals={ referrals }
							view={ view }
							onChangeView={ setView }
							isLoading={ isLoading }
							actions={ actions }
							renderClient={ ( item ) => (
								<Link
									to="/referrals/$referralId"
									params={ { referralId: String( item.id ) } }
									style={ { color: 'inherit', textDecoration: 'none' } }
									onClick={ () =>
										recordTracksEvent( 'calypso_a4a_referrals_list_view_details_click' )
									}
								>
									{ item.client.email }
								</Link>
							) }
						/>
					</DataViewsCard>
				</>
			) }
			<NewReferralFeedback />
		</PageLayout>
	);
}
