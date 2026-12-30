import { DomainSubtype, DomainStatus } from '@automattic/api-core';
import { userPurchasesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { dateI18n } from '@wordpress/date';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { billingPurchaseRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/route';
import RouterLink from '../../../../components/router-link';
import { Text } from '../../../../components/text';
import { useSiteIsPreview } from '../../../../hooks/use-site-is-preview';
import { canEnableAutoRenew, needsPaymentMethodToAutoRenew } from '../../../../utils/domain';
import type { DomainSummary, Site } from '@automattic/api-core';

function DefaultAddressExpiry( { site }: { site: Site } ) {
	const { isLoading, isPreview, expiresAt } = useSiteIsPreview( site );
	let label = '-';

	if ( ! isLoading ) {
		label =
			isPreview && expiresAt
				? sprintf(
						/* translators: %s is the date the preview site expires, e.g. September 4, 2026. */
						__( 'Expires on %s' ),
						dateI18n( 'F j, Y', expiresAt )
					)
				: __( 'Free forever' );
	}

	// Keep the span mounted while loading to avoid a Google Translate crash (react/react#11538).
	return <span>{ label }</span>;
}

export const DomainExpiryField = ( {
	inOverview,
	domain,
	site,
	value,
}: {
	inOverview: boolean;
	domain: DomainSummary;
	site?: Site;
	value: string;
} ) => {
	const { recordTracksEvent } = useAnalytics();
	const { data: purchases } = useQuery( userPurchasesQuery() );
	const purchase = purchases?.find(
		( p ) => p.ID === parseInt( domain.subscription_id ?? '0', 10 )
	);

	// Site Overview does not show the Status column, so we use this column for error messages.
	if (
		inOverview &&
		domain.subtype.id === DomainSubtype.DOMAIN_CONNECTION &&
		domain.domain_status.id === DomainStatus.CONNECTION_ERROR
	) {
		return <Text tone={ domain.domain_status.type }>{ domain.domain_status.label }</Text>;
	}

	if ( domain.expiry === null ) {
		// Wrapping span are a work around to an issue where Google Translate crashes the page.
		// A known React issue: react/react#11538
		if ( domain.subtype.id === DomainSubtype.DEFAULT_ADDRESS ) {
			return site ? <DefaultAddressExpiry site={ site } /> : <span>{ __( 'Free forever' ) }</span>;
		}
		return <span>-</span>;
	}

	const autoRenewOnLabel = needsPaymentMethodToAutoRenew( domain, purchase )
		? __( 'Needs payment method' )
		: __( 'Auto-renew is on' );

	const renewLabel = domain.auto_renewing
		? autoRenewOnLabel
		: canEnableAutoRenew( domain ) && (
				<RouterLink
					to={ billingPurchaseRoute.fullPath }
					params={ { purchaseId: domain.subscription_id } }
					onClick={ () =>
						recordTracksEvent( 'calypso_dashboard_domains_turn_on_auto_renew_click', {
							domain: domain.domain,
						} )
					}
				>
					{ __( 'Turn on auto-renew' ) }
				</RouterLink>
			);

	return (
		<Stack
			direction="column"
			align="flex-start"
			justify="flex-start"
			// eslint-disable-next-line @wordpress/no-ds-tokens -- TODO: Move to the stylesheet.
			style={ { color: 'var( --wpds-color-foreground-content-neutral )' } }
		>
			<Text tone={ domain.expired ? 'error' : undefined }>
				{ domain.expired
					? sprintf(
							/* translators: %s is the date the domain expired, e.g. September 4, 2026. */
							__( 'Expired on %s' ),
							value
						)
					: value }
			</Text>
			{ ! domain.expired && renewLabel && <Text tone="muted">{ renewLabel }</Text> }
		</Stack>
	);
};
