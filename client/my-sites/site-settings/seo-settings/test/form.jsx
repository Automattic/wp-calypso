/** @vitest-environment jsdom */
import {
	PLAN_FREE,
	PLAN_BLOGGER,
	PLAN_BLOGGER_2_YEARS,
	PLAN_PREMIUM,
	PLAN_PREMIUM_2_YEARS,
	PLAN_PERSONAL,
	PLAN_PERSONAL_2_YEARS,
	PLAN_JETPACK_FREE,
	PLAN_JETPACK_PERSONAL,
	PLAN_JETPACK_PERSONAL_MONTHLY,
} from '@automattic/calypso-products';
import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import UpsellNudge from 'calypso/blocks/upsell-nudge';
import log from 'calypso/lib/catch-js-errors/log';
import { SiteSettingsFormSEO as SeoForm } from '../form';

vi.mock( 'calypso/lib/catch-js-errors/log', () => ( { default: vi.fn() } ) );

vi.mock( 'calypso/blocks/upsell-nudge', () => ( {
	default: vi.fn( () => <div data-testid="UpsellNudge" /> ),
} ) );
vi.mock( 'calypso/components/data/query-site-settings', () => ( {
	default: () => 'QuerySiteSettings',
} ) );
vi.mock( 'calypso/components/data/query-jetpack-modules', () => ( {
	default: () => 'QueryJetpackModules',
} ) );
vi.mock( 'calypso/components/seo/meta-title-editor', () => ( {
	default: () => <div data-testid="MetaTitleEditor" />,
} ) );

const props = {
	refreshSiteData: ( x ) => x,
	site: {
		plan: PLAN_FREE,
	},
	selectedSite: {},
	translate: ( x ) => x,
};

describe( 'SeoForm basic tests', () => {
	afterEach( () => {
		UpsellNudge.mockClear();
	} );

	test( 'should not blow up and have proper CSS class', () => {
		render( <SeoForm { ...props } /> );
		expect( screen.queryByRole( 'form', { name: /seo site settings/i } ) ).toBeVisible();
	} );

	test( 'should render a placeholder while the selected site is missing', () => {
		render( <SeoForm { ...props } selectedSite={ null } /> );
		expect( screen.queryByRole( 'form', { name: /seo site settings/i } ) ).not.toBeInTheDocument();
	} );

	test.each( [
		[ 'logs', 'missing', null, 1 ],
		[ 'does not log', 'loaded', {}, 0 ],
	] )( '%s when the selected site is %s after the wait', ( _, __, selectedSite, calls ) => {
		vi.useFakeTimers();
		log.mockClear();
		render( <SeoForm { ...props } selectedSite={ selectedSite } /> );
		vi.advanceTimersByTime( 15000 );
		expect( log ).toHaveBeenCalledTimes( calls );
		vi.useRealTimers();
	} );

	test( 'should render conflicted SEO notice when conflictedSeoPlugin is set', () => {
		render( <SeoForm { ...props } conflictedSeoPlugin={ { name: 'test' } } /> );
		const notice = screen.queryByRole( 'status', { name: 'Notice' } );
		expect( notice ).toBeVisible();
		expect( notice ).toHaveTextContent( 'Your SEO settings' );
	} );

	test( 'should not render conflicted SEO notice when conflictedSeoPlugin is not set', () => {
		render( <SeoForm { ...props } /> );
		expect( screen.queryByRole( 'status', { name: 'Notice' } ) ).not.toBeInTheDocument();
	} );

	test( 'should not render Jetpack unsupported notice when is not jetpack site or supports seo', () => {
		render( <SeoForm { ...props } /> );
		expect( screen.queryByRole( 'status', { name: 'Notice' } ) ).not.toBeInTheDocument();
	} );

	test( 'should render optimize SEO nudge when has no SEO features', () => {
		render(
			<SeoForm
				{ ...props }
				hasSeoPreviewFeature={ false }
				hasAdvancedSEOFeature={ false }
				selectedSite={ { plan: { product_slug: 'free' } } }
			/>
		);
		expect( screen.queryByTestId( 'UpsellNudge' ) ).toBeVisible();
		expect( UpsellNudge ).toHaveBeenCalled();
		expect( UpsellNudge.mock.lastCall[ 0 ] ).toEqual(
			expect.objectContaining( { event: 'calypso_seo_settings_upgrade_nudge' } )
		);
	} );

	test( 'should not render Jetpack unsupported notice when has any SEO features', () => {
		const { rerender } = render( <SeoForm { ...props } hasSeoPreviewFeature /> );
		expect( screen.queryByTestId( 'UpsellNudge' ) ).not.toBeInTheDocument();

		rerender( <SeoForm { ...props } hasSeoPreviewFeature={ false } hasAdvancedSEOFeature /> );
		expect( screen.queryByTestId( 'UpsellNudge' ) ).not.toBeInTheDocument();

		rerender( <SeoForm { ...props } hasSeoPreviewFeature hasAdvancedSEOFeature /> );
		expect( screen.queryByTestId( 'UpsellNudge' ) ).not.toBeInTheDocument();
	} );

	test( 'should not render Jetpack unsupported notice when has no site', () => {
		render(
			<SeoForm
				{ ...props }
				selectedSite={ { plan: null } }
				hasSeoPreviewFeature={ false }
				hasAdvancedSEOFeature={ false }
			/>
		);
		expect( screen.queryByTestId( 'UpsellNudge' ) ).not.toBeInTheDocument();
	} );

	test( 'should render SEO editor when has advanced seo and there is no conflicted SEO plugin', () => {
		render( <SeoForm { ...props } showAdvancedSeo /> );
		expect( screen.queryByTestId( 'MetaTitleEditor' ) ).toBeVisible();
	} );

	test( 'should not render SEO editor when doesnt have advanced seo or there is a conflicted SEO plugin', () => {
		const { rerender } = render( <SeoForm { ...props } showAdvancedSeo={ false } /> );
		expect( screen.queryByTestId( 'MetaTitleEditor' ) ).not.toBeInTheDocument();

		rerender( <SeoForm { ...props } showAdvanedSeo conflictedSeoPlugin={ { name: 'test' } } /> );
		expect( screen.queryByTestId( 'MetaTitleEditor' ) ).not.toBeInTheDocument();
	} );

	test( 'should render website meta editor when appropriate', () => {
		const editorName = /Front Page Meta Description/i;
		const { rerender } = render( <SeoForm { ...props } showAdvancedSeo /> );
		expect( screen.queryByRole( 'textbox', { name: editorName } ) ).toBeVisible();

		rerender( <SeoForm { ...props } showWebsiteMeta /> );
		expect( screen.queryByRole( 'textbox', { name: editorName } ) ).toBeVisible();
	} );

	test( 'should not render SEO editor when appropriate', () => {
		const editorName = /Front Page Meta Description/i;
		const { rerender } = render(
			<SeoForm { ...props } conflictedSeoPlugin={ { name: 'test' } } />
		);
		expect( screen.queryByRole( 'textbox', { name: editorName } ) ).not.toBeInTheDocument();

		rerender( <SeoForm { ...props } conflictedSeoPlugin={ { name: 'test' } } showAdvancedSeo /> );
		expect( screen.queryByRole( 'textbox', { name: editorName } ) ).not.toBeInTheDocument();

		rerender(
			<SeoForm
				{ ...props }
				conflictedSeoPlugin={ { name: 'test' } }
				siteIsJetpack
				showWebsiteMeta
			/>
		);
		expect( screen.queryByRole( 'textbox', { name: editorName } ) ).not.toBeInTheDocument();
	} );
} );

describe( 'UpsellNudge should get appropriate plan constant', () => {
	test.each( [ PLAN_FREE, PLAN_BLOGGER, PLAN_PERSONAL ] )(
		`Premium 1 year for (%s)`,
		( product_slug ) => {
			render(
				<SeoForm { ...props } siteIsJetpack={ false } selectedSite={ { plan: { product_slug } } } />
			);
			const nudge = screen.getByTestId( 'UpsellNudge' );
			expect( nudge ).toBeVisible();
			expect( UpsellNudge ).toHaveBeenCalled();
			expect( UpsellNudge.mock.lastCall[ 0 ] ).toEqual(
				expect.objectContaining( { plan: PLAN_PREMIUM } )
			);
		}
	);

	test.each( [ PLAN_BLOGGER_2_YEARS, PLAN_PERSONAL_2_YEARS ] )(
		`Premium 2 year for (%s)`,
		( product_slug ) => {
			render(
				<SeoForm { ...props } siteIsJetpack={ false } selectedSite={ { plan: { product_slug } } } />
			);
			expect( screen.getByTestId( 'UpsellNudge' ) ).toBeVisible();
			expect( UpsellNudge ).toHaveBeenCalled();
			expect( UpsellNudge.mock.lastCall[ 0 ] ).toEqual(
				expect.objectContaining( { plan: PLAN_PREMIUM_2_YEARS } )
			);
		}
	);

	test.each( [ PLAN_JETPACK_FREE, PLAN_JETPACK_PERSONAL, PLAN_JETPACK_PERSONAL_MONTHLY ] )(
		`Jetpack plans page for (%s)`,
		( product_slug ) => {
			render( <SeoForm { ...props } siteIsJetpack selectedSite={ { plan: { product_slug } } } /> );
			expect( screen.getByTestId( 'UpsellNudge' ) ).toBeVisible();
			expect( UpsellNudge ).toHaveBeenCalled();
			expect( UpsellNudge.mock.lastCall[ 0 ] ).toEqual(
				expect.objectContaining( {
					href: expect.stringMatching( /^\/plans\// ),
				} )
			);
		}
	);
} );
