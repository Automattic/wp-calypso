import page from '@automattic/calypso-router';
import { redirectToMultiSiteDashboard } from 'calypso/controller';

/**
 * The domain and email panes shown next to the classic domain and site lists now live in the
 * Dashboard; their URLs only remain as redirects so that old links keep working.
 * @param {Object} roots
 * @param {string} roots.domainRoot      The root of the domain overview pane, e.g. `/overview/site-domain/domain`.
 * @param {string} roots.emailRoot       The root of the email pane, e.g. `/overview/site-domain/email`.
 * @param {string} roots.contactInfoRoot The root of the contact info pane, e.g. `/overview/site-domain/contact-info/edit`.
 */
export function registerDomainPaneRedirects( { domainRoot, emailRoot, contactInfoRoot } ) {
	const redirects = [
		[ `${ domainRoot }/:domain/:site`, ( { domain } ) => `/domains/${ domain }` ],
		[ `${ domainRoot }/:domain/dns/:site`, ( { domain } ) => `/domains/${ domain }/dns` ],
		[ `${ domainRoot }/:domain/dns/add/:site`, ( { domain } ) => `/domains/${ domain }/dns/add` ],
		[ `${ domainRoot }/:domain/dns/edit/:site`, ( { domain } ) => `/domains/${ domain }/dns/edit` ],
		[
			`${ domainRoot }/:domain/transfer/other-site/:site`,
			( { domain } ) => `/domains/${ domain }/transfer/other-site`,
		],
		[ `${ contactInfoRoot }/:domain/:site`, ( { domain } ) => `/domains/${ domain }/contact-info` ],
		[
			`${ emailRoot }/:domain/:site`,
			( { domain } ) => `/emails/choose-email-solution/${ domain }`,
		],
		[
			`${ emailRoot }/:domain/compare/:site`,
			( { domain } ) => `/emails/choose-email-solution/${ domain }`,
		],
		[
			`${ emailRoot }/:domain/titan/new/:site`,
			( { domain } ) => `/emails/choose-email-solution/${ domain }`,
		],
		[ `${ emailRoot }/:domain/forwarding/add/:site`, () => '/emails/add-forwarder' ],
	];

	redirects.forEach( ( [ path, getPath ] ) =>
		page( path, redirectToMultiSiteDashboard( getPath, 'domain-pane' ) )
	);
}
