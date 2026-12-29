import { recordTracksEvent } from '@automattic/calypso-analytics';
import { select } from '@wordpress/data';
import { type MockedFunction, vi } from 'vitest';
import { getActiveSessionId } from '../agent-session';
import { setHostIsA11n } from '../host-is-a11n';
import { isReaderChatHost } from '../is-reader-chat-agent';
import { setLoadedProviderIds } from '../loaded-provider-ids';
import { setResolvedAgentId } from '../resolved-agent-id';
import {
	getBigSkyTracksData,
	getWpAdminRouteTracksProps,
	recordAgentsManagerTracksEvent,
	recordBigSkyTracksEvent,
} from '../tracks';

vi.mock( '@automattic/calypso-analytics', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '@wordpress/data', () => ( { select: vi.fn( () => ( {} ) ) } ) );
vi.mock( '../agent-session', () => ( { getActiveSessionId: vi.fn( () => 'session-xyz' ) } ) );
vi.mock( '../is-reader-chat-agent', async () => {
	const actual =
		await vi.importActual< typeof import( '../is-reader-chat-agent' ) >(
			'../is-reader-chat-agent'
		);
	return { ...actual, isReaderChatHost: vi.fn( () => false ) };
} );

const mockRecordTracksEvent = recordTracksEvent as MockedFunction< typeof recordTracksEvent >;
const mockIsReaderChatHost = isReaderChatHost as MockedFunction< typeof isReaderChatHost >;
const mockSelect = select as MockedFunction< typeof select >;
const mockGetActiveSessionId = getActiveSessionId as MockedFunction< typeof getActiveSessionId >;

function lastEventProps(): Record< string, unknown > {
	const call = mockRecordTracksEvent.mock.calls.at( -1 );
	return ( call?.[ 1 ] ?? {} ) as Record< string, unknown >;
}

/** The Big Sky event records first; a mirrored Agents Manager event follows it. */
function bigSkyProps(): Record< string, unknown > {
	return ( mockRecordTracksEvent.mock.calls[ 0 ]?.[ 1 ] ?? {} ) as Record< string, unknown >;
}

function recordedEventNames(): string[] {
	return mockRecordTracksEvent.mock.calls.map( ( [ eventName ] ) => eventName );
}

describe( 'tracks wrappers', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		// clearAllMocks keeps implementations, so restore any per-test override.
		mockSelect.mockImplementation( () => ( {} ) as ReturnType< typeof select > );
		mockIsReaderChatHost.mockReturnValue( false );
		setResolvedAgentId( undefined );
		( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = { isDevMode: true };
	} );

	afterEach( () => {
		setResolvedAgentId( undefined );
		delete ( globalThis as { agentsManagerData?: unknown } ).agentsManagerData;
		delete ( window as Window ).bigSkyInitialState;
	} );

	describe( 'recordBigSkyTracksEvent', () => {
		it( 'falls back to honest defaults when bigSkyInitialState is absent', () => {
			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message', {
				message_length: 5,
			} );

			const [ eventName ] = mockRecordTracksEvent.mock.calls[ 0 ];
			expect( eventName ).toBe( 'jetpack_big_sky_chat_input_send_message' );

			const props = bigSkyProps();
			expect( props ).toMatchObject( {
				message_length: 5,
				is_test: true,
				sessionid: 'session-xyz',
				session_type: 'unknown',
				phase: 'editor',
				big_sky_version: '0',
				screen: 'site-editor',
				post_type: '',
				is_home_page: false,
			} );
		} );

		it( 'sources session_type, screen, and big_sky_version from bigSkyInitialState', () => {
			( window as Window ).bigSkyInitialState = {
				bigSkyVersion: '7',
				isFreeTrial: '',
				currentScreen: { screen: 'dashboard' },
			};

			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' );

			expect( bigSkyProps() ).toMatchObject( {
				session_type: 'paid-user-session',
				screen: 'dashboard',
				big_sky_version: '7',
			} );
		} );

		it( 'lets caller props win on collision', () => {
			recordBigSkyTracksEvent( 'jetpack_big_sky_x', { sessionid: 'override' } );
			expect( bigSkyProps().sessionid ).toBe( 'override' );
		} );

		it( 'no-ops when the resolved agent id is a reader-chat agent', () => {
			setResolvedAgentId( 'reader-chat' );
			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' );
			expect( mockRecordTracksEvent ).not.toHaveBeenCalled();
		} );

		it( 'fires when the resolved agent id is a non-reader agent', () => {
			setResolvedAgentId( 'big-sky' );
			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' );
			expect( recordedEventNames() ).toContain( 'jetpack_big_sky_chat_input_send_message' );
		} );

		it( 'fires when the resolved agent id is unset', () => {
			setResolvedAgentId( undefined );
			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' );
			expect( recordedEventNames() ).toContain( 'jetpack_big_sky_chat_input_send_message' );
		} );

		it( 'adds the canonical server-provided blog ID', () => {
			( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
				isDevMode: false,
				site: { ID: 12345 },
			};

			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' );

			expect( bigSkyProps().blog_id ).toBe( 12345 );
		} );

		it( 'duplicates the session ID into the standard ai_session_id', () => {
			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' );

			expect( bigSkyProps() ).toMatchObject( {
				sessionid: 'session-xyz',
				ai_session_id: 'session-xyz',
			} );
		} );

		it( 'omits ai_session_id while no session exists yet', () => {
			mockGetActiveSessionId.mockReturnValueOnce( '' );

			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' );

			const props = bigSkyProps();
			expect( props.sessionid ).toBe( '' );
			expect( props ).not.toHaveProperty( 'ai_session_id' );
		} );

		it( 'mirrors a caller-overridden sessionid into ai_session_id', () => {
			recordBigSkyTracksEvent( 'jetpack_big_sky_x', { sessionid: 'override' } );

			expect( bigSkyProps() ).toMatchObject( {
				sessionid: 'override',
				ai_session_id: 'override',
			} );
		} );

		it( 'omits ai_session_id when a caller overrides sessionid to empty', () => {
			recordBigSkyTracksEvent( 'jetpack_big_sky_x', { sessionid: '' } );

			expect( bigSkyProps() ).not.toHaveProperty( 'ai_session_id' );
		} );

		it( 'lets a caller-supplied ai_session_id win over the mirror', () => {
			recordBigSkyTracksEvent( 'jetpack_big_sky_x', { ai_session_id: 'custom' } );

			expect( bigSkyProps() ).toMatchObject( {
				sessionid: 'session-xyz',
				ai_session_id: 'custom',
			} );
		} );

		it( 'labels editor-hosted parity events with the block_editor surface', () => {
			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' );

			expect( bigSkyProps().surface ).toBe( 'block_editor' );
		} );

		it( 'omits surface when the editor store is not registered', () => {
			mockSelect.mockImplementation(
				( store ) =>
					( store === 'core/editor' ? undefined : {} ) as unknown as ReturnType< typeof select >
			);

			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' );

			expect( bigSkyProps() ).not.toHaveProperty( 'surface' );
		} );

		it( 'omits blog_id when the server payload has no valid site ID', () => {
			( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
				isDevMode: false,
				site: { ID: 0 },
			};

			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' );

			expect( bigSkyProps() ).not.toHaveProperty( 'blog_id' );
		} );
	} );

	describe( 'Agents Manager mirror of Big Sky events', () => {
		it( 'sends the caller props with the shared base props, not the Big Sky ones', () => {
			recordBigSkyTracksEvent( 'jetpack_big_sky_response_action_thumbs_up', {
				message_id: 'message-1',
			} );

			const props = lastEventProps();
			expect( props ).toMatchObject( {
				message_id: 'message-1',
				ai_session_id: 'session-xyz',
				tab_id: 'fake-uuid',
				agent_name: 'dolly',
				provider_ids: 'none',
				surface: 'editor',
				is_test: true,
			} );
			expect( props ).not.toHaveProperty( 'sessionid' );
			expect( props ).not.toHaveProperty( 'big_sky_version' );
		} );

		it.each( [
			'chat_input_send_message',
			'chat_suggestions_rendered',
			'chat_suggestion_click',
			'chat_response_rendered',
			'chat_response_action',
			'response_action_thumbs_up',
			'response_action_thumbs_down',
		] )( 'mirrors the %s chat and feedback event', ( suffix ) => {
			recordBigSkyTracksEvent( `jetpack_big_sky_${ suffix }` );

			expect( recordedEventNames() ).toEqual( [
				`jetpack_big_sky_${ suffix }`,
				`calypso_agents_manager_${ suffix }`,
			] );
		} );

		it.each( [ 'ai_chat_docked', 'file_upload_success', 'ai_chat_more_options_click', 'x' ] )(
			'keeps %s Big Sky-only',
			( suffix ) => {
				recordBigSkyTracksEvent( `jetpack_big_sky_${ suffix }` );

				expect( recordedEventNames() ).toEqual( [ `jetpack_big_sky_${ suffix }` ] );
			}
		);
	} );

	describe( 'turn id', () => {
		beforeEach( () => {
			sessionStorage.setItem( 'agents-manager-turn-id', 'turn-1' );
		} );

		afterEach( () => {
			sessionStorage.removeItem( 'agents-manager-turn-id' );
		} );

		it.each( [
			'ability_completed',
			'chat_response_completed',
			'chat_response_stopped',
			'chat_error',
			'interactive_ui_rendered',
			'interactive_ui_action',
			'interactive_ui_error',
		] )( 'puts the turn on %s', ( suffix ) => {
			recordAgentsManagerTracksEvent( `calypso_agents_manager_${ suffix }` );
			expect( lastEventProps().turn_id ).toBe( 'turn-1' );
		} );

		it( 'puts the turn on the unified send, not on the Big Sky one', () => {
			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' );

			const [ bigSky, unified ] = mockRecordTracksEvent.mock.calls.map( ( [ , props ] ) => props );
			expect( bigSky ).not.toHaveProperty( 'turn_id' );
			expect( unified.turn_id ).toBe( 'turn-1' );
		} );

		it( 'keeps it off events that are not part of a turn', () => {
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_chat_minimize' );
			expect( lastEventProps() ).not.toHaveProperty( 'turn_id' );
		} );
	} );

	describe( 'recordAgentsManagerTracksEvent', () => {
		it( 'injects the shared base-prop set', () => {
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_chat_minimize' );

			const [ eventName ] = mockRecordTracksEvent.mock.calls[ 0 ];
			expect( eventName ).toBe( 'calypso_agents_manager_chat_minimize' );

			const props = lastEventProps();
			expect( props ).toMatchObject( {
				ai_session_id: 'session-xyz',
				agent_name: 'dolly',
				agent_manager_version: 'none',
				provider_ids: 'none',
				surface: 'editor',
				is_test: true,
				is_a11n: 'none',
			} );
		} );

		it( 'sends the resolved agent id as agent_name when one is set', () => {
			setResolvedAgentId( 'custom-agent' );
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_chat_minimize' );
			expect( lastEventProps().agent_name ).toBe( 'custom-agent' );
		} );

		it( 'falls back to the Dolly agent id while no agent is resolved', () => {
			setResolvedAgentId( undefined );
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_chat_minimize' );
			expect( lastEventProps().agent_name ).toBe( 'dolly' );
		} );

		it( 'uses the reader-chat surface token off the editor', () => {
			mockIsReaderChatHost.mockReturnValue( true );
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );
			expect( lastEventProps().surface ).toBe( 'reader-chat' );
		} );

		describe( 'surface and screen off the editor', () => {
			beforeEach( () => {
				mockSelect.mockImplementation(
					( store ) =>
						( store === 'core/editor' ? undefined : {} ) as unknown as ReturnType< typeof select >
				);
			} );

			afterEach( () => {
				delete ( window as { pagenow?: string } ).pagenow;
			} );

			it( 'reports wp-admin when a host payload was injected', () => {
				( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
					sectionName: 'wp-admin',
				};

				recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );

				expect( lastEventProps().surface ).toBe( 'wp-admin' );
			} );

			it( 'reports calypso when no host payload was injected', () => {
				delete ( globalThis as { agentsManagerData?: unknown } ).agentsManagerData;

				recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );

				expect( lastEventProps().surface ).toBe( 'calypso' );
			} );

			it( 'adds the wp-admin screen from pagenow', () => {
				( window as { pagenow?: string } ).pagenow = 'woocommerce_page_wc-admin';

				recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );

				expect( lastEventProps() ).toMatchObject( {
					surface: 'wp-admin',
					screen: 'woocommerce_page_wc-admin',
				} );
			} );

			it( 'omits screen where WordPress sets no pagenow', () => {
				recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );

				expect( lastEventProps() ).not.toHaveProperty( 'screen' );
			} );
		} );

		it( 'adds the canonical server-provided blog ID when available', () => {
			( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
				isDevMode: false,
				site: { ID: 12345 },
			};

			recordAgentsManagerTracksEvent( 'calypso_agents_manager_chat_minimize' );

			expect( lastEventProps().blog_id ).toBe( 12345 );
		} );

		it( 'omits blog_id when the server payload has no valid site ID', () => {
			( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
				isDevMode: false,
				site: { ID: 0 },
			};

			recordAgentsManagerTracksEvent( 'calypso_agents_manager_chat_minimize' );

			expect( lastEventProps() ).not.toHaveProperty( 'blog_id' );
		} );

		it( 'fires even when the resolved agent id is a reader-chat agent', () => {
			setResolvedAgentId( 'reader-chat' );
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_chat_minimize' );
			expect( mockRecordTracksEvent ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	describe( 'provider_ids', () => {
		const recorders = [
			[ 'Big Sky', () => recordBigSkyTracksEvent( 'jetpack_big_sky_x' ) ],
			[ 'Agents Manager', () => recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' ) ],
		] as const;

		afterEach( () => {
			setLoadedProviderIds( undefined );
		} );

		it.each( recorders )(
			'%s recorder joins the loaded provider ids, sorted for stable grouping',
			( _name, recordEvent ) => {
				setLoadedProviderIds( [ 'woocommerce-ai', 'jetpack-ai' ] );

				recordEvent();

				expect( lastEventProps().provider_ids ).toBe( 'jetpack-ai,woocommerce-ai' );
			}
		);

		it.each( recorders )(
			'%s recorder sends none when the providers loaded with no external entries',
			( _name, recordEvent ) => {
				setLoadedProviderIds( [] );

				recordEvent();

				expect( lastEventProps().provider_ids ).toBe( 'none' );
			}
		);

		it.each( recorders )(
			'%s recorder sends none until the providers load',
			( _name, recordEvent ) => {
				recordEvent();

				expect( lastEventProps().provider_ids ).toBe( 'none' );
			}
		);
	} );

	describe( 'agent_manager_version', () => {
		afterEach( () => {
			delete window.COMMIT_SHA;
		} );

		it( 'sends the Jetpack-injected build version when present', () => {
			( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
				isDevMode: true,
				version: 'gutenberg:abc123',
			};

			recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );

			expect( lastEventProps().agent_manager_version ).toBe( 'gutenberg:abc123' );
		} );

		it( 'falls back to the Calypso commit on Calypso-rendered pages', () => {
			window.COMMIT_SHA = 'deadbeef';

			recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );

			expect( lastEventProps().agent_manager_version ).toBe( 'calypso:deadbeef' );
		} );

		it( 'prefers the injected version over the Calypso commit', () => {
			( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
				isDevMode: true,
				version: 'wp-admin:abc123',
			};
			window.COMMIT_SHA = 'deadbeef';

			recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );

			expect( lastEventProps().agent_manager_version ).toBe( 'wp-admin:abc123' );
		} );

		it( "normalizes the dev server's '(unknown)' commit to calypso:dev", () => {
			window.COMMIT_SHA = '(unknown)';

			recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );

			expect( lastEventProps().agent_manager_version ).toBe( 'calypso:dev' );
		} );

		it( 'sends none when neither source is available', () => {
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );

			expect( lastEventProps().agent_manager_version ).toBe( 'none' );
		} );
	} );

	describe( 'entry-point events', () => {
		it( 'lets a caller-supplied surface override the base value', () => {
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_ai_chat_clicked', {
				surface: 'editor_toolbar',
				section: 'gutenberg',
				action: 'open',
			} );

			const [ eventName ] = mockRecordTracksEvent.mock.calls[ 0 ];
			expect( eventName ).toBe( 'calypso_agents_manager_ai_chat_clicked' );

			expect( lastEventProps() ).toMatchObject( {
				section: 'gutenberg',
				action: 'open',
				ai_session_id: 'session-xyz',
				agent_name: 'dolly',
				surface: 'editor_toolbar',
				is_test: true,
			} );
		} );
	} );

	describe( 'is_a11n', () => {
		const recorders = [
			[ 'Big Sky', () => recordBigSkyTracksEvent( 'jetpack_big_sky_x' ) ],
			[ 'Agents Manager', () => recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' ) ],
		] as const;

		afterEach( () => {
			setHostIsA11n( undefined );
		} );

		it.each( recorders )(
			'%s recorder injects true when the server identifies Automattician traffic',
			( _name, recordEvent ) => {
				( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
					isDevMode: true,
					isA11n: true,
				};

				recordEvent();

				expect( lastEventProps().is_a11n ).toBe( true );
			}
		);

		it.each( recorders )(
			'%s recorder injects false when the server identifies non-Automattician traffic',
			( _name, recordEvent ) => {
				( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
					isDevMode: false,
					isA11n: false,
				};

				recordEvent();

				expect( lastEventProps().is_a11n ).toBe( false );
			}
		);

		it.each( recorders )(
			'%s recorder uses the host value when the payload has no identity signal',
			( _name, recordEvent ) => {
				// Calypso's plugin pages create a payload that only has `agentProviders`.
				( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
					agentProviders: [],
				};
				setHostIsA11n( true );

				recordEvent();

				expect( lastEventProps().is_a11n ).toBe( true );
			}
		);

		it( 'prefers the server value over the host value', () => {
			( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = { isA11n: true };
			setHostIsA11n( false );

			recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );

			expect( lastEventProps().is_a11n ).toBe( true );
		} );

		it( 'stays off Big Sky events when neither value is known', () => {
			recordBigSkyTracksEvent( 'jetpack_big_sky_x' );

			expect( lastEventProps() ).not.toHaveProperty( 'is_a11n' );
		} );
	} );

	describe( "the site's tracking opt-in", () => {
		it( 'records nothing from either family when the host says tracking is off', () => {
			( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
				isDevMode: true,
				isTrackingAllowed: false,
			};

			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' );
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_chat_opened' );

			expect( mockRecordTracksEvent ).not.toHaveBeenCalled();
		} );

		it( 'records as before when the host says nothing', () => {
			recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' );
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_chat_opened' );

			expect( recordedEventNames() ).toEqual( [
				'jetpack_big_sky_chat_input_send_message',
				'calypso_agents_manager_chat_input_send_message',
				'calypso_agents_manager_chat_opened',
			] );
		} );
	} );

	describe( 'is_test (getIsTest)', () => {
		it( 'is true when agentsManagerData asserts dev mode', () => {
			( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = { isDevMode: true };
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );
			expect( lastEventProps().is_test ).toBe( true );
		} );

		it( 'falls through to bigSkyInitialState when agentsManagerData omits isDevMode', () => {
			( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {};
			( window as Window ).bigSkyInitialState = { isDevMode: '1' };
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );
			expect( lastEventProps().is_test ).toBe( true );
		} );

		it( 'is false when neither source asserts dev mode', () => {
			( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {};
			recordAgentsManagerTracksEvent( 'calypso_agents_manager_x' );
			expect( lastEventProps().is_test ).toBe( false );
		} );
	} );

	describe( 'getBigSkyPageProps resilience', () => {
		it( 'does not throw and emits neutral page props when select throws', () => {
			mockSelect.mockImplementation( () => {
				throw new Error( 'store not registered' );
			} );

			expect( () =>
				recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' )
			).not.toThrow();
			expect( recordedEventNames() ).toContain( 'jetpack_big_sky_chat_input_send_message' );
			expect( bigSkyProps() ).toMatchObject( { post_type: '', is_home_page: false } );
			expect( bigSkyProps() ).not.toHaveProperty( 'surface' );

			mockSelect.mockImplementation( () => ( {} ) as ReturnType< typeof select > );
		} );

		it( 'keeps surface when a later selector throws after the editor store resolved', () => {
			mockSelect.mockImplementation( ( store ) => {
				if ( store === 'core/editor' ) {
					return {} as ReturnType< typeof select >;
				}
				throw new Error( 'core-data selector failed' );
			} );

			expect( () =>
				recordBigSkyTracksEvent( 'jetpack_big_sky_chat_input_send_message' )
			).not.toThrow();
			expect( bigSkyProps() ).toMatchObject( {
				surface: 'block_editor',
				post_type: '',
				is_home_page: false,
			} );

			mockSelect.mockImplementation( () => ( {} ) as ReturnType< typeof select > );
		} );
	} );
} );

describe( 'getBigSkyTracksData', () => {
	function setState( state: Window[ 'bigSkyInitialState' ] ): void {
		( window as Window ).bigSkyInitialState = state;
	}

	afterEach( () => {
		delete ( window as Window ).bigSkyInitialState;
	} );

	it( 'returns all fallbacks when the blob is absent', () => {
		expect( getBigSkyTracksData() ).toEqual( {
			bigSkyVersion: '0',
			sessionType: 'unknown',
			screen: 'site-editor',
			isDevMode: false,
		} );
	} );

	it( 'maps the present blob to resolved values', () => {
		setState( {
			bigSkyVersion: '7',
			isFreeTrial: '1',
			isDevMode: '1',
			currentScreen: { screen: 'dashboard' },
		} );

		expect( getBigSkyTracksData() ).toEqual( {
			bigSkyVersion: '7',
			sessionType: 'free-trial-session',
			screen: 'dashboard',
			isDevMode: true,
		} );
	} );

	it( 'reports a paid session when isFreeTrial is the empty string', () => {
		setState( { isFreeTrial: '' } );
		expect( getBigSkyTracksData().sessionType ).toBe( 'paid-user-session' );
	} );

	it( 'reports a paid session when isFreeTrial is missing from a present blob', () => {
		setState( { bigSkyVersion: '7' } );
		expect( getBigSkyTracksData().sessionType ).toBe( 'paid-user-session' );
	} );

	it( 'falls back to per-field defaults for a partial blob', () => {
		setState( { isFreeTrial: '1' } );
		expect( getBigSkyTracksData() ).toEqual( {
			bigSkyVersion: '0',
			sessionType: 'free-trial-session',
			screen: 'site-editor',
			isDevMode: false,
		} );
	} );
} );

describe( 'getWpAdminRouteTracksProps', () => {
	it( 'returns the pathname with the page and post_type query args', () => {
		expect(
			getWpAdminRouteTracksProps( '/wp-admin/edit.php?post_type=shop_order&page=wc-orders' )
		).toEqual( { path: '/wp-admin/edit.php', page: 'wc-orders', postType: 'shop_order' } );
	} );

	it( 'resolves a relative href against the current origin', () => {
		expect( getWpAdminRouteTracksProps( 'plugins.php' ).path ).toBe( '/plugins.php' );
	} );

	it( 'never returns other query values', () => {
		const props = getWpAdminRouteTracksProps( '/wp-admin/edit.php?s=secret&post=42' );
		expect( props ).toEqual( { path: '/wp-admin/edit.php', page: '', postType: '' } );
		expect( JSON.stringify( props ) ).not.toContain( 'secret' );
	} );

	it( 'returns empty props for an unparsable href', () => {
		expect( getWpAdminRouteTracksProps( 'http://[bad' ) ).toEqual( {
			path: '',
			page: '',
			postType: '',
		} );
	} );
} );
