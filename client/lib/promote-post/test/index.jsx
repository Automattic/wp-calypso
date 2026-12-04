/**
 * @vitest-environment jsdom
 */

import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import { vi } from 'vitest';
import isJetpackCloud from 'calypso/lib/jetpack/is-jetpack-cloud';
import wpcom from 'calypso/lib/wp';
import { PromoteWidgetStatus, requestDSP, showDSP, usePromoteWidget } from '../';
import { getHotjarSiteSettings, mayWeLoadHotJarScript } from '../../analytics/hotjar';

vi.mock( 'calypso/lib/jetpack/is-jetpack-cloud' );

const sites = [];
sites[ 1 ] = {
	ID: 1,
	URL: 'example.wordpress.com',
	plan: {
		product_slug: 'free_plan',
	},
	options: {},
};

const initialState = {
	sites: {
		items: sites,
		domains: {
			items: [ 'example.wordpress.com' ],
		},
	},
	ui: {
		selectedSiteId: 1,
	},
	currentUser: {
		id: 12,
		user: {
			email_verified: true,
		},
	},
};

describe( 'index', () => {
	test( 'Should be fetching when undefined', async () => {
		function Blaze() {
			const canUseBlaze = usePromoteWidget();
			expect( canUseBlaze ).toBe( PromoteWidgetStatus.FETCHING );
			return <div />;
		}

		const mockStore = configureStore();
		const store = mockStore( initialState );

		render(
			<Provider store={ store }>
				<Blaze />
			</Provider>
		);
	} );

	test( 'Should disallow Blaze usage', async () => {
		function Blaze() {
			const canUseBlaze = usePromoteWidget();
			expect( canUseBlaze ).toBe( PromoteWidgetStatus.DISABLED );
			return <div />;
		}

		initialState.sites.items[ 1 ].options.can_blaze = false;

		const mockStore = configureStore();
		const store = mockStore( initialState );

		render(
			<Provider store={ store }>
				<Blaze />
			</Provider>
		);
	} );

	test( 'Should allow Blaze usage', async () => {
		function Blaze() {
			const canUseBlaze = usePromoteWidget();
			expect( canUseBlaze ).toBe( PromoteWidgetStatus.ENABLED );
			return <div />;
		}

		initialState.sites.items[ 1 ].options.can_blaze = true;

		const mockStore = configureStore();
		const store = mockStore( initialState );

		render(
			<Provider store={ store }>
				<Blaze />
			</Provider>
		);
	} );

	test( 'Should call showDSP with hotjarSiteSettings', async () => {
		global.window.BlazePress = {};
		let mockBlazePressMockCall = null;

		global.window.BlazePress.render = vi.fn( ( args ) => {
			mockBlazePressMockCall = args;
			args.onLoaded();
		} );

		isJetpackCloud.mockReturnValue( true );
		const jetpackCloudEnableReturn = {
			...getHotjarSiteSettings(),
			isEnabled: mayWeLoadHotJarScript(),
		};

		await showDSP( 'example.wordpress.com' );
		expect( mockBlazePressMockCall.hotjarSiteSettings ).toEqual( jetpackCloudEnableReturn );

		isJetpackCloud.mockReturnValue( false );
		const jetpackCloudDisableReturn = {
			...getHotjarSiteSettings(),
			isEnabled: mayWeLoadHotJarScript(),
		};

		await showDSP( 'example.wordpress.com' );
		expect( mockBlazePressMockCall.hotjarSiteSettings ).toEqual( jetpackCloudDisableReturn );

		expect( jetpackCloudEnableReturn ).not.toEqual( jetpackCloudDisableReturn );
	} );
} );

describe( 'requestDSP', () => {
	test.each( [ '/campaigns/1/../../../x', '/campaigns/1\\..\\x' ] )(
		'rejects %s without sending a request',
		async ( uri ) => {
			const get = vi.spyOn( wpcom.req, 'get' ).mockResolvedValue( {} );
			await expect( requestDSP( 1, uri ) ).rejects.toThrow();
			expect( get ).not.toHaveBeenCalled();
		}
	);

	test( 'keeps query params but not the ones that redirect the request', async () => {
		const get = vi.spyOn( wpcom.req, 'get' ).mockResolvedValue( {} );
		await requestDSP(
			1,
			'/search/campaigns/site/1?title=C%2B%2B&apiNamespace=x&proxyOrigin=y&rest_route=/z&_method=DELETE'
		);
		expect( get ).toHaveBeenCalledWith(
			expect.objectContaining( { path: '/sites/1/wordads/dsp/api/v1/search/campaigns/site/1' } ),
			{ title: 'C++' }
		);
	} );
} );
