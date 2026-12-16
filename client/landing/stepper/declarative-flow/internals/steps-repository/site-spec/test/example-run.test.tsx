/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import {
	startBlueprintArchiveImport,
	startBlueprintSimpleImport,
} from 'calypso/landing/stepper/utils/blueprint-archive-import';
import {
	rememberBuildWowInterview,
	requestBuildWowSite,
	requestPreviewBuild,
} from 'calypso/landing/stepper/utils/build-wow';
import { STARTER_HANDOFF_STORAGE_KEY } from 'calypso/landing/stepper/utils/starter-handoff';
import { bumpStat } from 'calypso/lib/analytics/mc';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { logToLogstash } from 'calypso/lib/logstash';
import { loadSiteSpecScriptAndCSS } from 'calypso/lib/site-spec/script-loader';
import wpcom from 'calypso/lib/wp';
import SiteSpec from '../index';
import type { ExampleRunProvider, ExampleRunSnapshot } from 'calypso/lib/site-spec';

let mockFlags = new Set( [ 'site-spec', 'site-spec/example-runs' ] );
let mockQueryParams = new URLSearchParams();
let mockCurrentUserId: number | null = 42;

const mockAuthProvider = vi.fn( async () => ( { Authorization: 'Bearer test-jwt' } ) );
const mockSetPendingAction = vi.fn();
const mockSetSiteSetupError = vi.fn();
const mockUseDesignCandidatesEnabled = vi.fn<
	( ...args: unknown[] ) => { isEnabled: boolean; isLoading: boolean }
>( () => ( {
	isEnabled: false,
	isLoading: false,
} ) );

vi.mock( '@automattic/calypso-config', () => ( {
	__esModule: true,
	default: Object.assign(
		vi.fn( ( key: string ) => {
			if ( key === 'site_spec' ) {
				return {
					agent_url: 'https://public-api.wordpress.com/agent',
					agent_id: 'site-spec-agent',
					build_site_url: '/setup/ai-site-builder/?spec_id=',
					script_url: 'https://widgets.wp.com/site-spec/v1.23.0/index.js',
					css_url: 'https://widgets.wp.com/site-spec/v1.23.0/style.css',
				};
			}
			return undefined;
		} ),
		{ isEnabled: ( flag: string ) => mockFlags.has( flag ) }
	),
} ) );

vi.mock( '@automattic/agents-manager/src/auth/calypso-auth-provider', () => ( {
	createCalypsoAuthProvider: vi.fn( () => mockAuthProvider ),
} ) );

vi.mock( '@automattic/i18n-utils', () => ( {
	useLocale: () => 'en',
} ) );

vi.mock( '@automattic/onboarding', () => ( {
	Step: {
		Loading: () => <div data-testid="step-loading">Loading…</div>,
		TopBar: () => <div />,
		Heading: ( { text }: { text: string } ) => <h1>{ text }</h1>,
		CenteredColumnLayout: ( {
			heading,
			children,
		}: {
			heading?: React.ReactNode;
			children?: React.ReactNode;
		} ) => (
			<main>
				{ heading }
				{ children }
			</main>
		),
		PrimaryButton: ( {
			children,
			onClick,
			disabled,
		}: {
			children?: React.ReactNode;
			onClick?: () => void;
			disabled?: boolean;
		} ) => (
			<button type="button" onClick={ onClick } disabled={ disabled }>
				{ children }
			</button>
		),
		SecondaryButton: ( {
			children,
			onClick,
			disabled,
		}: {
			children?: React.ReactNode;
			onClick?: () => void;
			disabled?: boolean;
		} ) => (
			<button type="button" onClick={ onClick } disabled={ disabled }>
				{ children }
			</button>
		),
	},
} ) );

vi.mock( 'i18n-calypso', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( 'i18n-calypso' ) >();
	return {
		...actual,
		useTranslate: () => ( text: string ) => text,
	};
} );

vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );

vi.mock( 'calypso/landing/stepper/hooks/use-query', () => ( {
	useQuery: () => mockQueryParams,
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-design-candidates-enabled', () => ( {
	AUTOMATTICIAN_CHECK_DEADLINE_MS: 3000,
	DESIGN_PICKER_QUERY_ARG: 'design_picker',
	useDesignCandidatesEnabled: ( ...args: unknown[] ) => mockUseDesignCandidatesEnabled( ...args ),
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-preview-build-enabled', () => ( {
	usePreviewBuildEnabled: () => ( { isEnabled: false, isLoading: false } ),
} ) );

vi.mock( 'calypso/landing/stepper/utils/build-wow', () => ( {
	PREVIEW_BUILD_FLAG: 'site-spec/preview-build',
	getBuildWowGraph: () => undefined,
	getBuildWowSiteIdentifier: ( {
		siteSlug,
		siteId,
	}: {
		siteSlug?: string | null;
		siteId?: string | null;
	} ) => siteSlug || ( siteId && String( siteId ) !== '0' ? String( siteId ) : null ),
	getDesignCandidate: () => undefined,
	isBuildWowRunForSite: () => true,
	isPreviewBuildStarted: () => false,
	logBuildWowEvent: vi.fn(),
	rememberBuildWowInterview: vi.fn(),
	requestBuildWowSite: vi.fn( () => Promise.resolve( {} ) ),
	requestPreviewBuild: vi.fn( () => Promise.resolve( {} ) ),
} ) );

vi.mock( 'calypso/landing/stepper/utils/blueprint-archive-import', () => ( {
	BLUEPRINT_SIMPLE_IMPORT_QUERY_PARAM: 'blueprint_simple_import',
	applyBlueprintSpec: vi.fn(),
	getBlueprintArchiveSiteIdentifier: () => null,
	getSimpleSiteEditorUrl: vi.fn(),
	getSiteAdminUrl: vi.fn(),
	getSiteEditorUrl: vi.fn(),
	getSpecMetaFromQuery: () => ( {} ),
	isBlueprintCustomThemeBuild: () => false,
	isPrefillComplete: () => false,
	logBlueprintArchiveEvent: vi.fn(),
	lookupBlueprintArchive: vi.fn(),
	startBlueprintArchiveImport: vi.fn( () => Promise.resolve( {} ) ),
	startBlueprintSimpleImport: vi.fn( () => Promise.resolve( {} ) ),
	waitForAtomicTransferComplete: vi.fn(),
	waitForBlueprintImportComplete: vi.fn(),
} ) );

vi.mock( 'calypso/lib/site-spec/script-loader', () => ( {
	loadSiteSpecScriptAndCSS: vi.fn( () => Promise.resolve() ),
	resetSiteSpecScriptState: vi.fn(),
} ) );

vi.mock( 'calypso/lib/logstash', () => ( {
	logToLogstash: vi.fn( () => Promise.resolve() ),
} ) );

vi.mock( 'calypso/lib/analytics/tracks', () => ( {
	recordTracksEvent: vi.fn(),
} ) );

vi.mock( 'calypso/lib/analytics/mc', () => ( {
	bumpStat: vi.fn(),
} ) );

vi.mock( '@wordpress/data', () => ( {
	useDispatch: () => ( {
		setPendingAction: mockSetPendingAction,
		setSiteSetupError: mockSetSiteSetupError,
	} ),
} ) );

vi.mock( 'calypso/landing/stepper/stores', () => ( {
	ONBOARD_STORE: 'automattic/onboard',
	SITE_STORE: 'automattic/site',
} ) );

vi.mock( 'calypso/state', () => ( {
	useSelector: ( selector: ( state: unknown ) => unknown ) =>
		selector( { currentUser: { id: mockCurrentUserId } } ),
} ) );

vi.mock( 'calypso/state/current-user/selectors', () => ( {
	isUserLoggedIn: ( state: { currentUser?: { id?: number | null } } ) =>
		Boolean( state?.currentUser?.id ),
	getCurrentUserId: ( state: { currentUser?: { id?: number | null } } ) =>
		state?.currentUser?.id ?? null,
} ) );

vi.mock( 'calypso/lib/wp', () => ( {
	__esModule: true,
	default: {
		req: {
			get: vi.fn(),
			post: vi.fn(),
		},
	},
} ) );

const EXAMPLES_RESPONSE = {
	examples: [
		{
			key: 'talks-test',
			title: 'Talks Example',
			description: 'A speaker site for upcoming talks.',
		},
	],
};

function makeSnapshot( overrides: Partial< ExampleRunSnapshot > = {} ): ExampleRunSnapshot {
	return {
		run_id: 'run_1',
		run_version: 1,
		session_id: 'sess_1',
		example: { key: 'talks-test', revision: 'v1', title: 'Talks Example' },
		route: 'preview',
		ownership: 'unpaid_preview',
		site_id: 123,
		site: { id: 123, address: 'https://talks-preview.wordpress.com' },
		destination: 'ready',
		personalization: 'collecting',
		answer_revision: 1,
		applied_revision: 1,
		facts: [],
		next_fact: null,
		pages: [],
		changed_routes: [],
		issues: [],
		actions: [ 'answer', 'cancel' ],
		can_approve: false,
		review_token: null,
		preview: {
			url: 'https://talks-preview.wordpress.com/?preview=1',
			embed: true,
			expires_at: '2026-12-14T19:00:00Z',
		},
		failed_operation: null,
		handoff: null,
		poll_after_ms: 5000,
		...overrides,
	};
}

function setUrl( search: string ) {
	const fullPath = `/setup/ai-site-builder-spec/site-spec${ search }`;
	window.history.replaceState( {}, '', fullPath );
	mockQueryParams = new URLSearchParams( search );
}

describe( 'SiteSpec example-run mode', () => {
	const mockGet = wpcom.req.get as Mock;
	const mockPost = wpcom.req.post as Mock;
	const mockLoadScript = loadSiteSpecScriptAndCSS as Mock;
	const navigation = { submit: vi.fn() };
	let initMock: Mock;

	beforeEach( () => {
		vi.clearAllMocks();
		mockFlags = new Set( [ 'site-spec', 'site-spec/example-runs' ] );
		mockCurrentUserId = 42;
		window.sessionStorage.clear();
		window.localStorage.clear();
		mockLoadScript.mockResolvedValue( undefined );
		initMock = vi.fn();
		window.SiteSpec = {
			supportsExampleRun: true,
			init: initMock,
		};
		setUrl( '' );
	} );

	afterEach( () => {
		cleanup();
		vi.useRealTimers();
		delete window.SiteSpec;
	} );

	const renderStep = () =>
		render(
			<SiteSpec navigation={ navigation } flow="ai-site-builder-spec" stepName="site-spec" />
		);

	it( 'sends no POST until the customer chooses the example', async () => {
		setUrl( '?starter=talks-test' );
		mockGet.mockResolvedValue( EXAMPLES_RESPONSE );

		const first = renderStep();
		await screen.findByRole( 'button', { name: 'Use this starter' } );
		expect( mockGet ).toHaveBeenCalledWith( {
			path: '/big-sky/example-runs/examples',
			apiNamespace: 'wpcom/v2',
		} );
		expect( mockPost ).not.toHaveBeenCalled();

		// Remount as after a login return.
		first.unmount();
		renderStep();
		await screen.findByRole( 'button', { name: 'Use this starter' } );
		expect( mockGet ).toHaveBeenCalledTimes( 2 );
		expect( mockPost ).not.toHaveBeenCalled();
	} );

	it( 'starts one preview run from one choice', async () => {
		setUrl( '?starter=talks-test' );
		mockGet.mockResolvedValue( EXAMPLES_RESPONSE );

		let resolveIntent: ( value: unknown ) => void = () => {};
		mockPost
			.mockImplementationOnce(
				() =>
					new Promise( ( resolve ) => {
						resolveIntent = resolve;
					} )
			)
			.mockResolvedValueOnce( makeSnapshot() );

		renderStep();
		const useButton = ( await screen.findByRole( 'button', {
			name: 'Use this starter',
		} ) ) as HTMLButtonElement;

		// Two fast clicks in one act() before React renders `disabled`.
		act( () => {
			useButton.click();
			expect( useButton.disabled ).toBe( false );
			useButton.click();
		} );

		expect( mockPost ).toHaveBeenCalledTimes( 1 );
		expect( mockPost.mock.calls[ 0 ][ 0 ] ).toEqual( {
			path: '/big-sky/example-runs/intents',
			apiNamespace: 'wpcom/v2',
		} );
		expect( 'site_id' in mockPost.mock.calls[ 0 ][ 1 ] ).toBe( false );

		resolveIntent( {
			intent: 'intent_preview_1',
			example: EXAMPLES_RESPONSE.examples[ 0 ],
			site: null,
			expires_at: '2026-12-14T19:00:00Z',
		} );

		await waitFor( () => expect( mockPost ).toHaveBeenCalledTimes( 2 ) );
		expect( mockPost.mock.calls[ 1 ][ 0 ] ).toEqual( {
			path: '/big-sky/example-runs',
			apiNamespace: 'wpcom/v2',
		} );
		expect( 'site_id' in mockPost.mock.calls[ 1 ][ 1 ] ).toBe( false );
		expect( mockPost.mock.calls[ 1 ][ 1 ] ).toMatchObject( {
			example: 'talks-test',
			intent: 'intent_preview_1',
		} );
	} );

	const chooseAndConfirm = async () => {
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		fireEvent.click( await screen.findByRole( 'button', { name: 'Confirm and use this site' } ) );
	};

	it( 'starts the run with the answers and prompt from the starter page', async () => {
		const answers = [
			{ title: 'What’s your bakery called?', answer: 'Crumbs' },
			{ title: 'Tell us your story', answer: 'We bake.\nEvery day.' },
		];
		window.sessionStorage.setItem(
			STARTER_HANDOFF_STORAGE_KEY,
			JSON.stringify( { starter: 'talks-test', answers, prompt: 'Warm and simple' } )
		);
		setUrl( '?starter=talks-test&site_id=555' );
		mockGet.mockResolvedValue( EXAMPLES_RESPONSE );
		const intentResponse = {
			intent: 'intent_1',
			example: EXAMPLES_RESPONSE.examples[ 0 ],
			site: { id: 555, address: 'https://my-supplied-site.example.com' },
			expires_at: '2026-12-14T19:00:00Z',
		};
		mockPost.mockResolvedValueOnce( intentResponse ).mockRejectedValueOnce( new Error( 'Lost' ) );

		const first = renderStep();
		await chooseAndConfirm();
		await screen.findByRole( 'alert' );
		const lostBody = mockPost.mock.calls[ 1 ][ 1 ];
		expect( lostBody ).toMatchObject( { answers, prompt: 'Warm and simple' } );
		first.unmount();

		// A reload after a lost response repeats the same request.
		mockPost.mockResolvedValueOnce( makeSnapshot() );
		renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		await waitFor( () => expect( initMock ).toHaveBeenCalledTimes( 1 ) );

		expect( mockPost ).toHaveBeenCalledTimes( 3 );
		expect( mockPost.mock.calls[ 2 ][ 1 ] ).toEqual( lostBody );
		expect( window.sessionStorage.getItem( STARTER_HANDOFF_STORAGE_KEY ) ).toBeNull();
	} );

	it( 'does not repeat a lost start when the answers have changed', async () => {
		const storeAnswer = ( answer: string ) =>
			window.sessionStorage.setItem(
				STARTER_HANDOFF_STORAGE_KEY,
				JSON.stringify( { starter: 'talks-test', answers: [ { title: 'Name', answer } ] } )
			);
		const intentResponse = {
			intent: 'intent_1',
			example: EXAMPLES_RESPONSE.examples[ 0 ],
			site: { id: 555, address: 'https://my-supplied-site.example.com' },
			expires_at: '2026-12-14T19:00:00Z',
		};
		setUrl( '?starter=talks-test&site_id=555' );
		mockGet.mockResolvedValue( EXAMPLES_RESPONSE );
		mockPost
			.mockResolvedValueOnce( intentResponse )
			.mockRejectedValueOnce( new Error( 'Lost' ) )
			.mockResolvedValueOnce( intentResponse )
			.mockResolvedValueOnce( makeSnapshot() );

		storeAnswer( 'Crumbs' );
		const first = renderStep();
		await chooseAndConfirm();
		await screen.findByRole( 'alert' );
		first.unmount();

		storeAnswer( 'Loaf' );
		renderStep();
		await chooseAndConfirm();
		await waitFor( () => expect( initMock ).toHaveBeenCalledTimes( 1 ) );

		const [ , [ , lostBody ], , [ , newBody ] ] = mockPost.mock.calls;
		expect( newBody.answers ).toEqual( [ { title: 'Name', answer: 'Loaf' } ] );
		expect( newBody.operation_id ).not.toBe( lostBody.operation_id );
	} );

	it( 'asks again before it uses a supplied site', async () => {
		setUrl( '?starter=talks-test&site_id=555' );
		mockGet.mockResolvedValue( EXAMPLES_RESPONSE );

		// 1) A mismatched or null site in the intent response stops with a message and no POST /.
		mockPost.mockResolvedValueOnce( {
			intent: 'intent_null',
			example: EXAMPLES_RESPONSE.examples[ 0 ],
			site: null,
			expires_at: '2026-12-14T19:00:00Z',
		} );

		renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		await screen.findByRole( 'alert' );
		expect( mockPost ).toHaveBeenCalledTimes( 1 );

		mockPost.mockResolvedValueOnce( {
			intent: 'intent_wrong_id',
			example: EXAMPLES_RESPONSE.examples[ 0 ],
			site: { id: 999, address: 'https://other.wordpress.com' },
			expires_at: '2026-12-14T19:00:00Z',
		} );
		fireEvent.click( screen.getByRole( 'button', { name: 'Use this starter' } ) );
		await screen.findByRole( 'alert' );
		expect( mockPost ).toHaveBeenCalledTimes( 2 );

		// 2) Valid site response shows site.address and waits for a second confirmation before POST /.
		let resolveSuppliedStart: ( value: unknown ) => void = () => {};
		mockPost
			.mockResolvedValueOnce( {
				intent: 'intent_supplied_555',
				example: EXAMPLES_RESPONSE.examples[ 0 ],
				site: { id: 555, address: 'https://my-supplied-site.example.com' },
				expires_at: '2026-12-14T19:00:00Z',
			} )
			.mockImplementationOnce(
				() =>
					new Promise( ( resolve ) => {
						resolveSuppliedStart = resolve;
					} )
			);

		fireEvent.click( screen.getByRole( 'button', { name: 'Use this starter' } ) );
		expect( await screen.findByText( 'https://my-supplied-site.example.com' ) ).toBeTruthy();
		expect( mockPost ).toHaveBeenCalledTimes( 3 );

		const confirmButton = screen.getByRole( 'button', {
			name: 'Confirm and use this site',
		} ) as HTMLButtonElement;
		act( () => {
			confirmButton.click();
			expect( confirmButton.disabled ).toBe( false );
			confirmButton.click();
		} );

		expect( mockPost ).toHaveBeenCalledTimes( 4 );
		resolveSuppliedStart(
			makeSnapshot( {
				route: 'supplied',
				ownership: 'supplied',
				site_id: 555,
				site: { id: 555, address: 'https://my-supplied-site.example.com' },
			} )
		);
		await waitFor( () => expect( initMock ).toHaveBeenCalledTimes( 1 ) );
		expect( mockPost ).toHaveBeenCalledTimes( 4 );
		expect( mockPost.mock.calls[ 3 ][ 0 ] ).toEqual( {
			path: '/big-sky/example-runs',
			apiNamespace: 'wpcom/v2',
		} );
		expect( mockPost.mock.calls[ 3 ][ 1 ] ).toMatchObject( {
			example: 'talks-test',
			intent: 'intent_supplied_555',
			site_id: 555,
		} );
	} );

	it( 'asks for a new choice when the intent has expired', async () => {
		setUrl( '?starter=talks-test&site_id=555' );
		mockGet.mockResolvedValue( EXAMPLES_RESPONSE );
		mockPost
			.mockResolvedValueOnce( {
				intent: 'expired_intent',
				example: EXAMPLES_RESPONSE.examples[ 0 ],
				site: { id: 555, address: 'https://my-site.wordpress.com' },
				expires_at: '2026-12-14T19:00:00Z',
			} )
			.mockRejectedValueOnce(
				Object.assign( new Error( 'Intent expired' ), { status: 403, code: 'intent_required' } )
			);

		renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		fireEvent.click( await screen.findByRole( 'button', { name: 'Confirm and use this site' } ) );

		// Returns to "Use this starter" and sends no new POST /intents until clicked.
		await screen.findByRole( 'button', { name: 'Use this starter' } );
		expect( mockPost ).toHaveBeenCalledTimes( 2 );

		mockPost.mockResolvedValueOnce( {
			intent: 'fresh_intent',
			example: EXAMPLES_RESPONSE.examples[ 0 ],
			site: { id: 555, address: 'https://my-site.wordpress.com' },
			expires_at: '2026-12-14T19:00:00Z',
		} );
		fireEvent.click( screen.getByRole( 'button', { name: 'Use this starter' } ) );
		await screen.findByRole( 'button', { name: 'Confirm and use this site' } );
		expect( mockPost ).toHaveBeenCalledTimes( 3 );
		expect( mockPost.mock.calls[ 2 ][ 0 ].path ).toBe( '/big-sky/example-runs/intents' );
	} );

	it( 'offers a preview only as a separate action', async () => {
		setUrl( '?starter=talks-test&site_id=555' );
		mockGet.mockResolvedValue( EXAMPLES_RESPONSE );

		// Case 1: destination_unavailable from POST /intents.
		mockPost.mockRejectedValueOnce(
			Object.assign( new Error( 'Unavailable' ), { status: 409, code: 'destination_unavailable' } )
		);

		const first = renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		const previewBtn1 = ( await screen.findByRole( 'button', {
			name: 'Start a preview instead',
		} ) ) as HTMLButtonElement;
		expect( mockPost ).toHaveBeenCalledTimes( 1 );
		const firstIntentOpId = mockPost.mock.calls[ 0 ][ 1 ].operation_id;

		let resolvePreviewIntent: ( value: unknown ) => void = () => {};
		mockPost
			.mockImplementationOnce(
				() =>
					new Promise( ( resolve ) => {
						resolvePreviewIntent = resolve;
					} )
			)
			.mockResolvedValueOnce( makeSnapshot() );

		act( () => {
			previewBtn1.click();
			expect( previewBtn1.disabled ).toBe( false );
			previewBtn1.click();
		} );

		expect( mockPost ).toHaveBeenCalledTimes( 2 );
		resolvePreviewIntent( {
			intent: 'intent_fallback_preview',
			example: EXAMPLES_RESPONSE.examples[ 0 ],
			site: null,
			expires_at: '2026-12-14T19:00:00Z',
		} );
		await waitFor( () => expect( mockPost ).toHaveBeenCalledTimes( 3 ) );
		expect( mockPost.mock.calls[ 1 ][ 1 ].operation_id ).not.toBe( firstIntentOpId );
		expect( 'site_id' in mockPost.mock.calls[ 1 ][ 1 ] ).toBe( false );
		expect( 'site_id' in mockPost.mock.calls[ 2 ][ 1 ] ).toBe( false );
		first.unmount();

		// Case 2: destination_unavailable from POST /.
		mockPost.mockClear();
		setUrl( '?starter=talks-test&site_id=555' );
		mockPost
			.mockResolvedValueOnce( {
				intent: 'intent_555',
				example: EXAMPLES_RESPONSE.examples[ 0 ],
				site: { id: 555, address: 'https://my-site.wordpress.com' },
				expires_at: '2026-12-14T19:00:00Z',
			} )
			.mockRejectedValueOnce(
				Object.assign( new Error( 'Unavailable' ), {
					status: 409,
					code: 'destination_unavailable',
				} )
			);

		renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		fireEvent.click( await screen.findByRole( 'button', { name: 'Confirm and use this site' } ) );
		const previewBtn2 = await screen.findByRole( 'button', { name: 'Start a preview instead' } );
		expect( mockPost ).toHaveBeenCalledTimes( 2 );
		const startOpId = mockPost.mock.calls[ 1 ][ 1 ].operation_id;

		mockPost
			.mockResolvedValueOnce( {
				intent: 'intent_preview_2',
				example: EXAMPLES_RESPONSE.examples[ 0 ],
				site: null,
				expires_at: '2026-12-14T19:00:00Z',
			} )
			.mockResolvedValueOnce( makeSnapshot( { run_id: 'run_2' } ) );

		fireEvent.click( previewBtn2 );
		await waitFor( () => expect( mockPost ).toHaveBeenCalledTimes( 4 ) );
		expect( mockPost.mock.calls[ 2 ][ 1 ].operation_id ).not.toBe( startOpId );
		expect( mockPost.mock.calls[ 3 ][ 1 ].operation_id ).not.toBe( startOpId );
		expect( 'site_id' in mockPost.mock.calls[ 2 ][ 1 ] ).toBe( false );
		expect( 'site_id' in mockPost.mock.calls[ 3 ][ 1 ] ).toBe( false );
	} );

	it( 'starts no run when the mode is unavailable', async () => {
		// 1) window.SiteSpec.supportsExampleRun is not true.
		setUrl( '?starter=talks-test' );
		window.SiteSpec = { init: initMock, supportsExampleRun: false };
		mockGet.mockResolvedValue( EXAMPLES_RESPONSE );
		let view = renderStep();
		await screen.findByText( 'Starters are currently unavailable' );
		expect( mockPost ).not.toHaveBeenCalled();
		expect( initMock ).not.toHaveBeenCalled();
		view.unmount();

		// 2) Widget script fails to load.
		window.SiteSpec = { init: initMock, supportsExampleRun: true };
		mockLoadScript.mockRejectedValueOnce( new Error( 'script load failed' ) );
		view = renderStep();
		await screen.findByText( 'Starters are currently unavailable' );
		expect( mockPost ).not.toHaveBeenCalled();
		expect( initMock ).not.toHaveBeenCalled();
		view.unmount();

		// 3) GET /examples answers examples_disabled.
		mockLoadScript.mockResolvedValue( undefined );
		mockGet.mockRejectedValueOnce(
			Object.assign( new Error( 'Disabled' ), { status: 503, code: 'examples_disabled' } )
		);
		view = renderStep();
		await screen.findByText( 'Starters are currently unavailable' );
		expect( mockPost ).not.toHaveBeenCalled();
		expect( initMock ).not.toHaveBeenCalled();
		view.unmount();

		// 4) Key is not in the list.
		mockGet.mockResolvedValueOnce( {
			examples: [ { key: 'other', title: 'Other', description: '' } ],
		} );
		view = renderStep();
		await screen.findByText( 'Starters are currently unavailable' );
		expect( mockPost ).not.toHaveBeenCalled();
		expect( initMock ).not.toHaveBeenCalled();
		view.unmount();
	} );

	it( 'puts the run in the page URL', async () => {
		setUrl( '?starter=talks-test&site_id=555&siteId=555&ref=dashboard' );
		const replaceSpy = vi.spyOn( window.history, 'replaceState' );
		const pushSpy = vi.spyOn( window.history, 'pushState' );

		mockGet.mockResolvedValue( EXAMPLES_RESPONSE );
		mockPost
			.mockResolvedValueOnce( {
				intent: 'intent_555',
				example: EXAMPLES_RESPONSE.examples[ 0 ],
				site: { id: 555, address: 'https://my-site.wordpress.com' },
				expires_at: '2026-12-14T19:00:00Z',
			} )
			.mockResolvedValueOnce( makeSnapshot( { run_id: 'run_xyz' } ) );

		renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		fireEvent.click( await screen.findByRole( 'button', { name: 'Confirm and use this site' } ) );

		await waitFor( () => expect( initMock ).toHaveBeenCalledTimes( 1 ) );
		expect( replaceSpy ).toHaveBeenCalled();
		expect( pushSpy ).not.toHaveBeenCalled();

		const finalParams = new URLSearchParams( window.location.search );
		expect( finalParams.get( 'example_run' ) ).toBe( 'run_xyz' );
		expect( finalParams.get( 'ref' ) ).toBe( 'dashboard' );
		expect( finalParams.has( 'starter' ) ).toBe( false );
		expect( finalParams.has( 'site_id' ) ).toBe( false );
		expect( finalParams.has( 'siteId' ) ).toBe( false );

		replaceSpy.mockRestore();
		pushSpy.mockRestore();
	} );

	it( 'resumes the run from the URL without starting one', async () => {
		setUrl( '?example_run=run_resume_7' );
		const snap = makeSnapshot( { run_id: 'run_resume_7', site_id: 777 } );
		mockGet.mockResolvedValue( snap );

		const first = renderStep();
		await waitFor( () => expect( initMock ).toHaveBeenCalledTimes( 1 ) );
		expect( mockGet ).toHaveBeenNthCalledWith( 1, {
			path: '/big-sky/example-runs/run_resume_7',
			apiNamespace: 'wpcom/v2',
		} );
		expect( mockPost ).not.toHaveBeenCalled();
		const firstProvider = initMock.mock.calls[ 0 ][ 0 ].exampleRun as ExampleRunProvider;
		expect( firstProvider.getSnapshot()?.run_id ).toBe( 'run_resume_7' );
		expect( firstProvider.getSnapshot()?.site_id ).toBe( 777 );

		// Second separate mount (second tab) shows the same run_id and site_id and sends no POST.
		first.unmount();
		renderStep();
		await waitFor( () => expect( initMock ).toHaveBeenCalledTimes( 2 ) );
		expect( mockPost ).not.toHaveBeenCalled();
		const secondProvider = initMock.mock.calls[ 1 ][ 0 ].exampleRun as ExampleRunProvider;
		expect( secondProvider.getSnapshot()?.run_id ).toBe( 'run_resume_7' );
		expect( secondProvider.getSnapshot()?.site_id ).toBe( 777 );
	} );

	it( 'does not fall back to the ordinary interview', async () => {
		// 1) 403 on resume shows a message, never calls SiteSpec.init, never starts a run, stops polling.
		vi.useFakeTimers();
		setUrl( '?example_run=run_secret' );
		mockGet.mockRejectedValueOnce(
			Object.assign( new Error( 'Forbidden' ), { status: 403, code: 'forbidden' } )
		);

		const first = renderStep();
		await act( async () => {
			await vi.advanceTimersByTimeAsync( 0 );
		} );
		expect( screen.getByText( 'This site build is not available' ) ).toBeTruthy();
		expect( initMock ).not.toHaveBeenCalled();
		expect( mockPost ).not.toHaveBeenCalled();

		// Confirm polling stopped after 403.
		await act( async () => {
			await vi.advanceTimersByTimeAsync( 60_000 );
		} );
		expect( mockGet ).toHaveBeenCalledTimes( 1 );
		first.unmount();

		// 2) Widget without capability shows unavailable message and never calls SiteSpec.init.
		vi.useRealTimers();
		mockGet.mockReset();
		mockGet.mockResolvedValue( makeSnapshot( { run_id: 'run_no_cap' } ) );
		window.SiteSpec = { init: initMock, supportsExampleRun: false };
		setUrl( '?example_run=run_no_cap' );

		renderStep();
		await screen.findByText( 'Starters are currently unavailable' );
		expect( initMock ).not.toHaveBeenCalled();
		expect( mockPost ).not.toHaveBeenCalled();
	} );

	it( 'reuses a pending start after a reload', async () => {
		setUrl( '?starter=talks-test' );
		mockGet.mockResolvedValue( EXAMPLES_RESPONSE );

		// First mount sends POST /intents and POST /, then "reloads" (unmounts) before POST / replies.
		mockPost
			.mockResolvedValueOnce( {
				intent: 'intent_persist_1',
				example: EXAMPLES_RESPONSE.examples[ 0 ],
				site: null,
				expires_at: '2026-12-14T19:00:00Z',
			} )
			.mockImplementationOnce( () => new Promise( () => {} ) );

		const first = renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		await waitFor( () => expect( mockPost ).toHaveBeenCalledTimes( 2 ) );
		const firstStartBody = mockPost.mock.calls[ 1 ][ 1 ];
		first.unmount();

		// Reload for another user ID ignores the stored pending start.
		mockCurrentUserId = 99;
		mockPost.mockResolvedValueOnce( {
			intent: 'intent_other_user',
			example: EXAMPLES_RESPONSE.examples[ 0 ],
			site: null,
			expires_at: '2026-12-14T19:00:00Z',
		} );
		mockPost.mockImplementationOnce( () => new Promise( () => {} ) );
		const otherUserView = renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		await waitFor( () => expect( mockPost ).toHaveBeenCalledTimes( 4 ) );
		expect( mockPost.mock.calls[ 2 ][ 0 ].path ).toBe( '/big-sky/example-runs/intents' );
		otherUserView.unmount();

		// Restore original user's pending start and verify reload for another entry ignores it.
		mockCurrentUserId = 42;
		window.sessionStorage.setItem(
			'wpcom_site_spec_example_pending_start',
			JSON.stringify( {
				userId: 42,
				exampleKey: 'talks-test',
				siteId: null,
				operationId: firstStartBody.operation_id,
				intent: firstStartBody.intent,
				details: { answers: [], prompt: '' },
			} )
		);

		setUrl( '?starter=other-example' );
		mockGet.mockResolvedValueOnce( {
			examples: [ { key: 'other-example', title: 'Other', description: '' } ],
		} );
		mockPost.mockResolvedValueOnce( {
			intent: 'intent_other_example',
			example: { key: 'other-example', title: 'Other', description: '' },
			site: null,
			expires_at: '2026-12-14T19:00:00Z',
		} );
		mockPost.mockImplementationOnce( () => new Promise( () => {} ) );
		const otherEntryView = renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		await waitFor( () => expect( mockPost ).toHaveBeenCalledTimes( 6 ) );
		expect( mockPost.mock.calls[ 4 ][ 0 ].path ).toBe( '/big-sky/example-runs/intents' );
		otherEntryView.unmount();

		// Restore original pending start for same user & same entry -> repeats POST / with same op & intent and no POST /intents.
		window.sessionStorage.setItem(
			'wpcom_site_spec_example_pending_start',
			JSON.stringify( {
				userId: 42,
				exampleKey: 'talks-test',
				siteId: null,
				operationId: firstStartBody.operation_id,
				intent: firstStartBody.intent,
				details: { answers: [], prompt: '' },
			} )
		);
		setUrl( '?starter=talks-test' );
		mockGet.mockResolvedValueOnce( EXAMPLES_RESPONSE );
		mockPost.mockResolvedValueOnce( makeSnapshot( { run_id: 'run_recovered' } ) );

		const recoveredView = renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		await waitFor( () => expect( initMock ).toHaveBeenCalledTimes( 1 ) );

		expect( mockPost ).toHaveBeenCalledTimes( 7 );
		expect( mockPost.mock.calls[ 6 ][ 0 ].path ).toBe( '/big-sky/example-runs' );
		expect( mockPost.mock.calls[ 6 ][ 1 ] ).toEqual( firstStartBody );
		expect( window.sessionStorage.getItem( 'wpcom_site_spec_example_pending_start' ) ).toBeNull();
		recoveredView.unmount();

		// Supplied-site confirm: lost response with no reload reuses the exact same POST / body on retry.
		mockPost.mockClear();
		initMock.mockClear();
		setUrl( '?starter=talks-test&site_id=555' );
		mockGet.mockResolvedValue( EXAMPLES_RESPONSE );
		mockPost
			.mockResolvedValueOnce( {
				intent: 'intent_supplied_retry',
				example: EXAMPLES_RESPONSE.examples[ 0 ],
				site: { id: 555, address: 'https://my-supplied-site.example.com' },
				expires_at: '2026-12-14T19:00:00Z',
			} )
			.mockRejectedValueOnce( new Error( 'network drop' ) )
			.mockResolvedValueOnce(
				makeSnapshot( {
					run_id: 'run_supplied_recovered',
					route: 'supplied',
					ownership: 'supplied',
					site_id: 555,
					site: { id: 555, address: 'https://my-supplied-site.example.com' },
				} )
			);

		const suppliedView = renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		fireEvent.click( await screen.findByRole( 'button', { name: 'Confirm and use this site' } ) );
		await screen.findByRole( 'alert' );
		expect( mockPost ).toHaveBeenCalledTimes( 2 );
		const firstSuppliedStartBody = mockPost.mock.calls[ 1 ][ 1 ];

		fireEvent.click( screen.getByRole( 'button', { name: 'Confirm and use this site' } ) );
		await waitFor( () => expect( initMock ).toHaveBeenCalledTimes( 1 ) );
		expect( mockPost ).toHaveBeenCalledTimes( 3 );
		expect( mockPost.mock.calls[ 2 ][ 0 ].path ).toBe( '/big-sky/example-runs' );
		expect( mockPost.mock.calls[ 2 ][ 1 ] ).toEqual( firstSuppliedStartBody );
		expect( window.sessionStorage.getItem( 'wpcom_site_spec_example_pending_start' ) ).toBeNull();
		suppliedView.unmount();

		// Preview-instead after destination_unavailable: lost response reuses same POST / body both without reload and after reload.
		mockPost.mockClear();
		initMock.mockClear();
		setUrl( '?starter=talks-test&site_id=555' );
		mockPost
			.mockRejectedValueOnce(
				Object.assign( new Error( 'Unavailable' ), {
					status: 409,
					code: 'destination_unavailable',
				} )
			)
			.mockResolvedValueOnce( {
				intent: 'intent_preview_instead_retry',
				example: EXAMPLES_RESPONSE.examples[ 0 ],
				site: null,
				expires_at: '2026-12-14T19:00:00Z',
			} )
			.mockRejectedValueOnce( new Error( 'network drop' ) )
			.mockImplementationOnce( () => new Promise( () => {} ) );

		const previewInsteadView = renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		fireEvent.click( await screen.findByRole( 'button', { name: 'Start a preview instead' } ) );
		await screen.findByRole( 'alert' );
		expect( mockPost ).toHaveBeenCalledTimes( 3 );
		const firstPreviewInsteadBody = mockPost.mock.calls[ 2 ][ 1 ];
		expect( 'site_id' in firstPreviewInsteadBody ).toBe( false );

		// Retry without reload repeats the exact same POST / with no new POST /intents.
		fireEvent.click( screen.getByRole( 'button', { name: 'Start a preview instead' } ) );
		await waitFor( () => expect( mockPost ).toHaveBeenCalledTimes( 4 ) );
		expect( mockPost.mock.calls[ 3 ][ 0 ].path ).toBe( '/big-sky/example-runs' );
		expect( mockPost.mock.calls[ 3 ][ 1 ] ).toEqual( firstPreviewInsteadBody );
		previewInsteadView.unmount();

		// Reload on the same supplied-site URL (?starter=talks-test&site_id=555): destination_unavailable
		// keeps the preview-instead pending start, and clicking "Start a preview instead" repeats the same POST /.
		mockPost
			.mockRejectedValueOnce(
				Object.assign( new Error( 'Unavailable' ), {
					status: 409,
					code: 'destination_unavailable',
				} )
			)
			.mockResolvedValueOnce( makeSnapshot( { run_id: 'run_preview_reloaded' } ) );

		const previewReloadedView = renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		fireEvent.click( await screen.findByRole( 'button', { name: 'Start a preview instead' } ) );
		await waitFor( () => expect( initMock ).toHaveBeenCalledTimes( 1 ) );
		expect( mockPost ).toHaveBeenCalledTimes( 6 );
		expect( mockPost.mock.calls[ 5 ][ 0 ].path ).toBe( '/big-sky/example-runs' );
		expect( mockPost.mock.calls[ 5 ][ 1 ] ).toEqual( firstPreviewInsteadBody );
		expect( window.sessionStorage.getItem( 'wpcom_site_spec_example_pending_start' ) ).toBeNull();
		previewReloadedView.unmount();
	} );

	it( 'keeps one widget for the whole run', async () => {
		vi.useFakeTimers();
		setUrl( '?starter=talks-test' );
		mockGet.mockResolvedValueOnce( EXAMPLES_RESPONSE );
		mockPost
			.mockResolvedValueOnce( {
				intent: 'intent_keep_widget',
				example: EXAMPLES_RESPONSE.examples[ 0 ],
				site: null,
				expires_at: '2026-12-14T19:00:00Z',
			} )
			.mockResolvedValueOnce(
				makeSnapshot( { run_id: 'run_stable', run_version: 1, poll_after_ms: 2000 } )
			);

		const view = renderStep();
		await act( async () => {
			await vi.advanceTimersByTimeAsync( 0 );
		} );

		fireEvent.click( screen.getByRole( 'button', { name: 'Use this starter' } ) );
		await act( async () => {
			await vi.advanceTimersByTimeAsync( 0 );
		} );

		expect( initMock ).toHaveBeenCalledTimes( 1 );
		const initConfig = initMock.mock.calls[ 0 ][ 0 ];
		expect( initConfig.authProvider ).toBe( mockAuthProvider );
		const provider = initConfig.exampleRun as ExampleRunProvider;

		// Simulate parent re-render after the URL changed to ?example_run=run_stable.
		mockQueryParams = new URLSearchParams( window.location.search );
		view.rerender(
			<SiteSpec navigation={ navigation } flow="ai-site-builder-spec" stepName="site-spec" />
		);

		// Three newer snapshots arrive via polling.
		for ( const version of [ 2, 3, 4 ] ) {
			mockGet.mockResolvedValueOnce(
				makeSnapshot( { run_id: 'run_stable', run_version: version, poll_after_ms: 2000 } )
			);
			await act( async () => {
				await vi.advanceTimersByTimeAsync( 2000 );
			} );
			expect( provider.getSnapshot()?.run_version ).toBe( version );
		}

		expect( initMock ).toHaveBeenCalledTimes( 1 );
		expect( initMock.mock.calls[ 0 ][ 0 ].exampleRun ).toBe( provider );
	} );

	it( 'runs none of the other modes', async () => {
		setUrl( '?starter=talks-test&siteId=123' );
		mockGet.mockResolvedValue( EXAMPLES_RESPONSE );
		mockPost
			.mockResolvedValueOnce( {
				intent: 'intent_isolated',
				example: EXAMPLES_RESPONSE.examples[ 0 ],
				site: { id: 123, address: 'https://my-site.wordpress.com' },
				expires_at: '2026-12-14T19:00:00Z',
			} )
			.mockResolvedValueOnce( makeSnapshot( { site_id: 123 } ) );

		renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		fireEvent.click( await screen.findByRole( 'button', { name: 'Confirm and use this site' } ) );
		await waitFor( () => expect( initMock ).toHaveBeenCalledTimes( 1 ) );

		const initConfig = initMock.mock.calls[ 0 ][ 0 ];
		expect( 'onSpecConfirm' in initConfig ).toBe( false );
		expect( 'buildSiteUrl' in initConfig ).toBe( false );
		expect( initConfig.features?.designPicker ).toBeUndefined();

		expect( requestBuildWowSite ).not.toHaveBeenCalled();
		expect( requestPreviewBuild ).not.toHaveBeenCalled();
		expect( rememberBuildWowInterview ).not.toHaveBeenCalled();
		expect( startBlueprintArchiveImport ).not.toHaveBeenCalled();
		expect( startBlueprintSimpleImport ).not.toHaveBeenCalled();
		expect( mockUseDesignCandidatesEnabled ).not.toHaveBeenCalled();
		expect( mockPost.mock.calls.some( ( [ req ] ) => req?.path === '/sites/new' ) ).toBe( false );
	} );

	it( 'keeps sensitive values out of logs, URLs and storage', async () => {
		const markers = {
			intent: 'MARKER_INTENT_9182',
			reviewToken: 'MARKER_REVIEW_TOKEN_7364',
			previewUrl: 'https://talks-preview.wordpress.com/?secret=MARKER_PREVIEW_5543',
			factValue: 'MARKER_FACT_VALUE_3321',
			changeValue: 'MARKER_CHANGE_VALUE_8842',
			errorBody: 'MARKER_ERROR_BODY_6610',
		};

		const consoleSpies = [
			vi.spyOn( console, 'log' ).mockImplementation( () => {} ),
			vi.spyOn( console, 'info' ).mockImplementation( () => {} ),
			vi.spyOn( console, 'warn' ).mockImplementation( () => {} ),
			vi.spyOn( console, 'error' ).mockImplementation( () => {} ),
			vi.spyOn( console, 'debug' ).mockImplementation( () => {} ),
		];

		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		const replaceStateSpy = vi.spyOn( window.history, 'replaceState' );
		setUrl( '?starter=talks-test' );

		const initialSnapshot = makeSnapshot( {
			run_id: 'run_sensitive',
			run_version: 1,
			preview: {
				url: markers.previewUrl,
				embed: true,
				expires_at: '2026-12-14T19:00:00Z',
			},
			facts: [
				{
					key: 'audience',
					type: 'text',
					question: 'Who?',
					required: true,
					options: null,
					state: 'set',
					value: markers.factValue,
				},
			],
		} );

		mockGet.mockResolvedValue( EXAMPLES_RESPONSE );
		mockPost
			.mockResolvedValueOnce( {
				intent: markers.intent,
				example: EXAMPLES_RESPONSE.examples[ 0 ],
				site: null,
				expires_at: '2026-12-14T19:00:00Z',
			} )
			.mockResolvedValueOnce( initialSnapshot );

		renderStep();
		fireEvent.click( await screen.findByRole( 'button', { name: 'Use this starter' } ) );
		await waitFor( () => expect( initMock ).toHaveBeenCalledTimes( 1 ) );

		const provider = initMock.mock.calls[ 0 ][ 0 ].exampleRun as ExampleRunProvider;

		// Save answers (success).
		mockPost.mockResolvedValueOnce(
			makeSnapshot( {
				...initialSnapshot,
				run_version: 2,
				can_approve: true,
				review_token: markers.reviewToken,
			} )
		);
		await act( async () => {
			await provider.saveAnswers( {
				operationId: 'op-save-ok',
				baseAnswerRevision: 1,
				changes: [ { key: 'audience', op: 'set', value: markers.changeValue } ],
			} );
		} );

		// Failed save with WPError-shaped rejection containing errorBody marker.
		mockPost.mockRejectedValueOnce(
			Object.assign( new Error( 'Invalid fact' ), {
				method: 'POST',
				path: '/big-sky/example-runs/run_sensitive/answers',
				body: { secret: markers.errorBody },
				status: 422,
				statusCode: 422,
				code: 'invalid_facts',
				data: { status: 422, facts: [ { key: 'audience', reason: 'too_long' } ] },
			} )
		);
		await act( async () => {
			await expect(
				provider.saveAnswers( {
					operationId: 'op-save-fail',
					baseAnswerRevision: 2,
					changes: [ { key: 'audience', op: 'set', value: markers.changeValue } ],
				} )
			).rejects.toMatchObject( { code: 'invalid_facts' } );
		} );

		// Approve with review_token marker.
		mockPost.mockResolvedValueOnce(
			makeSnapshot( {
				...initialSnapshot,
				run_version: 3,
				personalization: 'approved',
				handoff: { url: 'https://talks-preview.wordpress.com/wp-admin/', kind: 'editor' },
			} )
		);
		await act( async () => {
			await provider.approve( {
				operationId: 'op-approve',
				runVersion: 2,
				answerRevision: 1,
				reviewToken: markers.reviewToken,
			} );
		} );

		const dump = JSON.stringify( {
			logstash: ( logToLogstash as Mock ).mock.calls,
			tracks: ( recordTracksEvent as Mock ).mock.calls,
			stats: ( bumpStat as Mock ).mock.calls,
			setupError: mockSetSiteSetupError.mock.calls,
			console: consoleSpies.map( ( spy ) => spy.mock.calls ),
			url: window.location.href,
			replacedUrls: replaceStateSpy.mock.calls.map( ( call ) => call[ 2 ] ),
			localStorage: Object.entries( window.localStorage ),
			sessionStorage: Object.entries( window.sessionStorage ),
		} );

		for ( const marker of Object.values( markers ) ) {
			expect( dump ).not.toContain( marker );
		}

		replaceStateSpy.mockRestore();
		for ( const spy of consoleSpies ) {
			spy.mockRestore();
		}
	} );

	it( 'follows a handoff only to an allowed host', async () => {
		const siteAddress = 'https://custom-site.example.org';

		const refusedUrls = [
			'https://wordpress.com.example.test/',
			'https://notwordpress.com/',
			'https://wordpress.com@example.test/',
			'//example.test/',
			'javascript:alert(1)',
			'http://wordpress.com/',
			'/relative',
			'https://other-site.example.org/wp-admin/',
		];

		for ( const badUrl of refusedUrls ) {
			vi.useFakeTimers();
			const assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
			setUrl( '?example_run=run_handoff' );

			mockGet
				.mockResolvedValueOnce(
					makeSnapshot( {
						run_id: 'run_handoff',
						run_version: 1,
						site: { id: 123, address: siteAddress },
						poll_after_ms: 1000,
					} )
				)
				.mockResolvedValueOnce(
					makeSnapshot( {
						run_id: 'run_handoff',
						run_version: 2,
						site: { id: 123, address: siteAddress },
						personalization: 'approved',
						handoff: { url: badUrl, kind: 'editor' },
					} )
				);

			const view = renderStep();
			await act( async () => {
				await vi.advanceTimersByTimeAsync( 0 );
			} );
			await act( async () => {
				await vi.advanceTimersByTimeAsync( 1000 );
			} );

			expect( assign ).not.toHaveBeenCalled();
			expect( screen.getByText( 'Unable to open destination' ) ).toBeTruthy();
			expect( document.body.textContent ).not.toContain( badUrl );

			view.unmount();
			assign.mockRestore();
			vi.useRealTimers();
			mockGet.mockReset();
		}

		// Allowed hosts: wordpress.com, subdomain of wordpress.com, and run's own site host.
		const allowedUrls = [
			'https://wordpress.com/home/site',
			'https://my-blog.wordpress.com/wp-admin/site-editor.php',
			'https://custom-site.example.org/wp-admin/site-editor.php',
		];

		for ( const goodUrl of allowedUrls ) {
			vi.useFakeTimers();
			const assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
			setUrl( '?example_run=run_good' );

			mockGet
				.mockResolvedValueOnce(
					makeSnapshot( {
						run_id: 'run_good',
						run_version: 1,
						site: { id: 123, address: siteAddress },
						poll_after_ms: 1000,
					} )
				)
				.mockResolvedValueOnce(
					makeSnapshot( {
						run_id: 'run_good',
						run_version: 2,
						site: { id: 123, address: siteAddress },
						personalization: 'approved',
						handoff: { url: goodUrl, kind: 'editor' },
					} )
				);

			const view = renderStep();
			await act( async () => {
				await vi.advanceTimersByTimeAsync( 0 );
			} );
			await act( async () => {
				await vi.advanceTimersByTimeAsync( 1000 );
			} );

			expect( assign ).toHaveBeenCalledTimes( 1 );
			expect( assign ).toHaveBeenCalledWith( new URL( goodUrl ).href );
			expect( navigation.submit ).not.toHaveBeenCalled();

			view.unmount();
			assign.mockRestore();
			vi.useRealTimers();
			mockGet.mockReset();
		}
	} );

	it( 'follows the handoff once', async () => {
		vi.useFakeTimers();
		const assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		setUrl( '?example_run=run_once' );

		const handoff = {
			url: 'https://talks-preview.wordpress.com/wp-admin/site-editor.php',
			kind: 'editor' as const,
		};

		mockGet.mockResolvedValueOnce(
			makeSnapshot( { run_id: 'run_once', run_version: 1, poll_after_ms: 1000 } )
		);

		const view = renderStep();
		await act( async () => {
			await vi.advanceTimersByTimeAsync( 0 );
		} );
		expect( initMock ).toHaveBeenCalledTimes( 1 );
		const provider = initMock.mock.calls[ 0 ][ 0 ].exampleRun as ExampleRunProvider;

		// Three snapshots with the same handoff cause exactly one navigation.
		for ( const version of [ 2, 3, 4 ] ) {
			mockPost.mockResolvedValueOnce(
				makeSnapshot( {
					run_id: 'run_once',
					run_version: version,
					personalization: 'approved',
					handoff,
				} )
			);
			await act( async () => {
				await provider.approve( {
					operationId: `op-approve-${ version }`,
					runVersion: version - 1,
					answerRevision: 1,
					reviewToken: 'tok',
				} );
			} );
		}

		expect( assign ).toHaveBeenCalledTimes( 1 );
		expect( assign ).toHaveBeenCalledWith( handoff.url );
		expect( navigation.submit ).not.toHaveBeenCalled();
		view.unmount();

		// A page that loads an already closed run does not navigate by itself and shows a link.
		assign.mockClear();
		mockGet.mockReset();
		mockGet.mockResolvedValueOnce(
			makeSnapshot( {
				run_id: 'run_closed',
				run_version: 9,
				personalization: 'approved',
				handoff,
			} )
		);
		setUrl( '?example_run=run_closed' );

		renderStep();
		await act( async () => {
			await vi.advanceTimersByTimeAsync( 0 );
		} );

		expect( assign ).not.toHaveBeenCalled();
		const link = screen.getByRole( 'link', { name: 'Open your site' } );
		expect( link.getAttribute( 'href' ) ).toBe( handoff.url );
	} );

	it( 'renders the ordinary step while the flag is off', async () => {
		mockFlags = new Set( [ 'site-spec' ] );

		const pairs: Array< [ string, string ] > = [
			[ '', '?starter=talks-test' ],
			[ '', '?example_run=run_1' ],
			[ '?spec_id=spec_1', '?spec_id=spec_1&starter=talks-test' ],
			[
				'?build_wow=1&siteSlug=example.wordpress.com',
				'?build_wow=1&siteSlug=example.wordpress.com&starter=talks-test',
			],
			[
				'?blueprint_archive_import=1&blueprint_slug=961',
				'?blueprint_archive_import=1&blueprint_slug=961&example_run=run_1',
			],
		];

		for ( const [ baselineSearch, exampleSearch ] of pairs ) {
			initMock.mockClear();
			setUrl( baselineSearch );
			const baselineView = renderStep();
			await waitFor( () => expect( initMock ).toHaveBeenCalledTimes( 1 ) );
			const baselineConfig = { ...initMock.mock.calls[ 0 ][ 0 ], container: undefined };
			baselineView.unmount();

			initMock.mockClear();
			mockGet.mockClear();
			mockPost.mockClear();
			setUrl( exampleSearch );
			const exampleView = renderStep();
			await waitFor( () => expect( initMock ).toHaveBeenCalledTimes( 1 ) );
			const exampleConfig = { ...initMock.mock.calls[ 0 ][ 0 ], container: undefined };

			expect( exampleConfig.exampleRun ).toBeUndefined();
			expect( exampleConfig.buildSiteUrl ).toBe( baselineConfig.buildSiteUrl );
			expect( exampleConfig.blueprintId ).toBe( baselineConfig.blueprintId );
			expect( Boolean( exampleConfig.onSpecConfirm ) ).toBe(
				Boolean( baselineConfig.onSpecConfirm )
			);
			expect(
				mockGet.mock.calls.some( ( [ req ] ) =>
					String( req?.path ).includes( '/big-sky/example-runs' )
				)
			).toBe( false );
			expect(
				mockPost.mock.calls.some( ( [ req ] ) =>
					String( req?.path ).includes( '/big-sky/example-runs' )
				)
			).toBe( false );
			exampleView.unmount();
		}
	} );
} );
