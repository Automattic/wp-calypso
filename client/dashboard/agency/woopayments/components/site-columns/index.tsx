import { localizeUrl } from '@automattic/i18n-utils';
import { formatCurrency } from '@automattic/number-formatters';
import { Button, Popover } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { info } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { memo, useState, ComponentProps } from 'react';
import { Text } from '../../../../components/text';
import { urlToSlug } from '../../../../utils/url';
import type { RecordTracksEvent } from '../../types';
import type { WooPaymentsData } from '@automattic/api-core';

import './style.scss';

const EmptyValueIndicator = () => <Text tone="muted">&mdash;</Text>;

interface IneligibleReasonInfo {
	message: string;
	link: string;
	linkText: string;
}

const getIneligibleReasonInfo = ( reason: string ): IneligibleReasonInfo => {
	const defaultLink =
		'https://agencieshelp.automattic.com/knowledge-base/automattic-for-agencies-earnings/';
	const defaultLinkText = __( 'Learn more about the incentive ↗' );

	switch ( reason ) {
		case 'rejected_stripe_account':
			return {
				message: __(
					"This WooPayments site isn't eligible for commission because its Stripe account was rejected."
				),
				link: 'https://support.stripe.com/',
				linkText: __( 'Contact Stripe support ↗' ),
			};
		case 'internal_account_owner':
			return {
				message: __(
					"This WooPayments site isn't eligible for commission because it's owned by an internal account."
				),
				link: defaultLink,
				linkText: defaultLinkText,
			};
		case 'existing_merchant_after_30_days':
			return {
				message: __(
					"This WooPayments site isn't eligible for commission because it's an existing site that was connected to the agency account more than 30 days after the account was created."
				),
				link: defaultLink,
				linkText: defaultLinkText,
			};
		// Add more error code mappings here as needed
		default:
			return {
				message: __(
					"This WooPayments site isn't eligible for commission under the current program criteria."
				),
				link: defaultLink,
				linkText: defaultLinkText,
			};
	}
};

export const SiteColumn = ( { site }: { site: string } ) => {
	return urlToSlug( site );
};

export const TransactionsColumn = memo( ( { transactions }: { transactions: number | null } ) => {
	return transactions ?? <EmptyValueIndicator />;
} );
TransactionsColumn.displayName = 'TransactionsColumn';

export const CommissionsPaidColumn = memo( ( { payout }: { payout: number | null } ) => {
	return payout ? formatCurrency( payout, 'USD', { stripZeros: true } ) : <EmptyValueIndicator />;
} );
CommissionsPaidColumn.displayName = 'CommissionsPaidColumn';

export const TimeframeCommissionsColumn = memo(
	( { estimatedPayout }: { estimatedPayout: number | null } ) => {
		return estimatedPayout ? (
			formatCurrency( estimatedPayout, 'USD', { stripZeros: true } )
		) : (
			<EmptyValueIndicator />
		);
	}
);
TimeframeCommissionsColumn.displayName = 'TimeframeCommissionsColumn';

export const WooPaymentsStatusColumn = ( {
	state,
	siteId,
	recordTracksEvent,
	onContinueSetup,
}: {
	state: string;
	siteId: number;
	recordTracksEvent: RecordTracksEvent;
	onContinueSetup: ( siteId: number ) => void;
} ) => {
	if ( ! state ) {
		return (
			<Button
				onClick={ () => {
					recordTracksEvent( 'calypso_a4a_woopayments_setup_in_wp_admin' );
					onContinueSetup( siteId );
				} }
				variant="tertiary"
			>
				{ __( 'Continue setup' ) }
			</Button>
		);
	}

	const getStatusProps = (): {
		statusText: string;
		statusType: NonNullable< ComponentProps< typeof Badge >[ 'intent' ] >;
	} | null => {
		switch ( state ) {
			case 'active':
				return {
					statusText: __( 'Active' ),
					statusType: 'stable',
				};
			case 'disconnected':
				return {
					statusText: __( 'Disconnected' ),
					statusType: 'high',
				};
			default:
				return null;
		}
	};

	const statusProps = getStatusProps();

	if ( ! statusProps ) {
		return null;
	}

	return <Badge intent={ statusProps.statusType }>{ statusProps.statusText }</Badge>;
};

export const CommissionEligibilityColumn = ( {
	state,
	siteId,
	woopaymentsData,
}: {
	state: string;
	siteId: number;
	woopaymentsData?: WooPaymentsData;
} ) => {
	const [ showPopover, setShowPopover ] = useState( false );
	const [ infoIconAnchor, setInfoIconAnchor ] = useState< HTMLButtonElement | null >( null );

	// Don't show eligibility status if WooPayments is not active.
	if ( state !== 'active' ) {
		return <EmptyValueIndicator />;
	}

	// Check if site is commission eligible.
	const isCommissionEligible = woopaymentsData?.data?.commission_eligible_sites?.includes( siteId );

	// Find ineligibility reason if site is in commission_ineligible_sites.
	const ineligibleSite = woopaymentsData?.data?.commission_ineligible_sites?.find(
		( site ) => site.blog_id === siteId
	);

	const statusProps = isCommissionEligible
		? {
				statusText: __( 'Eligible' ),
				statusType: 'stable' as const,
				showInfoIcon: false,
				ineligibleReason: undefined,
			}
		: {
				statusText: __( 'Not eligible' ),
				statusType: 'high' as const,
				showInfoIcon: true,
				ineligibleReason: ineligibleSite?.ineligible_reason,
			};

	const reasonInfo = getIneligibleReasonInfo( statusProps.ineligibleReason ?? '' );

	const popoverContent = (
		<Stack direction="column" gap="md" className="woopayments-status-popover">
			<Text>{ reasonInfo.message }</Text>
			<Button
				variant="link"
				className="woopayments-status-popover__link"
				href={ localizeUrl( reasonInfo.link ) }
				target="_blank"
			>
				{ reasonInfo.linkText }
			</Button>
		</Stack>
	);

	return (
		<Stack gap="sm" align="center" justify="flex-start">
			<Badge intent={ statusProps.statusType }>{ statusProps.statusText }</Badge>
			{ statusProps.showInfoIcon && (
				<>
					<Button
						ref={ setInfoIconAnchor }
						size="small"
						icon={ info }
						iconSize={ 16 }
						__next40pxDefaultSize
						aria-label={ __( 'More information about commission eligibility' ) }
						onClick={ () => setShowPopover( ( visible ) => ! visible ) }
					/>
					{ showPopover && (
						<Popover
							anchor={ infoIconAnchor }
							placement="bottom"
							offset={ 12 }
							focusOnMount
							onFocusOutside={ () => setShowPopover( false ) }
						>
							{ popoverContent }
						</Popover>
					) }
				</>
			) }
		</Stack>
	);
};
