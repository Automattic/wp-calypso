/**
 * @vitest-environment jsdom
 */
import {
	DomainStatus,
	DomainSubtype,
	type Domain,
	type DomainForwarding,
	type Site,
	type User,
} from '@automattic/api-core';
import { domainForwardingQuery, siteByIdQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import DomainPrimaryAddressSummary from '..';
import { defaultUser, render } from '../../../../../test-utils';

const userRequiringPlan = {
	...defaultUser,
	meta: {
		data: { flags: { active_flags: [ 'calypso_allow_nonprimary_domains_without_plan' ] } },
	},
} as unknown as User;

function renderSummary( {
	domain: customDomain = {},
	planFeatures = [],
	isFreePlan = true,
	isRedirect = false,
	forwards = [],
	user = userRequiringPlan,
}: {
	domain?: Partial< Domain >;
	planFeatures?: string[];
	isFreePlan?: boolean;
	isRedirect?: boolean;
	forwards?: Partial< DomainForwarding >[];
	user?: User;
} = {} ) {
	const domain = {
		domain: 'example.com',
		blog_id: 123,
		site_slug: 'example.wordpress.com',
		subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Domain Registration' },
		primary_domain: false,
		can_set_as_primary: true,
		// The domain-details endpoint returns no status unless the request sets `include_status`.
		domain_status: null,
		points_to_wpcom: true,
		is_domain_only_site: false,
		...customDomain,
	} as Domain;

	const queryClient = new QueryClient( { defaultOptions: { queries: { staleTime: Infinity } } } );
	queryClient.setQueryData( siteByIdQuery( domain.blog_id ).queryKey, {
		ID: 123,
		slug: 'example.wordpress.com',
		URL: 'https://example.wordpress.com',
		capabilities: { manage_options: true },
		plan: { is_free: isFreePlan, features: { active: planFeatures } },
		site_migration: {},
		options: { is_redirect: isRedirect },
	} as unknown as Site );
	queryClient.setQueryData(
		domainForwardingQuery( domain.domain ).queryKey,
		forwards as DomainForwarding[]
	);

	return render( <DomainPrimaryAddressSummary domain={ domain } />, { queryClient, user } );
}

describe( 'DomainPrimaryAddressSummary', () => {
	test( 'sends a site whose plan lacks a custom primary address to the upgrade', async () => {
		renderSummary();

		const row = await screen.findByRole( 'link', { name: /Primary site address/ } );
		expect( row ).toHaveTextContent( 'Redirects to example.wordpress.com' );
		expect( row ).toHaveTextContent( 'Upgrade to make primary' );
		expect( row.getAttribute( 'href' ) ).toContain( '/setup/plan-upgrade' );
	} );

	test( 'sends a site whose plan allows it to the site domains page', async () => {
		renderSummary( { planFeatures: [ 'set-primary-custom-domain' ], isFreePlan: false } );

		const row = await screen.findByRole( 'link', { name: /Primary site address/ } );
		expect( row ).toHaveTextContent( 'Redirects to example.wordpress.com' );
		expect( row ).not.toHaveTextContent( 'Upgrade to make primary' );
		expect( row ).toHaveAttribute( 'href', '/sites/example.wordpress.com/domains' );
	} );

	test( 'names the forward target when a forward of the whole domain exists', async () => {
		renderSummary( {
			forwards: [
				{ subdomain: 'blog', target_host: 'blog.example.org' },
				{ subdomain: '', source_path: '/docs', target_host: 'docs.example.org' },
				{ subdomain: '', target_host: 'example.org' },
			],
		} );

		const row = await screen.findByRole( 'link', { name: /Primary site address/ } );
		expect( row ).toHaveTextContent( 'Forwards to example.org' );
		expect( row ).not.toHaveTextContent( 'Redirects to' );
	} );

	test( 'marks the primary domain as primary', async () => {
		renderSummary( {
			domain: { primary_domain: true },
			planFeatures: [ 'set-primary-custom-domain' ],
			isFreePlan: false,
		} );

		const row = await screen.findByRole( 'link', { name: /Primary site address/ } );
		expect( within( row ).getByText( 'Primary' ) ).toBeVisible();
		expect( row ).not.toHaveTextContent( 'Redirects to' );
	} );

	test( 'is not shown for a non-primary domain on a site with a Site Redirect', () => {
		renderSummary( { isRedirect: true } );

		expect( screen.queryByText( 'Primary site address' ) ).not.toBeInTheDocument();
	} );

	test( 'is not shown for a domain that cannot become primary', () => {
		renderSummary( { domain: { can_set_as_primary: false } } );

		expect( screen.queryByText( 'Primary site address' ) ).not.toBeInTheDocument();
	} );

	test( 'is not shown for a domain with a connection error', () => {
		renderSummary( {
			domain: {
				domain_status: { id: DomainStatus.CONNECTION_ERROR, label: '', type: 'error' },
			},
		} );

		expect( screen.queryByText( 'Primary site address' ) ).not.toBeInTheDocument();
	} );

	test( 'is not shown for a domain-only site', () => {
		renderSummary( { domain: { is_domain_only_site: true } } );

		expect( screen.queryByText( 'Primary site address' ) ).not.toBeInTheDocument();
	} );
} );
