import {
	domainQuery,
	mailboxAccountsQuery,
	productsQuery,
	queryClient,
	siteByIdQuery,
	siteProductsQuery,
} from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../../../app/router/redirect';
import { IntervalLength, MailboxProvider, TitanPlanTier } from '../../../../../../../emails/types';
import { isTitanPlanTier } from '../../../../../../../emails/utils/titan-tiers';
import { emailsChooseEmailSolutionDomainRoute } from '../../../../choose-email-solution/domain/route';
import { emailsRoute, redirectIfInvalidDomain } from '../../../../route';

export const emailsAddMailboxRoute = createRoute( {
	head: ( { params } ) => ( {
		meta: [
			{
				title:
					params.provider === MailboxProvider.Titan
						? __( 'Add Professional Email' )
						: __( 'Add Google Workspace' ),
			},
		],
	} ),
	getParentRoute: () => emailsRoute,
	path: 'add-mailbox/$domain/$provider/$interval',
	validateSearch: ( search ): { tier?: TitanPlanTier } => {
		return {
			tier: isTitanPlanTier( search.tier ) ? search.tier : undefined,
		};
	},
	beforeLoad: async ( { params: { domain: domainName, provider, interval } } ) => {
		await redirectIfInvalidDomain( domainName );

		if (
			// @ts-expect-error The provider param can be anything.
			! Object.values( MailboxProvider ).includes( provider ) ||
			// @ts-expect-error The interval param can be anything.
			! Object.values( IntervalLength ).includes( interval )
		) {
			throw dashboardRedirect( {
				to: emailsChooseEmailSolutionDomainRoute.to,
				params: { domain: domainName },
			} );
		}
	},
	loader: async ( { params: { domain: domainName } } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );

		// useEmailProduct reads site-specific products when the domain has a
		// blog_id and only falls back to the global products list otherwise, so
		// warm the same query the component will read to avoid a cold-load crash.
		const products = domain.blog_id
			? queryClient.ensureQueryData( siteProductsQuery( domain.blog_id ) )
			: queryClient.ensureQueryData( productsQuery() );
		const site = queryClient.ensureQueryData( siteByIdQuery( domain.blog_id ) );
		const mailboxAccounts = queryClient.ensureQueryData(
			mailboxAccountsQuery( domain.blog_id, domainName )
		);

		await Promise.all( [ products, site, mailboxAccounts ] );
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'emails-add-mailbox' )( {
			component: d.default,
		} )
	)
);
