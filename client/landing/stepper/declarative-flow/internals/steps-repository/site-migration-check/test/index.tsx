/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import { useAnalyzeUrlQuery } from 'calypso/data/site-profiler/use-analyze-url-query';
import SiteMigrationCheck from '..';
import { mockStepProps, renderStep } from '../../test/helpers';

vi.mock( 'calypso/data/site-profiler/use-analyze-url-query', () => ( {
	useAnalyzeUrlQuery: vi.fn( () => ( { data: undefined, error: null } ) ),
} ) );

vi.mock( '../../../components/site-preview-panel', () => ( {
	SitePreviewPanel: ( { children }: { children: React.ReactNode } ) => <aside>{ children }</aside>,
	SiteWindow: ( {
		url,
		address,
		isUnavailable,
	}: {
		url: string;
		address: string;
		isUnavailable?: boolean;
	} ) => (
		<div
			role="img"
			aria-label={ `Preview of ${ address }` }
			data-url={ url }
			data-unavailable={ isUnavailable ? 'true' : undefined }
		>
			Site preview
		</div>
	),
} ) );

describe( 'SiteMigrationCheck', () => {
	beforeEach( () => {
		vi.mocked( useAnalyzeUrlQuery ).mockReturnValue( {
			data: undefined,
			error: null,
		} as unknown as ReturnType< typeof useAnalyzeUrlQuery > );
	} );

	const renderDestination = ( needsUpgrade = false ) => {
		const submit = vi.fn();
		const goBack = vi.fn();
		const { container } = renderStep(
			<SiteMigrationCheck
				{ ...mockStepProps( { navigation: { submit, goBack } } ) }
				destinationSiteSlug="destination.wordpress.com"
				destinationSiteUrl={ needsUpgrade ? undefined : 'https://destination.wordpress.com' }
				needsUpgrade={ needsUpgrade }
			/>,
			{ initialEntry: '/site-migration-check?from=https://example.com&platform=wordpress' }
		);
		return { submit, goBack, container };
	};

	const expectSourceAndDestination = () => {
		for ( const [ label, url ] of [
			[ 'Preview of example.com', 'https://example.com' ],
			[ 'Preview of destination.wordpress.com', 'https://destination.wordpress.com' ],
		] ) {
			expect( screen.getByRole( 'img', { name: label } ) ).toHaveAttribute( 'data-url', url );
		}
		expect( screen.getByText( 'Everything on this site will be replaced.' ) ).toBeVisible();
		expect( screen.getByText( 'example.com today: this is what we’ll copy' ) ).toBeVisible();
		expect( screen.queryByText( 'Why move to WordPress.com' ) ).not.toBeInTheDocument();
	};

	const expectChangeLinks = async ( submit: Mock, from = 'https://example.com' ) => {
		await userEvent.click( screen.getByRole( 'button', { name: 'Change the destination site' } ) );
		expect( submit ).toHaveBeenLastCalledWith( {
			action: 'select-existing-site',
			from,
			platform: 'wordpress',
			host: undefined,
		} );
	};

	it( 'replaces and continues for a destination that needs a plan first', async () => {
		const { submit, container } = renderDestination( true );
		expect( screen.getByRole( 'heading', { name: 'Ready to copy' } ) ).toBeVisible();
		expect( screen.getByText( 'On its current host' ) ).toBeVisible();
		expect( screen.getByText( 'Your existing WordPress.com site' ) ).toBeVisible();
		expect(
			container.querySelectorAll(
				'.site-migration-confirm__logo .importer__service-icon.wordpress'
			)
		).toHaveLength( 2 );
		expectSourceAndDestination();
		expect( screen.queryByRole( 'button', { name: 'Copy my site' } ) ).not.toBeInTheDocument();
		await userEvent.click( screen.getByRole( 'button', { name: 'Replace and continue' } ) );
		expect( submit ).toHaveBeenCalledWith( {
			action: 'continue',
			from: 'https://example.com',
			platform: 'wordpress',
			host: undefined,
		} );
	} );

	it( 'reads a link’s bare domain as an https address', async () => {
		const submit = vi.fn();
		renderStep(
			<SiteMigrationCheck
				{ ...mockStepProps( { navigation: { submit } } ) }
				destinationSiteSlug="destination.wordpress.com"
				needsUpgrade
			/>,
			{ initialEntry: '/site-migration-check?from=example.com&platform=wordpress' }
		);
		await userEvent.click( screen.getByRole( 'button', { name: 'Replace and continue' } ) );
		expect( submit ).toHaveBeenCalledWith( {
			action: 'continue',
			from: 'https://example.com',
			platform: 'wordpress',
			host: undefined,
		} );
	} );

	it( 'offers another site or a retry when the destination can’t be loaded', async () => {
		const submit = vi.fn();
		const retry = vi.fn();
		renderStep(
			<SiteMigrationCheck
				{ ...mockStepProps( { navigation: { submit } } ) }
				destinationSiteSlug="destination.wordpress.com"
				destinationFailed
				onRetryDestination={ retry }
			/>,
			{ initialEntry: '/site-migration-check?from=https://example.com&platform=wordpress' }
		);

		expect( screen.getByRole( 'alert' ) ).toHaveTextContent(
			'We couldn’t load the site you picked'
		);
		expect( screen.getByText( 'Couldn’t load' ) ).toBeVisible();
		expect(
			screen.queryByRole( 'img', { name: 'Preview of destination.wordpress.com' } )
		).not.toBeInTheDocument();
		expect( screen.getByRole( 'heading', { name: 'Ready to copy' } ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: /continue/i } ) ).not.toBeInTheDocument();
		await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );
		expect( retry ).toHaveBeenCalledTimes( 1 );
		await expectChangeLinks( submit );
	} );

	it( 'stacks a WordPress source over a new site, offering an existing one', async () => {
		const submit = vi.fn();
		const { container } = renderStep(
			<SiteMigrationCheck { ...mockStepProps( { navigation: { submit } } ) } />,
			{ initialEntry: '/site-migration-check?from=https://example.com&platform=wordpress' }
		);
		expect(
			container.querySelector( '.site-migration-confirm__logo--source .wordpress' )
		).toBeTruthy();
		expect( screen.getByText( 'On its current host' ) ).toBeVisible();
		expect( screen.getByText( 'A new WordPress.com site' ) ).toBeVisible();
		expect( screen.getByText( 'Automatically created' ) ).toBeVisible();
		expect( screen.getByText( 'What you build belongs to you' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: /^Change/ } ) ).not.toBeInTheDocument();
		await userEvent.click( screen.getByRole( 'button', { name: 'Use existing site' } ) );
		expect( submit ).toHaveBeenCalledWith( {
			action: 'select-existing-site',
			from: 'https://example.com',
			platform: 'wordpress',
			host: undefined,
		} );
	} );

	it( 'shows a long address whole until it can measure the room for it', () => {
		renderStep( <SiteMigrationCheck { ...mockStepProps() } />, {
			initialEntry:
				'/site-migration-check?from=https://shop.example-of-a-long-name.co.uk&platform=wordpress',
		} );
		expect( screen.getByText( 'shop.example-of-a-long-name.co.uk' ) ).toHaveClass(
			'site-migration-confirm__truncated'
		);
	} );

	it( 'offers no existing site when there are none to pick', () => {
		renderStep( <SiteMigrationCheck { ...mockStepProps() } canPickDestination={ false } />, {
			initialEntry: '/site-migration-check?from=https://example.com&platform=wordpress',
		} );
		expect( screen.getByText( 'A new WordPress.com site' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Use existing site' } ) ).not.toBeInTheDocument();
	} );

	describe( 'a source picked as WordPress by hand', () => {
		const manualEntry =
			'/site-migration-check?from=https://example.com&platform=wordpress&manualPlatform=wordpress';
		// The fixtures only carry the fields the step reads.
		const analysis = ( result: {
			data?: Record< string, unknown >;
			error: unknown;
			isLoading?: boolean;
		} ) =>
			vi
				.mocked( useAnalyzeUrlQuery )
				.mockReturnValue( result as unknown as ReturnType< typeof useAnalyzeUrlQuery > );

		it( 'waits for the source checks before showing the page', () => {
			analysis( { data: undefined, error: null, isLoading: true } );
			renderStep( <SiteMigrationCheck { ...mockStepProps() } />, { initialEntry: manualEntry } );
			expect( screen.queryByRole( 'heading', { name: 'Ready to copy' } ) ).not.toBeInTheDocument();
			expect( screen.queryByRole( 'button', { name: /continue/i } ) ).not.toBeInTheDocument();
		} );

		it( 'warns that the source blocked us but still continues', async () => {
			analysis( {
				data: { url: 'https://example.com', platform: 'unknown', site_health: 'blocked' },
				error: null,
			} );
			const submit = vi.fn();
			renderStep( <SiteMigrationCheck { ...mockStepProps( { navigation: { submit } } ) } />, {
				initialEntry: manualEntry,
			} );
			expect( screen.getByRole( 'heading', { name: 'Ready to copy' } ) ).toBeVisible();
			expect( screen.getByRole( 'alert' ) ).toHaveTextContent( 'Your site is blocking us' );
			expect( screen.getByText( 'Blocking our requests' ) ).toBeVisible();
			expect( screen.getByRole( 'img', { name: 'Preview of example.com' } ) ).toHaveAttribute(
				'data-unavailable',
				'true'
			);
			expect( screen.getByText( 'Why move to WordPress.com' ) ).toBeVisible();
			await userEvent.click(
				screen.getByRole( 'button', { name: 'My site is WordPress, continue' } )
			);
			expect( submit ).toHaveBeenCalledWith( {
				action: 'continue',
				from: 'https://example.com',
				platform: 'wordpress',
				host: undefined,
			} );
		} );

		it( 'warns that a source looks like another platform and offers to rebuild it, but still continues', async () => {
			analysis( {
				data: { url: 'https://example.com', platform: 'wix', static_site_importable: true },
				error: null,
			} );
			const submit = vi.fn();
			const { container } = renderStep(
				<SiteMigrationCheck { ...mockStepProps( { navigation: { submit } } ) } />,
				{ initialEntry: manualEntry }
			);
			expect( screen.getByRole( 'heading', { name: 'Ready to copy' } ) ).toBeVisible();
			expect( screen.getByRole( 'alert' ) ).toHaveTextContent( 'This looks like a Wix site' );
			expect( screen.getByText( 'Looks like Wix' ) ).toHaveClass(
				'site-migration-confirm__warning'
			);
			expect(
				container.querySelector( '.site-migration-confirm__logo--source .wix-logo' )
			).toBeTruthy();
			await userEvent.click(
				screen.getByRole( 'button', { name: 'My site is WordPress, continue' } )
			);
			expect( submit ).toHaveBeenCalledWith( {
				action: 'continue',
				from: 'https://example.com',
				platform: 'wordpress',
				host: undefined,
			} );
			await userEvent.click(
				screen.getByRole( 'button', { name: 'Rebuild my site from its web address' } )
			);
			expect( submit ).toHaveBeenLastCalledWith(
				expect.objectContaining( { action: 'rebuild', platform: 'wix' } )
			);
		} );

		it( 'offers the migration first when a site picked as static looks like WordPress', async () => {
			analysis( { data: { url: 'https://example.com', platform: 'wordpress' }, error: null } );
			const submit = vi.fn();
			renderStep( <SiteMigrationCheck { ...mockStepProps( { navigation: { submit } } ) } />, {
				initialEntry:
					'/site-migration-check?from=https://example.com&platform=wordpress&manualPlatform=static',
			} );
			expect( screen.getByRole( 'alert' ) ).toHaveTextContent( 'This looks like a WordPress site' );
			await userEvent.click( screen.getByRole( 'button', { name: 'Move my WordPress site' } ) );
			expect( submit ).toHaveBeenLastCalledWith(
				expect.objectContaining( { action: 'migrate-wordpress', platform: 'wordpress' } )
			);
			await userEvent.click(
				screen.getByRole( 'button', { name: 'Rebuild my site from its web address instead' } )
			);
			expect( submit ).toHaveBeenLastCalledWith(
				expect.objectContaining( { action: 'continue', platform: 'wordpress' } )
			);
		} );

		it( 'keeps Replace and continue when the warning comes with a destination', () => {
			analysis( { data: { url: 'https://example.com', platform: 'wix' }, error: null } );
			renderStep(
				<SiteMigrationCheck
					{ ...mockStepProps() }
					destinationSiteSlug="destination.wordpress.com"
					destinationSiteUrl="https://destination.wordpress.com"
				/>,
				{ initialEntry: manualEntry }
			);
			expect( screen.getByRole( 'alert' ) ).toHaveTextContent( 'This looks like a Wix site' );
			expect( screen.getByRole( 'button', { name: 'Replace and continue' } ) ).toBeVisible();
			expect(
				screen.queryByRole( 'button', { name: 'My site is WordPress, continue' } )
			).not.toBeInTheDocument();
		} );

		it( 'warns when the analyzer failed without saying why', () => {
			analysis( { data: undefined, error: { code: 'internal_server_error' } } );
			renderStep( <SiteMigrationCheck { ...mockStepProps() } />, { initialEntry: manualEntry } );
			expect( screen.getByRole( 'alert' ) ).toHaveTextContent(
				'We couldn’t confirm this is a WordPress site'
			);
			expect( screen.queryByRole( 'button', { name: /Rebuild my site/ } ) ).not.toBeInTheDocument();
		} );

		it.each( [ 'unknown', 'vercel' ] )(
			'warns when the platform couldn’t be named (%s)',
			( platform ) => {
				analysis( { data: { url: 'https://example.com', platform }, error: null } );
				renderStep( <SiteMigrationCheck { ...mockStepProps() } />, { initialEntry: manualEntry } );
				expect( screen.getByRole( 'alert' ) ).toHaveTextContent(
					'We couldn’t confirm this is a WordPress site'
				);
				expect( screen.getByText( 'Not confirmed as WordPress' ) ).toBeVisible();
				expect( screen.queryByText( /Unknown/ ) ).not.toBeInTheDocument();
				expect(
					screen.getByRole( 'button', { name: 'My site is WordPress, continue' } )
				).toBeVisible();
			}
		);

		it( 'names a platform that has no importer, and offers to rebuild it first', () => {
			analysis( {
				data: { url: 'https://example.com', platform: 'shopify', static_site_importable: true },
				error: null,
			} );
			renderStep( <SiteMigrationCheck { ...mockStepProps() } />, { initialEntry: manualEntry } );
			expect( screen.getByRole( 'alert' ) ).toHaveTextContent( 'This looks like a Shopify site' );
			expect(
				screen.getByRole( 'button', { name: 'Rebuild my site from its web address' } )
			).toHaveClass( 'is-primary' );
		} );

		it( 'doesn’t check a source that was detected as WordPress', () => {
			analysis( { data: { url: 'https://example.com', platform: 'wix' }, error: null } );
			renderStep( <SiteMigrationCheck { ...mockStepProps() } />, {
				initialEntry: '/site-migration-check?from=https://example.com&platform=wordpress',
			} );
			expect( useAnalyzeUrlQuery ).toHaveBeenLastCalledWith(
				'https://example.com',
				false,
				Infinity
			);
			expect( screen.queryByRole( 'alert' ) ).not.toBeInTheDocument();
			expect( screen.getByText( 'Why move to WordPress.com' ) ).toBeVisible();
		} );
	} );

	it( 'keeps the source Change link only while a warning shows', () => {
		const { unmount } = renderStep(
			<SiteMigrationCheck { ...mockStepProps() } canPickDestination={ false } />,
			{ initialEntry: '/site-migration-check?from=https://example.com&platform=wordpress' }
		);
		expect( screen.queryByRole( 'button', { name: /^Change/ } ) ).not.toBeInTheDocument();
		unmount();

		vi.mocked( useAnalyzeUrlQuery ).mockReturnValue( {
			data: undefined,
			error: { code: 'http_request_failed' },
		} as unknown as ReturnType< typeof useAnalyzeUrlQuery > );
		renderStep( <SiteMigrationCheck { ...mockStepProps() } canPickDestination={ false } />, {
			initialEntry:
				'/site-migration-check?from=https://example.com&platform=wordpress&manualPlatform=wordpress',
		} );
		expect( screen.getByRole( 'button', { name: 'Change the site to copy' } ) ).toBeVisible();
	} );

	it( 'waits for destination eligibility before offering Copy my site', () => {
		renderStep( <SiteMigrationCheck { ...mockStepProps() } isLoadingDestination />, {
			initialEntry: '/site-migration-check?from=https://example.com&platform=wordpress',
		} );
		for ( const name of [ 'Copy my site', 'Replace and continue' ] ) {
			expect( screen.queryByRole( 'button', { name } ) ).not.toBeInTheDocument();
		}
	} );

	it( 'offers another destination or submits replacement once for an eligible site', async () => {
		const { submit, goBack } = renderDestination();
		expect( screen.getByRole( 'heading', { name: 'Ready to copy' } ) ).toBeVisible();
		expectSourceAndDestination();
		await userEvent.click( screen.getByRole( 'button', { name: 'Back' } ) );
		expect( goBack ).toHaveBeenCalledTimes( 1 );
		expect( submit ).not.toHaveBeenCalled();
		expect(
			screen.queryByRole( 'button', { name: 'Change the site to copy' } )
		).not.toBeInTheDocument();
		await expectChangeLinks( submit );
		await userEvent.click( screen.getByRole( 'button', { name: 'Replace and continue' } ) );
		expect( submit ).toHaveBeenLastCalledWith( {
			action: 'continue',
			from: 'https://example.com',
			platform: 'wordpress',
			host: undefined,
		} );
		expect( submit ).toHaveBeenCalledTimes( 2 );
		expect(
			screen.queryByRole( 'button', { name: 'Replace and continue' } )
		).not.toBeInTheDocument();
	} );

	it.each( [ false, true ] )(
		'blocks a source that resolves to the destination (needs upgrade: %s)',
		async ( needsUpgrade ) => {
			const submit = vi.fn();
			renderStep(
				<SiteMigrationCheck
					{ ...mockStepProps( { navigation: { submit } } ) }
					destinationSiteSlug="destination.wordpress.com"
					destinationSiteUrls={ [ 'destination.wordpress.com', 'https://www.example.com' ] }
					needsUpgrade={ needsUpgrade }
				/>,
				{ initialEntry: '/site-migration-check?from=https://example.com/&platform=wordpress' }
			);
			expect( screen.getByRole( 'heading', { name: 'Pick two different sites' } ) ).toBeVisible();
			expect( screen.getByRole( 'alert' ) ).toHaveTextContent( 'You picked the same site twice' );
			expect( screen.getByText( 'Same as the destination' ) ).toBeVisible();
			for ( const name of [ 'Copy my site', 'Replace and continue' ] ) {
				expect( screen.queryByRole( 'button', { name } ) ).not.toBeInTheDocument();
			}
			expect( screen.queryByText( /will be replaced/ ) ).not.toBeInTheDocument();
			await expectChangeLinks( submit, 'https://example.com/' );
			await userEvent.click( screen.getByRole( 'button', { name: 'Change the address' } ) );
			expect( submit ).toHaveBeenLastCalledWith( { action: 'back' } );
		}
	);

	it.each( [
		[ 'https://example.com/', 'example.com' ],
		[ 'https://example.com/shop/?ref=migration#home', 'example.com/shop/' ],
	] )( 'shows the supplied site (%s) and waits for Copy my site', async ( from, address ) => {
		const submit = vi.fn();
		renderStep( <SiteMigrationCheck { ...mockStepProps( { navigation: { submit } } ) } />, {
			initialEntry: `/site-migration-check?from=${ encodeURIComponent(
				from
			) }&platform=wordpress&host=bluehost`,
		} );

		expect( screen.getByRole( 'heading', { name: 'Ready to copy' } ) ).toBeVisible();
		expect( screen.getByText( 'A new WordPress.com site' ) ).toBeVisible();
		expect( screen.getByText( 'Why move to WordPress.com' ) ).toBeVisible();
		expect( screen.getByText( address ) ).toBeVisible();
		expect( screen.getByRole( 'img', { name: `Preview of ${ address }` } ) ).toHaveAttribute(
			'data-url',
			from
		);
		expect( screen.queryByText( /will be replaced/ ) ).not.toBeInTheDocument();
		expect( submit ).not.toHaveBeenCalled();

		await userEvent.click( screen.getByRole( 'button', { name: 'Copy my site' } ) );
		expect( submit ).toHaveBeenCalledWith( {
			action: 'continue',
			from,
			platform: 'wordpress',
			host: 'bluehost',
		} );

		await userEvent.click( screen.getByRole( 'button', { name: 'Back' } ) );
		expect( submit ).toHaveBeenLastCalledWith( { action: 'back' } );
	} );

	it.each( [
		'',
		'?from=javascript:alert(1)&platform=wordpress',
		'?from=https://wordpress.com&platform=wix',
	] )( 'returns to address entry instead of rendering an invalid source: %s', ( query ) => {
		const submit = vi.fn();
		renderStep( <SiteMigrationCheck { ...mockStepProps( { navigation: { submit } } ) } />, {
			initialEntry: `/site-migration-check${ query }`,
		} );
		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'heading' ) ).not.toBeInTheDocument();
		expect( submit ).toHaveBeenCalledWith( { action: 'back' } );
	} );

	it.each( [ 'ineligible', 'eligible' ] as const )(
		'shows WordPress.com actions despite a failed destination with copy eligibility %s',
		async ( copySiteEligibility ) => {
			const canCopySite = copySiteEligibility === 'eligible';
			const submit = vi.fn();
			renderStep(
				<SiteMigrationCheck
					{ ...mockStepProps( { navigation: { submit } } ) }
					copySiteEligibility={ copySiteEligibility }
					canUseAsDestination
					destinationFailed
				/>,
				{
					initialEntry:
						'/site-migration-check?from=https://cotrim.dev/&platform=wordpress&isWpcom=true',
				}
			);
			const choices = screen.getAllByRole( 'button', {
				name: /Move your external site here|Transfer your domain|Get access to your site/,
			} );
			expect( choices[ 0 ] ).toHaveTextContent( 'Move your external site here' );
			expect(
				screen.queryByText( /We couldn’t load the destination site/ )
			).not.toBeInTheDocument();
			expect(
				screen.getByRole( 'heading', { name: 'This site is already on WordPress.com' } )
			).toBeVisible();
			expect( screen.getByText( 'cotrim.dev' ) ).toBeVisible();
			expect( screen.getByRole( 'link', { name: 'WordPress site ↗' } ) ).toHaveAttribute(
				'href',
				'https://cotrim.dev/'
			);
			expect(
				screen.queryAllByRole( 'button', { name: /Make a copy of your site/ } )
			).toHaveLength( canCopySite ? 1 : 0 );
			expect( screen.getByText( 'Make a copy of your site' ) ).toBeVisible();
			expect( screen.queryAllByRole( 'link', { name: /Make a copy of your site/ } ) ).toHaveLength(
				canCopySite ? 0 : 1
			);
			for ( const [ name, action ] of [
				[ /Move your external site here/, 'use-as-destination' ],
				...( canCopySite ? [ [ /Make a copy of your site/, 'copy-site' ] as const ] : [] ),
				[ /Transfer your domain/, 'transfer-domain' ],
				[ /Get access to your site/, 'get-access' ],
			] ) {
				await userEvent.click( screen.getByRole( 'button', { name } ) );
				expect( submit ).toHaveBeenLastCalledWith( {
					action,
					from: 'https://cotrim.dev/',
					platform: 'wordpress',
					host: undefined,
				} );
			}
			expect( screen.queryByText( 'Site preview' ) ).not.toBeInTheDocument();
			expect( screen.queryByRole( 'button', { name: 'Copy my site' } ) ).not.toBeInTheDocument();
			for ( const name of [ 'Back', 'Not the site you meant? Enter a different URL' ] ) {
				await userEvent.click( screen.getByRole( 'button', { name } ) );
				expect( submit ).toHaveBeenLastCalledWith( { action: 'back' } );
			}
		}
	);

	it( 'includes the source path on the WordPress.com choices screen', () => {
		renderStep( <SiteMigrationCheck { ...mockStepProps() } />, {
			initialEntry:
				'/site-migration-check?from=https://example.com/shop/&platform=wordpress&isWpcom=true',
		} );
		expect( screen.getByText( 'example.com/shop/' ) ).toBeVisible();
	} );

	it( 'does not offer migration into a site that has not been validated as a destination', () => {
		renderStep( <SiteMigrationCheck { ...mockStepProps() } />, {
			initialEntry:
				'/site-migration-check?from=https://example.com&platform=wordpress&isWpcom=true',
		} );
		expect(
			screen.queryByRole( 'button', { name: /Move your external site here/ } )
		).not.toBeInTheDocument();
	} );

	it( 'explains why an ineligible site can’t be copied', () => {
		renderStep( <SiteMigrationCheck { ...mockStepProps() } copySiteEligibility="ineligible" />, {
			initialEntry:
				'/site-migration-check?from=https://cotrim.dev/&platform=wordpress&isWpcom=true',
		} );
		const link = screen.getByRole( 'link', { name: /Make a copy of your site/ } );
		expect( link ).toHaveTextContent( 'This site isn’t eligible to be copied. Learn more' );
		expect( link ).toHaveAttribute( 'href', 'https://wordpress.com/support/copy-a-site/' );
		expect( link ).toHaveAttribute( 'target', '_blank' );
	} );

	it( 'shows a disabled copy action while eligibility is loading', async () => {
		const submit = vi.fn();
		renderStep(
			<SiteMigrationCheck
				{ ...mockStepProps( { navigation: { submit } } ) }
				copySiteEligibility="loading"
			/>,
			{
				initialEntry:
					'/site-migration-check?from=https://cotrim.dev/&platform=wordpress&isWpcom=true',
			}
		);
		const button = screen.getByRole( 'button', { name: /Make a copy of your site/ } );
		expect( button ).toBeDisabled();
		expect( button ).toHaveTextContent( 'Checking if your site can be copied…' );
		expect(
			screen.queryByRole( 'link', { name: /Make a copy of your site/ } )
		).not.toBeInTheDocument();
		await userEvent.click( button );
		expect( submit ).not.toHaveBeenCalled();
	} );

	describe( 'arriving with only an address', () => {
		it( 'sends it to the address step to look it up, behind Stepper’s loader', () => {
			const submit = vi.fn();
			renderStep( <SiteMigrationCheck { ...mockStepProps( { navigation: { submit } } ) } />, {
				initialEntry: '/site-migration-check?from=https://example.com/',
			} );
			expect( screen.getByRole( 'progressbar', { name: 'Loading…' } ) ).toBeVisible();
			expect( submit ).toHaveBeenCalledTimes( 1 );
			expect( submit ).toHaveBeenCalledWith( {
				action: 'identify',
				from: 'https://example.com/',
				shouldSkipSubmitTracking: true,
			} );
		} );
	} );

	describe( 'a static source', () => {
		it( 'names its platform and continues to its import', async () => {
			const submit = vi.fn();
			renderStep( <SiteMigrationCheck { ...mockStepProps( { navigation: { submit } } ) } />, {
				initialEntry: '/site-migration-check?from=https://example.com/&platform=wix',
			} );
			expect( screen.getByRole( 'heading', { name: 'Ready to copy' } ) ).toBeVisible();
			expect(
				screen.getByText(
					'Your site runs on Wix. We’ll copy its pages, images and design to WordPress.com. Your current site stays live and unchanged.'
				)
			).toBeVisible();
			expect( screen.getByText( 'Why move to WordPress.com' ) ).toBeVisible();
			expect(
				screen.queryByRole( 'button', { name: 'Change the destination site' } )
			).not.toBeInTheDocument();
			await userEvent.click( screen.getByRole( 'button', { name: 'Copy my site' } ) );
			expect( submit ).toHaveBeenCalledWith( {
				action: 'continue',
				from: 'https://example.com/',
				platform: 'wix',
				host: undefined,
			} );
		} );

		it( 'explains a refused import and offers another address instead of Continue', async () => {
			const submit = vi.fn();
			renderStep(
				<SiteMigrationCheck
					{ ...mockStepProps( { navigation: { submit } } ) }
					destinationSiteSlug="destination.wordpress.com"
					destinationSiteUrl="https://destination.wordpress.com"
				/>,
				{
					initialEntry:
						'/site-migration-check?from=https://example.com/&platform=wix&importIssue=refused',
				}
			);
			expect( screen.queryByText( /will be replaced/ ) ).not.toBeInTheDocument();
			expect( screen.getByRole( 'heading', { name: 'We can’t copy this site' } ) ).toBeVisible();
			expect( screen.getByText( 'Its content isn’t allowed on WordPress.com' ) ).toBeVisible();
			expect( screen.queryByRole( 'button', { name: 'Copy my site' } ) ).not.toBeInTheDocument();
			expect( screen.getByRole( 'button', { name: 'Contact us' } ) ).toBeVisible();
			await userEvent.click( screen.getByRole( 'button', { name: 'Change the address' } ) );
			expect( submit ).toHaveBeenCalledWith( { action: 'back' } );
		} );

		it.each( [
			[ 'unavailable', 'We couldn’t start copying your site', 1 ],
			[ 'moving', 'We’re already copying this site', 0 ],
		] )( 'offers to try a %s import again', async ( issue, title, supportButtons ) => {
			const submit = vi.fn();
			renderStep( <SiteMigrationCheck { ...mockStepProps( { navigation: { submit } } ) } />, {
				initialEntry: `/site-migration-check?from=https://example.com/&platform=wix&importIssue=${ issue }`,
			} );
			expect( screen.getByText( title ) ).toBeVisible();
			expect( screen.queryAllByRole( 'button', { name: 'Contact us' } ) ).toHaveLength(
				supportButtons
			);
			await userEvent.click( screen.getByRole( 'button', { name: 'Try again' } ) );
			expect( submit ).toHaveBeenCalledWith( expect.objectContaining( { action: 'continue' } ) );
		} );

		it( 'ignores an import issue for a WordPress source', () => {
			renderStep( <SiteMigrationCheck { ...mockStepProps() } />, {
				initialEntry:
					'/site-migration-check?from=https://example.com/&platform=wordpress&importIssue=refused',
			} );
			expect( screen.getByRole( 'heading', { name: 'Ready to copy' } ) ).toBeVisible();
		} );

		it( 'leaves out a platform it can’t name', () => {
			renderStep( <SiteMigrationCheck { ...mockStepProps() } />, {
				initialEntry: '/site-migration-check?from=https://example.com/&platform=unknown',
			} );
			expect(
				screen.getByText(
					'We’ll copy its pages, images and design to WordPress.com. Your current site stays live and unchanged.'
				)
			).toBeVisible();
		} );
	} );
} );
