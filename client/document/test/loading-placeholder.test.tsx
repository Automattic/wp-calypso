/**
 * @vitest-environment jsdom
 */

import { renderToStaticMarkup } from 'react-dom/server';
import { vi } from 'vitest';
import Document from '../index';
import { getBilmurUrl, getCalypsoApp, isBilmurEnabled, isBilmurSpaEnabled } from '../utils/bilmur';
import type { ComponentProps } from 'react';

vi.mock( '../utils/bilmur' );

type DocumentProps = ComponentProps< typeof Document >;

const baseProps: DocumentProps = {
	accountSettingsHelper: false,
	app: {},
	authHelper: false,
	badge: false,
	branchName: '',
	buildTimestamp: '',
	chunkFiles: {
		js: [],
		'css.ltr': [],
		'css.rtl': [],
	},
	clientData: null,
	commitChecksum: '',
	commitSha: '',
	entrypoint: {
		js: [],
		'css.ltr': [],
		'css.rtl': [],
		language: { translations: [] },
	},
	env: 'development',
	featuresHelper: false,
	head: { title: 'Test', metas: [], links: [] },
	i18nLocaleScript: '',
	initialQueryState: null,
	initialReduxState: null,
	inlineScriptNonce: 'nonce',
	isSupportSession: false,
	isSSP: false,
	lang: 'en',
	languageRevisions: null,
	manifests: [],
	params: {},
	preferencesHelper: false,
	query: {},
	reactQueryDevtoolsHelper: false,
	renderedLayout: null,
	sectionGroup: '',
	sectionName: 'stepper',
	path: '/',
	storeSandboxHelper: false,
	blackboxHelper: false,
	target: 'evergreen',
	user: null,
	useTranslationChunks: false,
	showStepContainerV2Loader: true,
};

describe( 'Document LoadingPlaceholder', () => {
	it( 'hides the WordPress boot logo on the WooCommerce QR login auth-check route', () => {
		const html = renderToStaticMarkup(
			<Document
				{ ...baseProps }
				path="/me/security/qr-login"
				query={ { origin: 'woocommerce' } }
				sectionName="me"
				showStepContainerV2Loader={ false }
			/>
		);

		expect( html ).not.toContain( 'wpcom-site__logo' );
		expect( html ).toContain( 'wpcom-loading__boot' );
	} );

	it( 'shows the Woo logo in the stepper loader on the Playground step with the WooCommerce intent', () => {
		const html = renderToStaticMarkup( <Document { ...baseProps } isPlaygroundWoo /> );

		expect( html ).toContain( 'woo-top-bar-logo' );
		expect( html ).not.toContain( 'step-container-v2__top-bar-wordpress-logo' );
	} );

	it( 'shows the WordPress.com logo in the stepper loader on the Playground step without the WooCommerce intent', () => {
		const html = renderToStaticMarkup( <Document { ...baseProps } isPlaygroundWoo={ false } /> );

		expect( html ).not.toContain( 'woo-top-bar-logo' );
		expect( html ).toContain( 'step-container-v2__top-bar-wordpress-logo' );
	} );
} );

describe( 'Document RTL CSS handling', () => {
	const originalBuildRtlCss = process.env.BUILD_RTL_CSS;

	afterEach( () => {
		if ( originalBuildRtlCss === undefined ) {
			delete process.env.BUILD_RTL_CSS;
			return;
		}

		process.env.BUILD_RTL_CSS = originalBuildRtlCss;
	} );

	it( 'shows the RTL CSS disabled badge and uses LTR styles in RTL dev mode', () => {
		delete process.env.BUILD_RTL_CSS;

		const html = renderToStaticMarkup(
			<Document
				{ ...baseProps }
				badge="dev"
				lang="ar"
				entrypoint={ {
					...baseProps.entrypoint,
					'css.ltr': [ '/calypso/evergreen/entry-main.css' ],
					'css.rtl': [ '/calypso/evergreen/entry-main.rtl.css' ],
				} }
			/>
		);

		expect( html ).toContain( 'var RTL_CSS_ENABLED = false' );
		expect( html ).toContain( 'RTLCSS off: set BUILD_RTL_CSS=true' );
		expect( html ).toContain( '/calypso/evergreen/entry-main.css' );
		expect( html ).not.toContain( '/calypso/evergreen/entry-main.rtl.css' );
	} );

	it( 'uses RTL styles and hides the badge when BUILD_RTL_CSS is true', () => {
		process.env.BUILD_RTL_CSS = 'true';

		const html = renderToStaticMarkup(
			<Document
				{ ...baseProps }
				badge="dev"
				lang="ar"
				entrypoint={ {
					...baseProps.entrypoint,
					'css.ltr': [ '/calypso/evergreen/entry-main.css' ],
					'css.rtl': [ '/calypso/evergreen/entry-main.rtl.css' ],
				} }
			/>
		);

		expect( html ).toContain( 'var RTL_CSS_ENABLED = true' );
		expect( html ).not.toContain( 'RTLCSS off: set BUILD_RTL_CSS=true' );
		expect( html ).not.toContain( '/calypso/evergreen/entry-main.css' );
		expect( html ).toContain( '/calypso/evergreen/entry-main.rtl.css' );
	} );

	it( 'renders the helper in LTR dev mode so it can appear after a runtime RTL switch', () => {
		delete process.env.BUILD_RTL_CSS;

		const html = renderToStaticMarkup( <Document { ...baseProps } badge="dev" /> );

		expect( html ).toContain( 'var RTL_CSS_ENABLED = false' );
		expect( html ).toContain( 'RTLCSS off: set BUILD_RTL_CSS=true' );
	} );
} );

describe( 'Document bilmur', () => {
	const bilmurUrl = 'https://example.com/bilmur.min.js?w=1';

	afterEach( () => {
		vi.resetAllMocks();
	} );

	it( 'renders the configuration in an element of its own, apart from the script', () => {
		vi.mocked( isBilmurEnabled ).mockReturnValue( true );
		vi.mocked( getBilmurUrl ).mockReturnValue( bilmurUrl );
		vi.mocked( getCalypsoApp ).mockReturnValue( 'main' );

		const html = renderToStaticMarkup( <Document { ...baseProps } sectionName="reader" /> );
		const container = document.createElement( 'div' );
		container.innerHTML = html;
		const config = container.querySelector< HTMLElement >( '#bilmur' );
		const script = container.querySelector< HTMLElement >( `script[src="${ bilmurUrl }"]` );

		expect( container.querySelectorAll( '#bilmur' ) ).toHaveLength( 1 );
		expect( config?.tagName ).toBe( 'META' );
		expect( { ...config?.dataset } ).toEqual( {
			provider: 'wordpress.com',
			service: 'calypso',
			customproperties: '{"route_name": "reader", "calypso_app": "main"}',
			siteTz: 'Etc/UTC',
		} );
		expect( script?.hasAttribute( 'defer' ) ).toBe( true );
		expect( { ...script?.dataset } ).toEqual( {} );
	} );

	it( 'renders neither when the bilmur script is disabled', () => {
		vi.mocked( isBilmurEnabled ).mockReturnValue( false );

		const html = renderToStaticMarkup( <Document { ...baseProps } sectionName="reader" /> );

		expect( html ).not.toContain( 'bilmur' );
	} );

	function mockBilmurSpaEnabled() {
		vi.mocked( isBilmurSpaEnabled ).mockImplementation(
			( entrypointName ) => entrypointName === 'entry-main'
		);
	}

	it( 'leaves the bilmur script off when the client loads bilmur-spa', () => {
		vi.mocked( isBilmurEnabled ).mockReturnValue( true );
		vi.mocked( getBilmurUrl ).mockReturnValue( bilmurUrl );
		mockBilmurSpaEnabled();

		const html = renderToStaticMarkup( <Document { ...baseProps } entrypointName="entry-main" /> );

		expect( html ).toContain( 'id="bilmur"' );
		expect( html ).not.toContain( bilmurUrl );
	} );

	it( 'renders the configuration for bilmur-spa where the bilmur script is disabled', () => {
		vi.mocked( isBilmurEnabled ).mockReturnValue( false );
		mockBilmurSpaEnabled();

		const html = renderToStaticMarkup( <Document { ...baseProps } entrypointName="entry-main" /> );

		expect( html ).toContain( 'id="bilmur"' );
	} );
} );
