/**
 * @vitest-environment jsdom
 */
import {
	DomainStatus,
	DomainSubtype,
	type Domain,
	type DomainForwarding,
	type Site,
} from '@automattic/api-core';
import { domainForwardingQuery, siteByIdQuery, siteDomainsQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import DomainPrimaryAddressSummary from '..';
import { render } from '../../../../../test-utils';

function renderSummary( {
	domain: customDomain = {},
	isRedirect = false,
	forwards = [],
}: {
	domain?: Partial< Domain >;
	isRedirect?: boolean;
	forwards?: Partial< DomainForwarding >[];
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
		options: { is_redirect: isRedirect },
	} as unknown as Site );
	queryClient.setQueryData(
		domainForwardingQuery( domain.domain ).queryKey,
		forwards as DomainForwarding[]
	);
	queryClient.setQueryData( siteDomainsQuery( domain.blog_id ).queryKey, [
		{ domain: 'example.wordpress.com', wpcom_domain: true },
	] as Domain[] );

	return render( <DomainPrimaryAddressSummary domain={ domain } />, { queryClient } );
}

describe( 'DomainPrimaryAddressSummary', () => {
	test( 'names the site address that the domain redirects to', async () => {
		renderSummary();

		const row = await screen.findByRole( 'link', { name: /Redirects to/ } );
		expect( row ).toHaveTextContent( 'example.wordpress.com' );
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

		const row = await screen.findByRole( 'link', { name: /Forwards to/ } );
		expect( row ).toHaveTextContent( 'example.org' );
		expect( screen.queryByText( 'Redirects to' ) ).not.toBeInTheDocument();
	} );

	test( 'marks the primary domain as the primary site address', async () => {
		renderSummary( { domain: { primary_domain: true } } );

		const row = await screen.findByRole( 'link', { name: /Primary site address/ } );
		expect( row ).toHaveAttribute( 'href', '/sites/example.wordpress.com/domains' );
		expect( screen.queryByText( 'Redirects to' ) ).not.toBeInTheDocument();
	} );

	test( 'is not shown for a domain that does not point to WordPress.com', () => {
		renderSummary( { domain: { points_to_wpcom: false } } );

		expect( screen.queryByText( 'Redirects to' ) ).not.toBeInTheDocument();
	} );

	test( 'is not shown for a non-primary domain on a site with a Site Redirect', () => {
		renderSummary( { isRedirect: true } );

		expect( screen.queryByText( 'Redirects to' ) ).not.toBeInTheDocument();
	} );

	test( 'is not shown for a domain that cannot become primary', () => {
		renderSummary( { domain: { can_set_as_primary: false } } );

		expect( screen.queryByText( 'Redirects to' ) ).not.toBeInTheDocument();
	} );

	test( 'is not shown for a domain with a connection error', () => {
		renderSummary( {
			domain: {
				domain_status: { id: DomainStatus.CONNECTION_ERROR, label: '', type: 'error' },
			},
		} );

		expect( screen.queryByText( 'Redirects to' ) ).not.toBeInTheDocument();
	} );

	test( 'is not shown for a domain-only site', () => {
		renderSummary( { domain: { is_domain_only_site: true } } );

		expect( screen.queryByText( 'Redirects to' ) ).not.toBeInTheDocument();
	} );
} );
