/**
 * @vitest-environment jsdom
 */
import {
	DomainSubtype,
	type Domain,
	type DomainForwarding,
	type Site,
	type User,
} from '@automattic/api-core';
import { domainForwardingQuery, siteByIdQuery, siteDomainsQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import SiteAddressRedirectNotice from '..';
import { defaultUser, render } from '../../../../../test-utils';

const userRequiringPlan = {
	...defaultUser,
	meta: {
		data: { flags: { active_flags: [ 'calypso_allow_nonprimary_domains_without_plan' ] } },
	},
} as unknown as User;

const TITLE = 'example.com is not your site’s address';
const SET_PRIMARY = 'Set example.com as primary site address';

function renderNotice( {
	domain: customDomain = {},
	siteUrl = 'https://example.wordpress.com',
	planFeatures = [],
	isFreePlan = true,
	forwards = [],
	siteDomains = [ { domain: 'example.wordpress.com', wpcom_domain: true } ],
}: {
	domain?: Partial< Domain >;
	siteUrl?: string;
	planFeatures?: string[];
	isFreePlan?: boolean;
	forwards?: Partial< DomainForwarding >[];
	siteDomains?: Partial< Domain >[];
} = {} ) {
	const domain = {
		domain: 'example.com',
		blog_id: 123,
		subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Domain Registration' },
		primary_domain: false,
		can_set_as_primary: true,
		domain_status: null,
		points_to_wpcom: true,
		is_domain_only_site: false,
		...customDomain,
	} as Domain;

	// Without an infinite stale time, the queries refetch on mount and make unmocked requests.
	const queryClient = new QueryClient( { defaultOptions: { queries: { staleTime: Infinity } } } );
	queryClient.setQueryData( siteByIdQuery( domain.blog_id ).queryKey, {
		ID: 123,
		slug: new URL( siteUrl ).host,
		URL: siteUrl,
		capabilities: { manage_options: true },
		plan: { is_free: isFreePlan, features: { active: planFeatures } },
		options: { unmapped_url: 'https://example.wordpress.com' },
	} as unknown as Site );
	queryClient.setQueryData(
		domainForwardingQuery( domain.domain ).queryKey,
		forwards as DomainForwarding[]
	);
	queryClient.setQueryData( siteDomainsQuery( domain.blog_id ).queryKey, siteDomains as Domain[] );

	return render( <SiteAddressRedirectNotice domain={ domain } />, {
		queryClient,
		user: userRequiringPlan,
	} );
}

describe( 'SiteAddressRedirectNotice', () => {
	test( 'asks a site without a paid plan to upgrade', async () => {
		renderNotice();

		expect( await screen.findByText( TITLE ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Upgrade plan' } ).getAttribute( 'href' ) ).toContain(
			'/setup/plan-upgrade'
		);
		expect( screen.queryByRole( 'button', { name: SET_PRIMARY } ) ).not.toBeInTheDocument();
	} );

	test( 'sets the domain as the primary site address on a site whose plan allows it', async () => {
		const user = userEvent.setup();
		const request = nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/sites/123/domains/primary', { domain: 'example.com' } )
			.reply( 200, {} );

		renderNotice( { planFeatures: [ 'set-primary-custom-domain' ], isFreePlan: false } );

		await user.click( await screen.findByRole( 'button', { name: SET_PRIMARY } ) );

		await waitFor( () => expect( request.isDone() ).toBe( true ) );
	} );

	test( 'is not shown when another custom domain is the primary site address', () => {
		renderNotice( {
			siteUrl: 'https://example.org',
			planFeatures: [ 'set-primary-custom-domain' ],
			isFreePlan: false,
		} );

		expect( screen.queryByText( TITLE ) ).not.toBeInTheDocument();
	} );

	test( 'is not shown when a forward of the whole domain exists', () => {
		renderNotice( { forwards: [ { subdomain: '', target_host: 'example.org' } ] } );

		expect( screen.queryByText( TITLE ) ).not.toBeInTheDocument();
	} );

	test( 'is not shown for the primary domain', () => {
		renderNotice( { domain: { primary_domain: true } } );

		expect( screen.queryByText( TITLE ) ).not.toBeInTheDocument();
	} );

	test( 'warns on a .home.blog site whose domain redirects to its free address', () => {
		renderNotice( {
			siteUrl: 'https://example.home.blog',
			siteDomains: [ { domain: 'example.home.blog', wpcom_domain: true } ],
		} );

		expect( screen.getByText( TITLE ) ).toBeVisible();
	} );
} );
