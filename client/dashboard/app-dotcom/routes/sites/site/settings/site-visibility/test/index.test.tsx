/**
 * @vitest-environment jsdom
 */

import { DomainSubtype } from '@automattic/api-core';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import SiteSettingsSiteVisibilityScreen from '..';
import { APP_CONTEXT_DEFAULT_CONFIG } from '../../../../../../../app/context';
import { render } from '../../../../../../../test-utils';
import { isDashboardBackport } from '../../../../../../../utils/is-dashboard-backport';
import type { Site, SiteSettings } from '@automattic/api-core';

vi.mock( '../../../../../../../utils/is-dashboard-backport', async () => {
	const actual = await vi.importActual<
		typeof import( '../../../../../../../utils/is-dashboard-backport' )
	>( '../../../../../../../utils/is-dashboard-backport' );
	return { isDashboardBackport: vi.fn( actual.isDashboardBackport ) };
} );

const { isDashboardBackport: actualIsDashboardBackport } = await vi.importActual<
	typeof import( '../../../../../../../utils/is-dashboard-backport' )
>( '../../../../../../../utils/is-dashboard-backport' );

afterEach( () => {
	vi.mocked( isDashboardBackport ).mockImplementation( actualIsDashboardBackport );
} );

const site = {
	ID: 1,
	slug: 'test-site.wordpress.com',
	launch_status: 'launched',
} as Site;

async function expectWpcomstagingWarning() {
	await waitFor(
		() => {
			expect( screen.getByText( /This domain is intended for temporary use/ ) ).toBeInTheDocument();
		},
		{ timeout: 3000 }
	);
}

function mockSite(
	mockedSite: Site,
	{
		domains = [ mockedSite.slug ],
		primary_domain = domains[ 0 ] || mockedSite.slug,
	}: {
		domains?: string[];
		primary_domain?: string;
	} = {}
) {
	const domainObjects = domains.map( ( domain ) => {
		return {
			domain,
			blog_id: mockedSite.ID,
			subtype: {
				id:
					domain.endsWith( '.wordpress.com' ) || domain.endsWith( '.wpcomstaging.com' )
						? DomainSubtype.DEFAULT_ADDRESS
						: DomainSubtype.DOMAIN_REGISTRATION,
				label: 'Does not matter',
			},
			tags: domain.endsWith( '.wpcomstaging.com' ) ? [ 'wpcom_staging' ] : [],
			primary_domain: domain === primary_domain,
		};
	} );

	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/sites/${ mockedSite.slug }` )
		.query( true )
		.reply( 200, mockedSite )
		.get( '/rest/v1.2/all-domains' )
		.query( true )
		.reply( 200, { domains: domainObjects } );
}

function mockSettings( settings: SiteSettings ) {
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.4/sites/${ site.ID }/settings` )
		.query( true )
		.reply( 200, { settings } );
}

// The save stays pending until the test calls `release`, so it can check the disabled button.
function mockSettingsSaved( settings: SiteSettings ) {
	const { promise: released, resolve: release } = Promise.withResolvers< void >();
	const scope = nock( 'https://public-api.wordpress.com' )
		.post( `/rest/v1.4/sites/${ site.ID }/settings`, { ...settings } )
		.reply( async () => {
			await released;
			return [ 200 ];
		} );
	return { scope, release };
}

describe( '<SiteSettingsSiteVisibilityScreen>', () => {
	describe( 'Launched site', () => {
		test( 'hides search engine and 3rd party checkboxes when private', async () => {
			mockSite( site );
			mockSettings( {
				blog_public: -1,
				wpcom_public_coming_soon: 0,
				wpcom_data_sharing_opt_out: false,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug={ site.slug } /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Private' } ) ).toBeChecked();
			} );

			expect( screen.queryByRole( 'checkbox' ) ).not.toBeInTheDocument();
		} );

		test( 'hides search engine and 3rd party checkboxes when coming soon', async () => {
			mockSite( site );
			mockSettings( {
				blog_public: 0,
				wpcom_public_coming_soon: 1,
				wpcom_data_sharing_opt_out: false,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug={ site.slug } /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Coming soon' } ) ).toBeChecked();
			} );

			expect( screen.queryByRole( 'checkbox' ) ).not.toBeInTheDocument();
		} );

		test( 'data sharing opt-out is disabled and force checked when site is not crawlable', async () => {
			const user = userEvent.setup();

			mockSite( site );
			mockSettings( {
				blog_public: 0,
				wpcom_public_coming_soon: 0,
				wpcom_data_sharing_opt_out: false,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug={ site.slug } /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Public' } ) ).toBeChecked();
			} );
			const notCrawlable = screen.getByRole( 'checkbox', { name: /Discourage search engines/ } );
			const preventThirdParty = screen.getByRole( 'checkbox', { name: /Prevent third-party/ } );

			expect( notCrawlable ).toBeChecked();
			expect( preventThirdParty ).toBeChecked();
			expect( preventThirdParty ).toBeDisabled();

			await user.click( notCrawlable );

			expect( notCrawlable ).not.toBeChecked();
			expect( preventThirdParty ).toBeChecked();
			expect( preventThirdParty ).toBeEnabled();

			await user.click( preventThirdParty );
			await user.click( notCrawlable );

			expect( notCrawlable ).toBeChecked();
			expect( preventThirdParty ).toBeChecked();
			expect( preventThirdParty ).toBeDisabled();
		} );

		test( 'switching away from public resets data sharing and crawlable settings', async () => {
			const user = userEvent.setup();

			mockSite( site );
			mockSettings( {
				blog_public: 1,
				wpcom_public_coming_soon: 0,
				wpcom_data_sharing_opt_out: true,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug={ site.slug } /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Public' } ) ).toBeChecked();
			} );

			const notCrawlable = screen.getByRole( 'checkbox', { name: /Discourage search engines/ } );
			const preventThirdParty = screen.getByRole( 'checkbox', { name: /Prevent third-party/ } );

			expect( notCrawlable ).not.toBeChecked();
			expect( preventThirdParty ).toBeChecked();

			await user.click( notCrawlable );

			expect( notCrawlable ).toBeChecked();
			expect( preventThirdParty ).toBeChecked();

			await user.click( screen.getByRole( 'radio', { name: 'Private' } ) );
			await user.click( screen.getByRole( 'radio', { name: 'Public' } ) );

			// Reselect checkbox elements because we expect them to have re-rendered.
			expect(
				screen.getByRole( 'checkbox', { name: /Discourage search engines/ } )
			).not.toBeChecked();
			expect( screen.getByRole( 'checkbox', { name: /Prevent third-party/ } ) ).toBeChecked();
		} );

		test( 'save site settings to make a public site private', async () => {
			const user = userEvent.setup();

			mockSite( site );
			mockSettings( {
				blog_public: 1,
				wpcom_public_coming_soon: 0,
				wpcom_data_sharing_opt_out: true,
			} );
			const { scope, release } = mockSettingsSaved( {
				blog_public: -1,
				wpcom_data_sharing_opt_out: false,
				wpcom_public_coming_soon: 0,
				wpcom_coming_soon: 0,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug={ site.slug } /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Public' } ) ).toBeChecked();
			} );

			const saveButton = screen.getByRole( 'button', { name: 'Save' } );

			await user.click( screen.getByRole( 'radio', { name: 'Private' } ) );
			await user.click( saveButton );

			expect( saveButton ).toBeDisabled();
			release();

			await waitFor( () => {
				expect( scope.isDone() ).toBe( true );
				expect( saveButton ).toBeEnabled();
			} );
		} );

		test( 'save site settings to make a public site coming soon', async () => {
			const user = userEvent.setup();

			mockSite( site );
			mockSettings( {
				blog_public: 1,
				wpcom_public_coming_soon: 0,
				wpcom_data_sharing_opt_out: true,
			} );
			const { scope, release } = mockSettingsSaved( {
				blog_public: 0,
				wpcom_data_sharing_opt_out: false,
				wpcom_public_coming_soon: 1,
				wpcom_coming_soon: 0, // Legacy coming soon should always be set to 0
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug={ site.slug } /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Public' } ) ).toBeChecked();
			} );

			await user.click( screen.getByRole( 'radio', { name: 'Coming soon' } ) );

			const saveButton = screen.getByRole( 'button', { name: 'Save' } );

			await user.click( saveButton );

			expect( saveButton ).toBeDisabled();
			release();

			await waitFor( () => {
				expect( scope.isDone() ).toBe( true );
				expect( saveButton ).toBeEnabled();
			} );
		} );

		test( 'save site settings to make a coming soon site public (crawlable, allow data sharing)', async () => {
			const user = userEvent.setup();

			mockSite( site );
			mockSettings( {
				blog_public: 0,
				wpcom_public_coming_soon: 1,
				wpcom_data_sharing_opt_out: false,
			} );
			const { scope, release } = mockSettingsSaved( {
				blog_public: 1,
				wpcom_data_sharing_opt_out: false,
				wpcom_public_coming_soon: 0,
				wpcom_coming_soon: 0,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug={ site.slug } /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Coming soon' } ) ).toBeChecked();
			} );

			await user.click( screen.getByRole( 'radio', { name: 'Public' } ) );

			const notCrawlableCheckbox = screen.getByRole( 'checkbox', {
				name: /Discourage search engines/,
			} );
			const preventThirdPartyCheckbox = screen.getByRole( 'checkbox', {
				name: /Prevent third-party/,
			} );
			const saveButton = screen.getByRole( 'button', { name: 'Save' } );

			expect( notCrawlableCheckbox ).not.toBeChecked();
			expect( preventThirdPartyCheckbox ).not.toBeChecked();

			await user.click( saveButton );

			expect( saveButton ).toBeDisabled();
			release();

			await waitFor( () => {
				expect( scope.isDone() ).toBe( true );
				expect( saveButton ).toBeEnabled();
			} );
		} );

		test( 'save site settings to make a private site public (not crawlable, prevent data sharing)', async () => {
			const user = userEvent.setup();

			mockSite( site );
			mockSettings( {
				blog_public: -1,
				wpcom_public_coming_soon: 0,
				wpcom_data_sharing_opt_out: false,
			} );
			const { scope, release } = mockSettingsSaved( {
				blog_public: 0,
				wpcom_data_sharing_opt_out: true,
				wpcom_public_coming_soon: 0,
				wpcom_coming_soon: 0,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug={ site.slug } /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Private' } ) ).toBeChecked();
			} );

			await user.click( screen.getByRole( 'radio', { name: 'Public' } ) );

			const notCrawlableCheckbox = screen.getByRole( 'checkbox', {
				name: /Discourage search engines/,
			} );
			const preventThirdPartyCheckbox = screen.getByRole( 'checkbox', {
				name: /Prevent third-party/,
			} );
			const saveButton = screen.getByRole( 'button', { name: 'Save' } );

			expect( notCrawlableCheckbox ).not.toBeChecked();
			expect( preventThirdPartyCheckbox ).not.toBeChecked();

			await user.click( notCrawlableCheckbox );
			await user.click( saveButton );

			expect( saveButton ).toBeDisabled();
			release();

			await waitFor( () => {
				expect( scope.isDone() ).toBe( true );
				expect( saveButton ).toBeEnabled();
			} );
		} );

		test( 'save site settings to make a public site crawlable but prevent data sharing', async () => {
			const user = userEvent.setup();

			mockSite( site );
			mockSettings( {
				blog_public: 0,
				wpcom_public_coming_soon: 0,
				wpcom_data_sharing_opt_out: true,
			} );
			const { scope, release } = mockSettingsSaved( {
				blog_public: 1,
				wpcom_data_sharing_opt_out: true,
				wpcom_public_coming_soon: 0,
				wpcom_coming_soon: 0,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug={ site.slug } /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Public' } ) ).toBeChecked();
			} );

			const notCrawlableCheckbox = screen.getByRole( 'checkbox', {
				name: /Discourage search engines/,
			} );
			const preventThirdPartyCheckbox = screen.getByRole( 'checkbox', {
				name: /Prevent third-party/,
			} );
			const saveButton = screen.getByRole( 'button', { name: 'Save' } );

			expect( notCrawlableCheckbox ).toBeChecked();
			expect( preventThirdPartyCheckbox ).toBeChecked();

			await user.click( notCrawlableCheckbox );
			await user.click( saveButton );

			expect( saveButton ).toBeDisabled();
			release();

			await waitFor( () => {
				expect( scope.isDone() ).toBe( true );
				expect( saveButton ).toBeEnabled();
			} );
		} );

		test( 'wpcomstaging warning shows "Add new domain" button when the site has no other domains', async () => {
			mockSite( { ...site, slug: 'site.wpcomstaging.com' } as Site );
			mockSettings( {
				blog_public: 1,
				wpcom_public_coming_soon: 0,
				wpcom_data_sharing_opt_out: false,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug="site.wpcomstaging.com" /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Public' } ) ).toBeChecked();
			} );
			await expectWpcomstagingWarning();
			const domainButton = screen.getByRole( 'link', {
				name: 'Add new domain',
			} );

			expect( domainButton ).toHaveAttribute(
				'href',
				expect.stringMatching( /^\/domains\/add\/[^/]+\.wpcomstaging\.com/ )
			);
		} );

		test( 'wpcomstaging warning shows "Manage domains" button when the site has non dotcom domains they could switch to', async () => {
			mockSite( { ...site, slug: 'site.wpcomstaging.com' } as Site, {
				domains: [ 'site.wpcomstaging.com', 'example.com' ],
				primary_domain: 'site.wpcomstaging.com',
			} );
			mockSettings( {
				blog_public: 1,
				wpcom_public_coming_soon: 0,
				wpcom_data_sharing_opt_out: false,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug="site.wpcomstaging.com" /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Public' } ) ).toBeChecked();
			} );
			await expectWpcomstagingWarning();
			const domainButton = screen.getByRole( 'link', {
				name: 'Manage domains',
			} );

			expect( domainButton ).toHaveAttribute(
				'href',
				expect.stringMatching( /^\/domains\/manage\/[^/]+\.wpcomstaging\.com/ )
			);
		} );

		test( 'wpcomstaging warning links "Manage domains" to the WordPress.com dashboard when the app has no domains route', async () => {
			vi.mocked( isDashboardBackport ).mockReturnValue( false );
			mockSite( { ...site, slug: 'site.wpcomstaging.com' } as Site, {
				domains: [ 'site.wpcomstaging.com', 'example.com' ],
				primary_domain: 'site.wpcomstaging.com',
			} );
			mockSettings( {
				blog_public: 1,
				wpcom_public_coming_soon: 0,
				wpcom_data_sharing_opt_out: false,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug="site.wpcomstaging.com" />, {
				config: {
					...APP_CONTEXT_DEFAULT_CONFIG,
					supports: { ...APP_CONTEXT_DEFAULT_CONFIG.supports, domains: false },
				},
			} );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Public' } ) ).toBeChecked();
			} );
			await expectWpcomstagingWarning();
			const domainButton = screen.getByRole( 'link', {
				name: 'Manage domains',
			} );

			expect( domainButton ).toHaveAttribute(
				'href',
				expect.stringMatching( /^https?:\/\/[^/]+\/sites\/site\.wpcomstaging\.com\/domains$/ )
			);
		} );

		test( 'staging site warning shows no domain management buttons', async () => {
			mockSite(
				{
					...site,
					slug: 'staging-site.wpcomstaging.com',
					is_wpcom_staging_site: true,
				} as Site,
				{
					domains: [ 'site.wpcomstaging.com' ],
					primary_domain: 'site.wpcomstaging.com',
				}
			);
			mockSettings( {
				blog_public: 1,
				wpcom_public_coming_soon: 0,
				wpcom_data_sharing_opt_out: false,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug="staging-site.wpcomstaging.com" /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Public' } ) ).toBeChecked();
			} );
			await waitFor(
				() => {
					expect(
						screen.getByText( /Staging sites are intended for testing purposes/ )
					).toBeInTheDocument();
				},
				{ timeout: 3000 }
			);

			const domainButton = screen.queryByRole( 'link', {
				name: /domain/,
			} );

			expect( domainButton ).not.toBeInTheDocument();
		} );

		test( 'checkboxes disabled for wpcomstaging sites', async () => {
			mockSite( { ...site, slug: 'site.wpcomstaging.com' } as Site, {
				domains: [ 'site.wpcomstaging.com' ],
			} );
			mockSettings( {
				blog_public: 1,
				wpcom_public_coming_soon: 0,
				wpcom_data_sharing_opt_out: false,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug="site.wpcomstaging.com" /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Public' } ) ).toBeChecked();
			} );
			await expectWpcomstagingWarning();

			const notCrawlableCheckbox = screen.getByRole( 'checkbox', {
				name: /Discourage search engines/,
			} );
			const preventThirdPartyCheckbox = screen.getByRole( 'checkbox', {
				name: /Prevent third-party/,
			} );

			expect( notCrawlableCheckbox ).toBeDisabled();
			expect( notCrawlableCheckbox ).toBeChecked();
			expect( preventThirdPartyCheckbox ).toBeDisabled();
			expect( preventThirdPartyCheckbox ).toBeChecked();
		} );

		test( 'make a wpcomstaging site public still sets blog_public=1 (even though under the hood it does not get indexed)', async () => {
			const user = userEvent.setup();

			mockSite( { ...site, slug: 'site.wpcomstaging.com' } as Site, {
				domains: [ 'site.wpcomstaging.com' ],
				primary_domain: 'site.wpcomstaging.com',
			} );
			mockSettings( {
				blog_public: -1,
				wpcom_public_coming_soon: 0,
				wpcom_data_sharing_opt_out: false,
			} );
			const { scope, release } = mockSettingsSaved( {
				blog_public: 1,
				wpcom_data_sharing_opt_out: false,
				wpcom_public_coming_soon: 0,
				wpcom_coming_soon: 0,
			} );

			render( <SiteSettingsSiteVisibilityScreen siteSlug="site.wpcomstaging.com" /> );

			await waitFor( () => {
				expect( screen.getByRole( 'radio', { name: 'Private' } ) ).toBeChecked();
			} );
			const saveButton = screen.getByRole( 'button', { name: 'Save' } );

			await user.click( screen.getByRole( 'radio', { name: 'Public' } ) );

			await expectWpcomstagingWarning();

			await user.click( saveButton );

			expect( saveButton ).toBeDisabled();
			release();

			await waitFor( () => {
				expect( scope.isDone() ).toBe( true );
				expect( saveButton ).toBeEnabled();
			} );
		} );
	} );
} );
