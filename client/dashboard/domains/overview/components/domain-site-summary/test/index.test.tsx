/**
 * @vitest-environment jsdom
 */
import { DomainSubtype, type Domain, type Site } from '@automattic/api-core';
import { siteByIdQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import DomainSiteSettingsSummary from '..';
import { setTransientQueryParamsAtPathname } from '../../../../../app/transient-query-params';
import { render } from '../../../../../test-utils';

function renderSummary( customProps: Partial< Domain > = {}, customSite: Partial< Site > = {} ) {
	const domain = {
		domain: 'example.com',
		blog_id: 123,
		site_slug: 'example.wordpress.com',
		subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Domain Registration' },
		...customProps,
	} as Domain;

	const queryClient = new QueryClient( { defaultOptions: { queries: { staleTime: Infinity } } } );
	queryClient.setQueryData( siteByIdQuery( domain.blog_id ).queryKey, {
		name: 'My site',
		slug: 'example.wordpress.com',
		URL: 'https://example.wordpress.com',
		icon: { img: 'https://example.wordpress.com/icon.png' },
		site_migration: {},
		capabilities: { manage_options: true },
		...customSite,
	} as Site );

	return render( <DomainSiteSettingsSummary domain={ domain } />, { queryClient } );
}

describe( 'DomainSiteSettingsSummary', () => {
	afterEach( () => {
		window.history.replaceState( null, '', '/' );
		setTransientQueryParamsAtPathname( '/domains/example.com', {} );
	} );

	test( 'shows the site favicon and name, linking to the site overview', async () => {
		renderSummary();

		expect( await screen.findByRole( 'img', { name: 'My site' } ) ).toBeVisible();
		expect( screen.getByText( 'My site' ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: /Site/ } ) ).toHaveAttribute(
			'href',
			'/sites/example.wordpress.com'
		);
	} );

	test( 'does not link the site when the user came from it', async () => {
		window.history.replaceState( null, '', '/domains/example.com?back_to=site-domains' );
		renderSummary();

		expect( await screen.findByRole( 'img', { name: 'My site' } ) ).toBeVisible();
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );

	test( 'does not link the site when the sidebar remembers the user came from it', async () => {
		setTransientQueryParamsAtPathname( '/domains/example.com', { back_to: 'site-overview' } );
		renderSummary();

		expect( await screen.findByRole( 'img', { name: 'My site' } ) ).toBeVisible();
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );

	test( 'does not link a site the user cannot manage in the dashboard', async () => {
		renderSummary( {}, { capabilities: { manage_options: false } } as Partial< Site > );

		expect( await screen.findByRole( 'img', { name: 'My site' } ) ).toBeVisible();
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );

	test( 'does not link a domain-only site that cannot be attached elsewhere', async () => {
		renderSummary( { is_domain_only_site: true, can_transfer_to_other_site: false } );

		expect( await screen.findByRole( 'img', { name: 'My site' } ) ).toBeVisible();
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );

	test( 'offers to attach a domain-only domain to a site', async () => {
		renderSummary( { is_domain_only_site: true, can_transfer_to_other_site: true } );

		expect( await screen.findByRole( 'link', { name: /No site attached/ } ) ).toHaveAttribute(
			'href',
			'/domains/example.com/transfer/other-site'
		);
		expect( screen.queryByRole( 'img' ) ).not.toBeInTheDocument();
	} );
} );
