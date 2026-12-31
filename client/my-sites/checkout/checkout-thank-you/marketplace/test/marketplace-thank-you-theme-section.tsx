/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { activate } from 'calypso/state/themes/actions';
import { ThankYouThemeSection } from '../marketplace-thank-you-theme-section';

const mockDispatch = vi.fn();
const mockState = {
	siteId: 1,
	isActive: false,
};

vi.mock( '@automattic/calypso-analytics', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '@automattic/components', () => ( {
	Button: ( {
		children,
		onClick,
		href,
		disabled,
	}: {
		children: React.ReactNode;
		onClick?: () => void;
		href?: string;
		disabled?: boolean;
	} ) =>
		href ? (
			<a href={ href } onClick={ onClick }>
				{ children }
			</a>
		) : (
			<button onClick={ onClick } disabled={ disabled }>
				{ children }
			</button>
		),
} ) );
vi.mock( '@automattic/design-picker', () => ( {
	DesignPreviewImage: () => null,
	isDefaultGlobalStylesVariationSlug: () => true,
} ) );
vi.mock( 'i18n-calypso', () =>
	( ( m ) => ( { ...m, default: m } ) )( { useTranslate: () => ( text: string ) => text } )
);
vi.mock( 'calypso/components/data/query-active-theme', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/thank-you-v2/product', () => ( {
	default: ( { actions }: { actions: React.ReactNode } ) => <div>{ actions }</div>,
} ) );
vi.mock( 'calypso/data/themes/use-active-theme-query', () => ( {
	useActiveThemeQuery: () => ( { data: [], isLoading: false } ),
} ) );
vi.mock( 'calypso/state', () => ( {
	useDispatch: () => mockDispatch,
	useSelector: ( selector: ( state: typeof mockState ) => unknown ) => selector( mockState ),
} ) );
vi.mock( 'calypso/state/selectors/get-customize-url', () => ( { default: () => '/customize' } ) );
vi.mock( 'calypso/state/sites/selectors/get-site-url', () => ( { default: () => '/site' } ) );
vi.mock( 'calypso/state/themes/actions', () => ( {
	activate: vi.fn( ( themeId: string, siteId: number, options: object ) => ( {
		type: 'THEME_ACTIVATE_TEST',
		themeId,
		siteId,
		options,
	} ) ),
} ) );
vi.mock( 'calypso/state/themes/selectors', () => ( {
	getThemePreviewThemeOptions: () => undefined,
	hasActivatedTheme: () => false,
	isThemeActive: ( state: typeof mockState ) => state.isActive,
	isActivatingTheme: () => false,
	isInstallingTheme: () => false,
} ) );
vi.mock( 'calypso/state/ui/selectors', () => ( {
	getSelectedSiteId: ( state: typeof mockState ) => state.siteId,
} ) );
vi.mock( '../use-is-valid-thank-you-theme', () => ( { default: () => true } ) );

const theme = {
	id: 'example-theme',
	name: 'Example Theme',
	author: 'Example Author',
	screenshot: 'https://example.com/screenshot.png',
	stylesheet: 'premium/example-theme',
};

describe( 'ThankYouThemeSection', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockState.isActive = false;
	} );

	it( 'does not activate the theme on mount in the onboarding flow', () => {
		render( <ThankYouThemeSection siteId={ 1 } theme={ theme } isOnboardingFlow /> );

		expect( screen.getByRole( 'button', { name: 'Activate this design' } ) ).toBeVisible();
		expect( activate ).not.toHaveBeenCalled();
		expect( mockDispatch ).not.toHaveBeenCalled();
		expect( recordTracksEvent ).not.toHaveBeenCalled();
	} );

	it( 'activates the theme with isOnboardingFlow when the user clicks Activate this design', async () => {
		render( <ThankYouThemeSection siteId={ 1 } theme={ theme } isOnboardingFlow /> );

		await userEvent.click( screen.getByRole( 'button', { name: 'Activate this design' } ) );

		expect( activate ).toHaveBeenCalledTimes( 1 );
		expect( activate ).toHaveBeenCalledWith( 'example-theme', 1, {
			source: 'marketplace-thank-you',
			isOnboardingFlow: true,
		} );
		expect( mockDispatch ).toHaveBeenCalledWith(
			expect.objectContaining( { type: 'THEME_ACTIVATE_TEST', themeId: 'example-theme' } )
		);
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_theme_thank_you_activate_theme_click',
			{ site_id: 1, theme: 'example-theme' }
		);
	} );

	it( 'does not activate the theme when the user clicks Customize this design on an active theme', async () => {
		mockState.isActive = true;
		render( <ThankYouThemeSection siteId={ 1 } theme={ theme } isOnboardingFlow /> );

		await userEvent.click( screen.getByRole( 'link', { name: 'Customize this design' } ) );

		expect( activate ).not.toHaveBeenCalled();
		expect( mockDispatch ).not.toHaveBeenCalled();
		expect( recordTracksEvent ).not.toHaveBeenCalled();
	} );
} );
