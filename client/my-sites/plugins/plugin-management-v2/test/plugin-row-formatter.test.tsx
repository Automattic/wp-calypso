/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues
import { WPCOM_FEATURES_INSTALL_PLUGINS } from '@automattic/calypso-products';
import page from '@automattic/calypso-router';
import userEvent from '@testing-library/user-event';
import moment from 'moment';
import React from 'react';
import { vi } from 'vitest';
import isA8CForAgencies from 'calypso/lib/a8c-for-agencies/is-a8c-for-agencies';
import documentHead from 'calypso/state/document-head/reducer';
import marketplace from 'calypso/state/marketplace/reducer';
import { installPlugin } from 'calypso/state/plugins/installed/actions';
import plugins from 'calypso/state/plugins/reducer';
import productsList from 'calypso/state/products-list/reducer';
import siteConnection from 'calypso/state/site-connection/reducer';
import { reducer as ui } from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import PluginRowFormatter from '../plugin-row-formatter';
import { site, plugin, paidPlugin } from './utils/constants';

vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/lib/a8c-for-agencies/is-a8c-for-agencies', () => ( {
	default: vi.fn( () => false ),
} ) );
vi.mock( 'calypso/state/plugins/installed/actions', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	installPlugin: vi.fn( () => ( { type: 'TEST_INSTALL_PLUGIN' } ) ),
} ) );

const initialReduxState = {
	siteConnection: { items: { [ site.ID ]: true } },
	sites: {
		items: { [ site.ID ]: site },
		features: { [ site.ID ]: { data: { active: [ WPCOM_FEATURES_INSTALL_PLUGINS ] } } },
	},
	currentUser: {
		capabilities: {},
	},
	plugins: {
		installed: {
			isRequesting: {},
			isRequestingAll: false,
			plugins: {
				[ `${ site.ID }` ]: [ plugin ],
			},
		},
	},
	productsList: {
		items: {},
	},
	marketplace: {
		billingInterval: {
			interval: 'yearly',
		},
	},
};

const render = ( el, partialState ) =>
	renderWithProvider( el, {
		initialState: { ...initialReduxState, ...partialState },
		reducers: { ui, plugins, documentHead, productsList, siteConnection, marketplace },
		store: undefined,
	} );

const props = {
	item: plugin,
	columnKey: 'site-name',
	selectedSite: { ...site, canUpdateFiles: true },
	isSmallScreen: false,
};

describe( '<PluginRowFormatter>', () => {
	beforeAll( () => {
		window.matchMedia = vi.fn().mockImplementation( ( query ) => {
			return {
				matches: true,
				media: query,
				onchange: null,
				addListener: vi.fn(),
				removeListener: vi.fn(),
			};
		} );
	} );

	test( 'should render correctly and show site domain', () => {
		const { container } = render( <PluginRowFormatter { ...props } /> );

		const [ value ] = container.getElementsByClassName( 'plugin-row-formatter__row-container' );
		expect( value.textContent ).toEqual( site.domain );
	} );

	test( 'should render correctly and show plugin name', () => {
		props.columnKey = 'plugin';
		const { container } = render( <PluginRowFormatter { ...props } /> );

		const [ value ] = container.getElementsByClassName( 'plugin-row-formatter__plugin-name' );
		expect( value.textContent ).toEqual( plugin.name );
	} );

	test( 'should render correctly and show site count', () => {
		props.columnKey = 'sites';
		const { container } = render( <PluginRowFormatter { ...props } /> );

		const [ value ] = container.getElementsByClassName(
			'plugin-row-formatter__sites-count-button'
		);
		expect( value.textContent && parseInt( value.textContent ) ).toEqual(
			Object.keys( plugin.sites ).length
		);
	} );

	test( 'should render correctly and show site count(singular) on small screen', () => {
		props.columnKey = 'sites';
		props.isSmallScreen = true;
		const { getAllByText } = render( <PluginRowFormatter { ...props } /> );

		const [ autoManagedSite ] = getAllByText(
			`Installed on ${ Object.keys( plugin.sites ).length } site`
		);
		expect( autoManagedSite ).toBeInTheDocument();
	} );

	test( 'should render correctly and show site count(plural) on small screen', () => {
		props.columnKey = 'sites';
		plugin.sites = {
			[ site.ID ]: { ID: site.ID, canUpdateFiles: true },
			[ site.ID + 1 ]: { ID: site.ID + 1, canUpdateFiles: true },
		};
		const { getAllByText } = render( <PluginRowFormatter { ...props } /> );

		const [ autoManagedSite ] = getAllByText(
			`Installed on ${ Object.keys( plugin.sites ).length } sites`
		);
		expect( autoManagedSite ).toBeInTheDocument();
	} );

	test( 'should render correctly and show activate and toggle checked value', async () => {
		props.columnKey = 'activate';
		const { container } = render( <PluginRowFormatter { ...props } /> );

		const [ value ] = container.getElementsByClassName( 'plugin-row-formatter__toggle' );
		expect( value.textContent ).toEqual( 'Active' );

		const [ toggleButton ] = value.getElementsByClassName( 'components-form-toggle__input' );
		expect( toggleButton ).toHaveProperty( 'checked', false );
		await userEvent.click( toggleButton );
		expect( toggleButton ).toHaveProperty( 'checked', true );
	} );

	test( 'should render correctly and show auto-update and toggle checked value', async () => {
		props.columnKey = 'autoupdate';
		const { container } = render( <PluginRowFormatter { ...props } /> );

		const [ value ] = container.getElementsByClassName( 'plugin-row-formatter__toggle' );
		expect( value.textContent ).toEqual( 'Autoupdates' );

		const [ toggleButton ] = value.getElementsByClassName( 'components-form-toggle__input' );
		expect( toggleButton ).toHaveProperty( 'checked', false );
		await userEvent.click( toggleButton );
		expect( toggleButton ).toHaveProperty( 'checked', true );
	} );

	test( 'should render correctly and show last updated', () => {
		props.columnKey = 'last-updated';
		const { container } = render( <PluginRowFormatter { ...props } /> );

		const [ value ] = container.getElementsByClassName( 'plugin-row-formatter__last-updated' );
		expect( value.textContent ).toEqual(
			`Updated ${ moment.utc( plugin.last_updated, 'YYYY-MM-DD hh:mma' ).fromNow() }`
		);
	} );

	test( 'should render correctly and show install button', () => {
		props.columnKey = 'install';
		const { getAllByText } = render( <PluginRowFormatter { ...props } />, {
			sites: {
				items: { [ site.ID ]: { ...site, options: { ...site.options, is_wpcom_atomic: true } } },
				features: initialReduxState.sites.features,
			},
		} );

		const [ autoManagedSite ] = getAllByText( 'Install' );
		expect( autoManagedSite ).toBeInTheDocument();
	} );

	describe( 'install button label', () => {
		const renderInstallButton = ( siteOverrides, activeFeatures ) => {
			props.columnKey = 'install';
			const siteInState = { ...site, ...siteOverrides };
			return render(
				<PluginRowFormatter
					{ ...props }
					selectedSite={ { ...siteInState, canUpdateFiles: true } }
				/>,
				{
					sites: {
						items: { [ site.ID ]: siteInState },
						features: { [ site.ID ]: { data: { active: activeFeatures } } },
					},
				}
			);
		};
		const atomic = { jetpack: true, options: { ...site.options, is_wpcom_atomic: true } };
		const simple = { jetpack: false, options: { ...site.options, is_wpcom_simple: true } };
		const selfHostedJetpack = { jetpack: true };
		const standaloneJetpackProduct = {
			jetpack: false,
			options: { ...site.options, jetpack_connection_active_plugins: [ 'jetpack-backup' ] },
		};
		const simpleWithPluginsPlan = {
			...simple,
			plan: { expired: false, features: { active: [ WPCOM_FEATURES_INSTALL_PLUGINS ] } },
		};
		const simpleWithExpiredPluginsPlan = {
			...simple,
			plan: { expired: true, features: { active: [ WPCOM_FEATURES_INSTALL_PLUGINS ] } },
		};

		beforeEach( () => {
			page.mockClear();
			installPlugin.mockClear();
			isA8CForAgencies.mockReturnValue( false );
		} );

		test.each( [
			[
				'Install',
				'an Atomic site whose plan allows plugins',
				atomic,
				[ WPCOM_FEATURES_INSTALL_PLUGINS ],
			],
			[ 'Install', 'a Simple site whose plan allows plugins', simpleWithPluginsPlan, [] ],
			[ 'Install', 'a self-hosted Jetpack site', selfHostedJetpack, [] ],
			[ 'Install', 'a site with only a standalone Jetpack product', standaloneJetpackProduct, [] ],
			[ 'Upgrade to install', 'an Atomic site whose plan does not allow plugins', atomic, [] ],
			[ 'Upgrade to install', 'a Simple site whose plan does not allow plugins', simple, [] ],
			[
				'Upgrade to install',
				'a Simple site whose plan with plugins has expired',
				simpleWithExpiredPluginsPlan,
				[],
			],
		] )( 'shows "%s" for %s', ( label, _description, siteOverrides, activeFeatures ) => {
			const { getByRole } = renderInstallButton( siteOverrides, activeFeatures );

			expect( getByRole( 'button', { name: label } ) ).toBeVisible();
		} );

		test( 'opens the plugin page instead of installing on a Simple site', async () => {
			const { getByRole } = renderInstallButton( simpleWithPluginsPlan, [] );

			await userEvent.click( getByRole( 'button', { name: 'Install' } ) );

			expect( page ).toHaveBeenCalledWith( `/plugins/${ plugin.slug }/${ site.slug }` );
			expect( installPlugin ).not.toHaveBeenCalled();
		} );

		test( 'installs in place on an Atomic site whose plan allows plugins', async () => {
			const { getByRole } = renderInstallButton( atomic, [ WPCOM_FEATURES_INSTALL_PLUGINS ] );

			await userEvent.click( getByRole( 'button', { name: 'Install' } ) );

			expect( page ).not.toHaveBeenCalled();
			expect( installPlugin ).toHaveBeenCalledWith(
				site.ID,
				expect.objectContaining( { slug: plugin.slug } )
			);
		} );

		test( "links to the site's wp-admin plugin installer in A8C for Agencies", () => {
			isA8CForAgencies.mockReturnValue( true );
			const { getByRole } = renderInstallButton(
				{ ...selfHostedJetpack, options: { admin_url: 'https://example.com/wp-admin/' } },
				[]
			);

			expect( getByRole( 'link', { name: 'Install' } ) ).toHaveAttribute(
				'href',
				`https://example.com/wp-admin/plugin-install.php?tab=plugin-information&plugin=${ plugin.slug }`
			);
		} );

		test( 'still installs in place on an Atomic site in A8C for Agencies', async () => {
			isA8CForAgencies.mockReturnValue( true );
			const { getByRole } = renderInstallButton( atomic, [ WPCOM_FEATURES_INSTALL_PLUGINS ] );

			await userEvent.click( getByRole( 'button', { name: 'Install' } ) );

			expect( installPlugin ).toHaveBeenCalled();
		} );
	} );

	describe( 'plan column', () => {
		const renderPlan = ( siteInState ) => {
			props.columnKey = 'plan';
			return render( <PluginRowFormatter { ...props } selectedSite={ siteInState } />, {
				sites: { items: { [ site.ID ]: siteInState }, features: {} },
			} );
		};

		test( 'shows the plan name', () => {
			const { getByText } = renderPlan( {
				...site,
				jetpack: false,
				plan: { product_name_short: 'Business', expired: false },
			} );

			expect( getByText( 'Business' ) ).toBeVisible();
		} );

		test( 'shows "Free" when the plan has expired', () => {
			const { getByText } = renderPlan( {
				...site,
				jetpack: false,
				plan: { product_name_short: 'Business', expired: true },
			} );

			expect( getByText( 'Free' ) ).toBeVisible();
		} );

		test( 'shows "Self-hosted" for a self-hosted Jetpack site', () => {
			const { getByText } = renderPlan( {
				...site,
				plan: { product_name_short: 'Free', expired: false },
			} );

			expect( getByText( 'Self-hosted' ) ).toBeVisible();
		} );
	} );

	test( 'should render correctly and show disabled upgrade button', () => {
		props.columnKey = 'install';
		const { getAllByText } = render( <PluginRowFormatter { ...props } item={ paidPlugin } /> );

		const [ autoManagedSite ] = getAllByText( 'Upgrade disabled' );
		expect( autoManagedSite ).toBeInTheDocument();
	} );
} );
