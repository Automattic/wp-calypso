import { DomainSubtype } from '@automattic/api-core';
import { domainsQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../app/router/redirect';
import { IntervalLength, MailboxProvider, TitanPlanTier } from '../../../../emails/types';
import { isTitanPlanTier } from '../../../../emails/utils/titan-tiers';
import { emailsRoute } from '../route';

const isMailboxProvider = ( value: unknown ): value is MailboxProvider =>
	value === MailboxProvider.Titan || value === MailboxProvider.Google;

const isIntervalLength = ( value: unknown ): value is IntervalLength =>
	value === IntervalLength.Monthly || value === IntervalLength.Annually;

export const emailsChooseDomainRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Choose a domain' ),
			},
		],
	} ),
	getParentRoute: () => emailsRoute,
	path: 'choose-domain',
	// Set when the user picked a plan before picking a domain.
	validateSearch: (
		search
	): { provider?: MailboxProvider; interval?: IntervalLength; tier?: TitanPlanTier } => {
		if ( ! isMailboxProvider( search.provider ) || ! isIntervalLength( search.interval ) ) {
			return {};
		}
		return {
			provider: search.provider,
			interval: search.interval,
			tier: isTitanPlanTier( search.tier ) ? search.tier : undefined,
		};
	},
	loader: async () => {
		const domains = await queryClient.ensureQueryData( domainsQuery() );
		const hasEmailableDomains = domains.some(
			( domain ) => domain.subtype.id !== DomainSubtype.DEFAULT_ADDRESS
		);

		// The emails page explains how to get a domain.
		if ( ! hasEmailableDomains ) {
			throw dashboardRedirect( { to: emailsRoute.fullPath } );
		}
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'emails-choose-domain' )( {
			component: d.default,
		} )
	)
);
