import { DomainSubtype, EmailBox, isWpError } from '@automattic/api-core';
import {
	domainQuery,
	domainsQuery,
	mailboxAccountsQuery,
	productsQuery,
	queryClient,
	rawUserPreferencesQuery,
	siteByIdQuery,
	siteProductsQuery,
	titanDkimStatusQuery,
	userMailboxesQuery,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { createLazyRoute, createRoute, Outlet } from '@tanstack/react-router';
import { __, _n } from '@wordpress/i18n';
import { IntervalLength, MailboxProvider, TitanPlanTier } from '../../emails/types';
import { hasTitanAccount } from '../../emails/utils/has-titan-account';
import { isTitanPlanTier } from '../../emails/utils/titan-tiers';
import { accountHasWarningWithSlug } from '../../utils/email-utils';
import { dashboardRedirect } from './redirect';
import { rootRoute } from './root';

export const emailsRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Emails' ),
			},
		],
	} ),
	getParentRoute: () => rootRoute,
	path: 'emails',
	component: () => <Outlet />,
	validateSearch: ( search ): { domainName: string | undefined } => {
		return {
			domainName: typeof search.domainName === 'string' ? search.domainName : undefined,
		};
	},
} );

export const emailsIndexRoute = createRoute( {
	getParentRoute: () => emailsRoute,
	path: '/',
	loader: async () => {
		const [ accounts ] = await Promise.all( [
			queryClient.ensureQueryData( userMailboxesQuery() ),
			queryClient.ensureQueryData( domainsQuery() ),
			queryClient.ensureQueryData( rawUserPreferencesQuery() ),
		] );
		// Settles the DKIM notice before first paint. `prefetchQuery` ignores a failed request,
		// which leaves the page without the notice.
		if ( hasTitanAccount( accounts ) ) {
			await queryClient.prefetchQuery( titanDkimStatusQuery() );
		}
	},
} ).lazy( () =>
	import( '../../emails' ).then( ( d ) =>
		createLazyRoute( 'emails-index' )( {
			component: d.default,
		} )
	)
);

const emailRedirectRoute = createRoute( {
	getParentRoute: () => rootRoute,
	path: 'email',
	beforeLoad: ( { location } ) => {
		throw dashboardRedirect( {
			to: emailsRoute.fullPath,
			search: true,
			hash: location.hash,
			replace: true,
		} );
	},
} );

const isMailboxProvider = ( value: unknown ): value is MailboxProvider =>
	value === MailboxProvider.Titan || value === MailboxProvider.Google;

const isIntervalLength = ( value: unknown ): value is IntervalLength =>
	value === IntervalLength.Monthly || value === IntervalLength.Annually;

const redirectIfInvalidDomain = async ( domainName: string ) => {
	try {
		await queryClient.ensureQueryData( domainQuery( domainName ) );
	} catch ( error ) {
		const supportedErrors = [
			[ 400, 'invalid_domain' ],
			[ 403, 'authorization_required' ],
		];
		if (
			isWpError( error ) &&
			supportedErrors.some(
				( [ code, errorType ] ) => error.statusCode === code && error.error === errorType
			)
		) {
			throw dashboardRedirect( {
				to: emailsRoute.fullPath,
				search: {
					domainName,
				},
			} );
		}
	}
};

export const chooseDomainRoute = createRoute( {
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
	import( '../../emails/choose-domain' ).then( ( d ) =>
		createLazyRoute( 'choose-domain' )( {
			component: d.default,
		} )
	)
);

export const chooseEmailPlanRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Choose an email solution' ),
			},
		],
	} ),
	getParentRoute: () => emailsRoute,
	path: 'choose-email-solution',
	beforeLoad: () => {
		if ( ! isEnabled( 'emails/titan-tiers' ) ) {
			throw dashboardRedirect( { to: chooseDomainRoute.fullPath } );
		}
	},
	loader: async () => {
		await queryClient.ensureQueryData( productsQuery() );
	},
} ).lazy( () =>
	import( '../../emails/choose-email-plan' ).then( ( d ) =>
		createLazyRoute( 'choose-email-plan' )( {
			component: d.default,
		} )
	)
);

export const chooseEmailSolutionRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Choose an email solution' ),
			},
		],
	} ),
	getParentRoute: () => emailsRoute,
	path: 'choose-email-solution/$domain',
	validateSearch: ( search ): { intent?: 'upgrade' } => {
		return {
			intent: search.intent === 'upgrade' ? 'upgrade' : undefined,
		};
	},
	beforeLoad: async ( { params: { domain: domainName } } ) => {
		await redirectIfInvalidDomain( domainName );
	},
	loader: async ( { params: { domain: domainName } } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );

		// Warm the same products query useEmailProduct reads (site-specific when
		// the domain has a site) so prices render on the first load instead of
		// flashing a $0 fallback.
		const products = domain.blog_id
			? queryClient.ensureQueryData( siteProductsQuery( domain.blog_id ) )
			: queryClient.ensureQueryData( productsQuery() );
		const site = queryClient.ensureQueryData( siteByIdQuery( domain.blog_id ) );

		await Promise.all( [ products, site ] );
	},
} ).lazy( () =>
	import( '../../emails/choose-email-solution' ).then( ( d ) =>
		createLazyRoute( 'choose-email-solution' )( {
			component: d.default,
		} )
	)
);

export const addMailboxRoute = createRoute( {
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
				to: chooseEmailSolutionRoute.to,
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
	import( '../../emails/add-mailbox' ).then( ( d ) =>
		createLazyRoute( 'add-mailbox' )( {
			component: d.default,
		} )
	)
);

export const setUpMailboxRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Set Up Mailbox' ),
			},
		],
	} ),
	getParentRoute: () => emailsRoute,
	path: 'set-up-mailbox/$domain',
	beforeLoad: async ( { cause, params: { domain: domainName } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );

		await redirectIfInvalidDomain( domainName );

		// Intentional call to `fetchQuery`: stale cached accounts can hide a free mailbox and redirect away.
		const existingMailboxes = await queryClient.fetchQuery(
			mailboxAccountsQuery( domain.blog_id, domainName )
		);

		const unusedMailboxesCount = existingMailboxes?.some(
			( mailbox ) =>
				mailbox.warnings.some( ( w ) => w.warning_slug === 'unused_mailboxes' ) &&
				mailbox.maximum_mailboxes - ( mailbox.emails.length || 0 )
		);

		const hasUnusedMailbox = !! unusedMailboxesCount;

		if ( ! hasUnusedMailbox ) {
			throw dashboardRedirect( {
				to: emailsRoute.fullPath,
				search: {
					domainName,
				},
			} );
		}
	},
	loader: async ( { params: { domain: domainName } } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );
		const mailboxAccounts = await queryClient.ensureQueryData(
			mailboxAccountsQuery( domain.blog_id, domainName )
		);

		await Promise.all( [ domain, mailboxAccounts ] );
	},
} ).lazy( () =>
	import( '../../emails/add-mailbox' ).then( ( d ) =>
		createLazyRoute( 'add-mailbox' )( {
			component: d.default,
		} )
	)
);

export const addEmailForwarderRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Add email forwarder' ),
			},
		],
	} ),
	getParentRoute: () => emailsRoute,
	path: 'add-forwarder',
} ).lazy( () =>
	import( '../../emails/add-forwarder' ).then( ( d ) =>
		createLazyRoute( 'add-email-forwarder' )( {
			component: d.default,
		} )
	)
);

export const mailboxesReadyRoute = createRoute( {
	head: ( { loaderData }: { loaderData?: { emails: EmailBox[]; status: string } } ) => {
		let title;
		if ( loaderData?.status === 'ready' ) {
			title =
				1 === loaderData?.emails.length
					? // eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
						_n( 'Your mailbox is ready!', 'Your mailboxes are ready!', 1 )
					: __( 'Your mailboxes are ready!' );
		} else {
			title =
				1 === loaderData?.emails.length
					? // eslint-disable-next-line @wordpress/i18n-plural-placeholder -- 1 reads the singular form the translations already have.
						_n( 'Your mailbox is almost ready!', 'Your mailboxes are almost ready!', 1 )
					: __( 'Your mailboxes are almost ready!' );
		}
		return { meta: [ { title } ] };
	},
	getParentRoute: () => emailsRoute,
	path: 'mailboxes-ready/$domain',
	beforeLoad: async ( { params: { domain: domainName } } ) => {
		await redirectIfInvalidDomain( domainName );
	},
	loader: async ( { location, params: { domain: domainName } } ) => {
		const search: Record< string, string > = location.search;
		const mailboxes = search.mailboxes?.split( ',' ) ?? [];

		// Intentional call to `fetchQuery` instead of `ensureQueryData` to bypass cache and always fetch fresh data.
		const domain = await queryClient.fetchQuery( domainQuery( domainName ) );
		const mailboxAccounts = await queryClient.fetchQuery(
			mailboxAccountsQuery( domain.blog_id, domainName )
		);

		const mailboxAccount = mailboxAccounts.find(
			( mailboxAccount ) => mailboxAccount.account_type !== 'email_forwarding'
		);
		const emails =
			mailboxAccount?.emails.filter( ( { mailbox } ) => mailboxes.includes( mailbox ) ) ?? [];

		let status;
		if (
			mailboxAccount?.account_type === 'google_workspace' &&
			accountHasWarningWithSlug( 'google_pending_tos_acceptance', mailboxAccount )
		) {
			status = 'google_pending_tos_acceptance';
		} else if (
			mailboxAccount?.account_type === 'google_workspace' &&
			domain.google_apps_subscription?.status === 'unknown'
		) {
			status = 'google_configuring';
		} else {
			status = 'ready';
		}

		return {
			mailboxAccount,
			emails,
			status,
		};
	},
} ).lazy( () =>
	import( '../../emails/mailboxes-ready' ).then( ( d ) =>
		createLazyRoute( 'mailboxes-ready' )( {
			component: d.default,
		} )
	)
);

// Redirects /emails/:domain to the mailboxes list filtered by that domain.
const emailsDomainRedirectRoute = createRoute( {
	getParentRoute: () => emailsRoute,
	path: '$domain',
	beforeLoad: ( { params: { domain } } ) => {
		throw dashboardRedirect( {
			to: emailsRoute.fullPath,
			search: { domainName: domain },
		} );
	},
} );

export const createEmailsRoutes = () => {
	return [
		emailRedirectRoute,
		emailsRoute.addChildren( [
			emailsIndexRoute,
			chooseDomainRoute,
			chooseEmailPlanRoute,
			chooseEmailSolutionRoute,
			addMailboxRoute,
			setUpMailboxRoute,
			addEmailForwarderRoute,
			mailboxesReadyRoute,
			emailsDomainRedirectRoute,
		] ),
	];
};
