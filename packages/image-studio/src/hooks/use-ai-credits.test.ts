/**
 * Tests for useAiCredits and its reader of the `ai_credits` snapshot that
 * WordPress.com sends for sites on AI credits.
 */
import { parseLiveCreditsStatus } from '@automattic/agents-manager';
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { act, renderHook, waitFor } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { ImageStudioMode } from '../types';
import { getSessionId } from '../utils/session';
import {
	trackImageStudioCreditsMeterOpened,
	trackImageStudioUpgradeNoticeShown,
	trackImageStudioUpgradeNoticeClick,
} from '../utils/tracking';
import { getSiteCreditsLevel, useAiCredits } from './use-ai-credits';
import type { AuthProvider, TaskUpdate } from '@automattic/agenttic-client';

const mockUseLocale = vi.hoisted( () => vi.fn( () => 'en' ) );
vi.mock( '@automattic/i18n-utils', () => ( { useLocale: mockUseLocale } ) );
vi.mock( '@wordpress/i18n', async () => ( {
	__: ( str: string ) => str,
	_n: ( single: string, plural: string, count: number ) => ( count === 1 ? single : plural ),
	sprintf: ( await vi.importActual< typeof import( '@wordpress/i18n' ) >( '@wordpress/i18n' ) )
		.sprintf,
} ) );

// The package root loads the whole chat; its credits helpers are all this hook uses.
vi.mock( '@automattic/agents-manager', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/agents-manager/src/utils/credits' ) >(
		'@automattic/agents-manager/src/utils/credits'
	) ),
	...( await vi.importActual<
		typeof import( '@automattic/agents-manager/src/utils/live-credits' )
	>( '@automattic/agents-manager/src/utils/live-credits' ) ),
	...( await vi.importActual<
		typeof import( '@automattic/agents-manager/src/utils/credits-access' )
	>( '@automattic/agents-manager/src/utils/credits-access' ) ),
	...( await vi.importActual<
		typeof import( '@automattic/agents-manager/src/utils/credits-added' )
	>( '@automattic/agents-manager/src/utils/credits-added' ) ),
} ) );

vi.mock( '../utils/tracking', async () => ( {
	getImageStudioBlogId: (
		await vi.importActual< typeof import( '../utils/tracking' ) >( '../utils/tracking' )
	).getImageStudioBlogId,
	getImageStudioSiteType: (
		await vi.importActual< typeof import( '../utils/tracking' ) >( '../utils/tracking' )
	).getImageStudioSiteType,
	getImageStudioIsMetered: (
		await vi.importActual< typeof import( '../utils/tracking' ) >( '../utils/tracking' )
	).getImageStudioIsMetered,
	trackImageStudioCreditsMeterOpened: vi.fn(),
	trackImageStudioUpgradeNoticeShown: vi.fn(),
	trackImageStudioUpgradeNoticeClick: vi.fn(),
} ) );

vi.mock( '../utils/session', () => ( { getSessionId: vi.fn() } ) );

const BLOG_ID = 123;
/** The session Image Studio's events send as `ai_session_id`. */
const SESSION_ID = 'image-studio-session';
const NOTHING = { notice: undefined, isLimitReached: false, isLoading: false };

const planSnapshot = ( remaining: number, overrides: Record< string, unknown > = {} ) => ( {
	schema_version: 1,
	policy_id: 'wpcom-site-plan-period-v1',
	cost_version: 'provider-cost-v1',
	accounting_mode: 'provider_cost',
	reason: 'wpcom_site_plan',
	eligible: true,
	preview: true,
	enforcement: 'site_allowance',
	blog_id: BLOG_ID,
	plan_tier: 'premium',
	credits_limit: 40_000,
	credits_used: 40_000 - remaining,
	credits_remaining: remaining,
	exhausted: remaining === 0,
	blocked: false,
	resets_at: '2026-11-01T00:00:00Z',
	...overrides,
} );

/** A Business site's balance, with packs on top of its plan credits. */
const withPacks = ( planRemaining: number, packsRemaining: number ) =>
	planSnapshot( planRemaining, {
		plan_tier: 'business',
		credits_available: planRemaining + packsRemaining,
		exhausted: planRemaining + packsRemaining === 0,
		top_up_credits_purchased: 100_000,
		top_up_credits_used: 100_000 - packsRemaining,
		top_up_credits_remaining: packsRemaining,
	} );

/** The flags WordPress.com sends with the balance for the person who bought the plan. */
const PLAN_BUYER = { can_buy_credits: true, can_upgrade: true };
const SECOND_ADMIN = { can_buy_credits: true, can_upgrade: false };
const EDITOR = { can_buy_credits: false, can_upgrade: false };

const UPGRADE_URL =
	'https://wordpress.com/plans/123?source=wp_ai_credits&ai_session_id=image-studio-session';
const ADD_CREDITS_URL =
	'https://wordpress.com/checkout/123/ai-credits-lifetime:-q-100000?source=wp_ai_credits&ai_session_id=image-studio-session&redirect_to=https%3A%2F%2Fwordpress.com%2Fhome%2F123%3Fai-open%3Dtrue&cancel_to=https%3A%2F%2Fwordpress.com%2Fhome%2F123%3Fai-open%3Dtrue';
/** The purchase link; the meter and the notice each add a click handler that records the click. */
const upgradeButton = {
	label: 'Upgrade',
	href: UPGRADE_URL,
	target: '_blank',
	rel: 'noopener noreferrer',
};
const upgradeAction = { ...upgradeButton, onClick: expect.any( Function ) };
const addCreditsButton = { ...upgradeButton, label: 'Add credits', href: ADD_CREDITS_URL };
const addCreditsAction = { ...addCreditsButton, onClick: expect.any( Function ) };

/** The credit details sent with the notice events, so they join the Agent's credits events. */
const noticeCredits = ( state: 'low' | 'zero', creditsLeft: number ) => ( {
	meter: 'site_credits',
	state,
	planTier: 'premium',
	creditsLeft,
	topUpCreditsLeft: 'none',
	ctaType: 'upgrade',
	ref: 'wp_ai_credits',
} );
/** The balance details sent when the credits meter's popover opens. */
const meterDetails = ( state: 'ok' | 'low' | 'zero', creditsLeft: number ) => ( {
	meter: 'site_credits',
	state,
	planTier: 'premium',
	creditsLeft,
	topUpCreditsLeft: 'none',
} );
const meterAt = ( percent: number, isOpen = false ) => ( {
	status: expect.objectContaining( { plan: 'paid', percent } ),
	action: upgradeAction,
	secondaryAction: addCreditsAction,
	isOpen,
	onToggle: expect.any( Function ),
} );

describe( 'getSiteCreditsLevel', () => {
	it.each( [
		{ name: 'low below a quarter of the allowance', remaining: 2_499, level: 'low' },
		{ name: 'nothing from a quarter of the allowance', remaining: 2_500, level: null },
	] )( '$name', ( { remaining, level } ) => {
		const status = parseLiveCreditsStatus(
			planSnapshot( remaining, { credits_limit: 10_000, credits_used: 10_000 - remaining } ),
			BLOG_ID,
			'en'
		);
		expect( status?.plan === 'paid' && getSiteCreditsLevel( status ) ).toBe( level );
	} );
} );

describe( 'useAiCredits', () => {
	const authProvider: AuthProvider = async () => ( { Authorization: 'Bearer token' } );
	let fetchMock: Mock;

	const respondWith = ( body: unknown, ok = true ) =>
		fetchMock.mockResolvedValue( { ok, json: async () => body } );

	/** Holds the next credits request open; call the result to answer it. */
	const deferFetch = () => {
		let resolve: ( value: unknown ) => void = () => {};
		fetchMock.mockReturnValueOnce(
			new Promise( ( settle ) => {
				resolve = settle;
			} )
		);
		return ( body: unknown, ok = true ) => resolve( { ok, json: async () => body } );
	};

	/** Holds the next credits request open until it is aborted, which rejects it as fetch does. */
	const fetchUntilAborted = () =>
		fetchMock.mockImplementationOnce(
			( _url: string, { signal }: RequestInit ) =>
				new Promise( ( _resolve, reject ) => {
					signal?.addEventListener( 'abort', () =>
						reject( new DOMException( 'The operation was aborted.', 'AbortError' ) )
					);
				} )
		);

	const signalOf = ( request: number ): AbortSignal => fetchMock.mock.calls[ request ][ 1 ].signal;

	const renderCredits = (
		mode = ImageStudioMode.Generate,
		auth: AuthProvider | undefined = authProvider
	) =>
		renderHook(
			( props: { mode: ImageStudioMode; authProvider?: AuthProvider } ) => useAiCredits( props ),
			{ initialProps: { mode, authProvider: auth } }
		);

	/** The hook's state without its callbacks, for whole-state assertions. */
	const stateOf = ( result: { current: ReturnType< typeof useAiCredits > } ) => {
		const { onTaskUpdate, beforeSubmit, ...state } = result.current;
		return state;
	};

	const finalUpdate = ( aiCredits: unknown ) =>
		( {
			id: 'task',
			final: true,
			status: { state: 'completed' },
			text: '',
			aiCredits,
		} ) as TaskUpdate;

	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( getSessionId ).mockReturnValue( SESSION_ID );
		mockUseLocale.mockReturnValue( 'en' );
		fetchMock = vi.fn();
		window.fetch = fetchMock;
		window.imageStudioData = { blogId: BLOG_ID, siteType: 'simple' };
	} );

	afterEach( () => {
		vi.useRealTimers();
		delete window.imageStudioData;
	} );

	it( 'waits for the agent credentials, then asks WordPress.com for the site balance', async () => {
		respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );

		const { result, rerender } = renderCredits( ImageStudioMode.Generate, undefined );
		expect( fetchMock ).not.toHaveBeenCalled();
		expect( stateOf( result ) ).toEqual( { ...NOTHING, isLoading: true } );

		rerender( { mode: ImageStudioMode.Generate, authProvider } );

		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );
		expect( fetchMock ).toHaveBeenCalledWith(
			'https://public-api.wordpress.com/wpcom/v2/sites/123/ai/credits',
			expect.objectContaining( { headers: { Authorization: 'Bearer token' } } )
		);
		// Above the low threshold only the meter shows, as in the Agent's chat.
		expect( stateOf( result ) ).toEqual( { ...NOTHING, meter: meterAt( 75 ) } );
	} );

	it( 'shows a persistent notice at zero, and Send opens the meter’s details instead', async () => {
		respondWith( { ai_credits: planSnapshot( 0 ), ...PLAN_BUYER } );

		const { result } = renderCredits( ImageStudioMode.Edit );

		await waitFor( () =>
			expect( stateOf( result ) ).toEqual( {
				notice: {
					icon: false,
					message: 'You’ve used all your site credits.',
					dismissible: false,
					onDismiss: expect.any( Function ),
					action: upgradeAction,
					secondaryAction: addCreditsAction,
				},
				isLimitReached: true,
				isLoading: false,
				meter: meterAt( 0 ),
			} )
		);
		expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
			mode: ImageStudioMode.Edit,
			trigger: 'open',
			...noticeCredits( 'zero', 0 ),
		} );

		result.current.notice?.action?.onClick?.();
		expect( trackImageStudioUpgradeNoticeClick ).toHaveBeenCalledWith( {
			mode: ImageStudioMode.Edit,
			trigger: 'open',
			ctaPosition: 'primary',
			...noticeCredits( 'zero', 0 ),
		} );
		result.current.notice?.secondaryAction?.onClick?.();
		expect( trackImageStudioUpgradeNoticeClick ).toHaveBeenLastCalledWith( {
			mode: ImageStudioMode.Edit,
			trigger: 'open',
			ctaPosition: 'secondary',
			...noticeCredits( 'zero', 0 ),
			ctaType: 'top_up',
		} );

		let canSubmit = true;
		act( () => {
			canSubmit = result.current.beforeSubmit();
		} );
		expect( canSubmit ).toBe( false );
		expect( result.current.meter ).toEqual( meterAt( 0, true ) );
		// The first read at zero stays quiet; only the blocked Send opens the popover.
		expect( trackImageStudioCreditsMeterOpened ).toHaveBeenCalledTimes( 1 );
		expect( trackImageStudioCreditsMeterOpened ).toHaveBeenCalledWith( {
			mode: ImageStudioMode.Edit,
			trigger: 'submit_blocked',
			...meterDetails( 'zero', 0 ),
		} );
	} );

	it( 'records a click on the popover’s Upgrade link as a popover click', async () => {
		respondWith( { ai_credits: planSnapshot( 0 ), ...PLAN_BUYER } );
		const { result } = renderCredits( ImageStudioMode.Edit );
		await waitFor( () => expect( result.current.notice ).toBeDefined() );

		result.current.meter?.action?.onClick?.();
		expect( trackImageStudioUpgradeNoticeClick ).toHaveBeenCalledTimes( 1 );
		expect( trackImageStudioUpgradeNoticeClick ).toHaveBeenCalledWith( {
			mode: ImageStudioMode.Edit,
			trigger: 'popover',
			ctaPosition: 'primary',
			...noticeCredits( 'zero', 0 ),
		} );
		result.current.meter?.secondaryAction?.onClick?.();
		expect( trackImageStudioUpgradeNoticeClick ).toHaveBeenLastCalledWith( {
			mode: ImageStudioMode.Edit,
			trigger: 'popover',
			ctaPosition: 'secondary',
			...noticeCredits( 'zero', 0 ),
			ctaType: 'top_up',
		} );
	} );

	it( 'records a popover Upgrade click on a healthy balance as ok', async () => {
		respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
		const { result } = renderCredits();
		await waitFor( () => expect( result.current.meter ).toBeDefined() );
		expect( result.current.notice ).toBeUndefined();

		result.current.meter?.action?.onClick?.();
		expect( trackImageStudioUpgradeNoticeClick ).toHaveBeenCalledWith( {
			mode: ImageStudioMode.Generate,
			trigger: 'popover',
			ctaPosition: 'primary',
			meter: 'site_credits',
			state: 'ok',
			planTier: 'premium',
			creditsLeft: 30_000,
			topUpCreditsLeft: 'none',
			ctaType: 'upgrade',
			ref: 'wp_ai_credits',
		} );
	} );

	it( 'gives the popover no click handler when there is no Upgrade link', async () => {
		respondWith( { ai_credits: planSnapshot( 0 ), ...EDITOR } );
		const { result } = renderCredits();
		await waitFor( () => expect( result.current.notice ).toBeDefined() );

		expect( result.current.meter?.action ).toBeUndefined();
	} );

	it( 'lets Send through and shows the amount left when credits are low', async () => {
		respondWith( { ai_credits: planSnapshot( 6_000 ), ...PLAN_BUYER } );

		const { result } = renderCredits();

		await waitFor( () => expect( result.current.notice ).toBeDefined() );
		expect( result.current.notice ).toMatchObject( {
			message: '6k credits left.',
			dismissible: true,
		} );
		expect( result.current.isLimitReached ).toBe( false );
		expect( result.current.beforeSubmit() ).toBe( true );
		expect( result.current.meter?.isOpen ).toBe( false );
		expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
			mode: ImageStudioMode.Generate,
			trigger: 'open',
			...noticeCredits( 'low', 6_000 ),
		} );
	} );

	it( 'shows the reset date in the new language when the language changes, without asking again', async () => {
		respondWith( {
			ai_credits: planSnapshot( 30_000, { resets_at: '2027-01-05T00:00:00Z' } ),
			...PLAN_BUYER,
		} );
		const { result, rerender } = renderCredits();
		await waitFor( () => expect( result.current.meter ).toBeDefined() );
		expect( result.current.meter?.status.pools[ 0 ].dateLabel ).toBe( 'Resets Jan 5 (UTC)' );

		mockUseLocale.mockReturnValue( 'ja' );
		rerender( { mode: ImageStudioMode.Generate, authProvider } );

		expect( result.current.meter?.status.pools[ 0 ].dateLabel ).toBe( 'Resets 1月5日 (UTC)' );
		expect( fetchMock ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'uses the singular for the last credit', async () => {
		respondWith( { ai_credits: planSnapshot( 1 ), ...PLAN_BUYER } );

		const { result } = renderCredits();

		await waitFor( () => expect( result.current.notice?.message ).toBe( '1 credit left.' ) );
	} );

	describe( 'return address', () => {
		const POST_RETURN = 'https://wordpress.com/post/123/42?ai-open=true';
		const returnsOf = ( href = '' ) => {
			const { searchParams } = new URL( href );
			return {
				redirectTo: searchParams.get( 'redirect_to' ),
				cancelTo: searchParams.get( 'cancel_to' ),
			};
		};

		beforeEach( () => {
			window.history.replaceState( {}, '', '/wp-admin/post.php?post=42&action=edit' );
		} );
		afterEach( () => {
			window.history.replaceState( {}, '', '/' );
		} );

		it.each( [
			{ where: 'the open post on a Simple site', siteType: 'simple', returnUrl: POST_RETURN },
			{ where: 'the open post on a site named wpcom', siteType: 'wpcom', returnUrl: POST_RETURN },
			{ where: 'the open post on an Atomic site', siteType: 'atomic', returnUrl: POST_RETURN },
		] as const )( 'returns Add credits to $where', async ( { siteType, returnUrl } ) => {
			window.imageStudioData = { blogId: BLOG_ID, siteType };
			respondWith( { ai_credits: planSnapshot( 0, { plan_tier: 'business' } ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.notice ).toBeDefined() );

			expect( returnsOf( result.current.meter?.action?.href ) ).toEqual( {
				redirectTo: returnUrl,
				cancelTo: returnUrl,
			} );
			expect( result.current.notice?.action?.href ).toBe( result.current.meter?.action?.href );
		} );

		it( 'gives Upgrade no return address from the open post on a Simple site', async () => {
			respondWith( { ai_credits: planSnapshot( 0 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.notice ).toBeDefined() );

			expect( returnsOf( result.current.meter?.action?.href ) ).toEqual( {
				redirectTo: null,
				cancelTo: null,
			} );
			expect( result.current.notice?.action?.href ).toBe( result.current.meter?.action?.href );
		} );
	} );

	describe( 'session', () => {
		const LINKS = [
			[ 'Upgrade', 'premium', UPGRADE_URL ],
			[ 'Add credits', 'business', ADD_CREDITS_URL ],
		] as const;
		const sessionOf = ( href = '' ) => new URL( href ).searchParams.get( 'ai_session_id' );
		const hrefs = ( value: ReturnType< typeof useAiCredits > ) => ( {
			notice: value.notice?.action?.href,
			popover: value.meter?.action?.href,
		} );
		const both = ( url: string ) => ( { notice: url, popover: url } );
		const withSession = ( url: string, sessionId: string ) => url.replace( SESSION_ID, sessionId );
		const withoutSession = ( url: string ) => url.replace( `&ai_session_id=${ SESSION_ID }`, '' );

		afterEach( () => {
			vi.mocked( trackImageStudioUpgradeNoticeClick ).mockReset();
		} );

		it.each( LINKS )(
			'adds the session to %s in the notice and the popover, keeping the rest',
			async ( _label, plan_tier, url ) => {
				respondWith( { ai_credits: planSnapshot( 0, { plan_tier } ), ...PLAN_BUYER } );
				const { result } = renderCredits();
				await waitFor( () => expect( result.current.notice ).toBeDefined() );

				expect( hrefs( result.current ) ).toEqual( both( url ) );
				expect( sessionOf( url ) ).toBe( SESSION_ID );
			}
		);

		it.each(
			LINKS.flatMap( ( [ label, planTier, url ] ) =>
				[ '', 'none' ].map( ( sessionId ) => [ label, sessionId, planTier, url ] as const )
			)
		)( 'leaves %s without a session for %o', async ( _label, sessionId, plan_tier, url ) => {
			vi.mocked( getSessionId ).mockReturnValue( sessionId );
			respondWith( { ai_credits: planSnapshot( 0, { plan_tier } ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.notice ).toBeDefined() );

			expect( hrefs( result.current ) ).toEqual( both( withoutSession( url ) ) );
		} );

		it( 'sends the click event the session its link carries', async () => {
			vi.mocked( trackImageStudioUpgradeNoticeClick ).mockImplementation(
				( await vi.importActual< typeof import( '../utils/tracking' ) >( '../utils/tracking' ) )
					.trackImageStudioUpgradeNoticeClick
			);
			respondWith( { ai_credits: planSnapshot( 0, { plan_tier: 'business' } ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.notice ).toBeDefined() );

			result.current.notice?.action?.onClick?.();
			result.current.meter?.action?.onClick?.();

			const clicks = vi
				.mocked( recordTracksEvent )
				.mock.calls.filter(
					( [ name ] ) => name === 'jetpack_big_sky_image_studio_upgrade_notice_click'
				);
			expect( clicks.map( ( [ , eventProps ] ) => eventProps?.ai_session_id ) ).toEqual( [
				sessionOf( hrefs( result.current ).notice ),
				sessionOf( hrefs( result.current ).popover ),
			] );
			expect( sessionOf( hrefs( result.current ).notice ) ).toBe( SESSION_ID );
		} );

		it( 'follows a new session on the next render', async () => {
			respondWith( { ai_credits: planSnapshot( 0 ), ...PLAN_BUYER } );
			const { result, rerender } = renderCredits();
			await waitFor( () => expect( result.current.notice ).toBeDefined() );
			expect( hrefs( result.current ) ).toEqual( both( UPGRADE_URL ) );

			vi.mocked( getSessionId ).mockReturnValue( 'next-session' );
			rerender( { mode: ImageStudioMode.Generate, authProvider } );

			expect( hrefs( result.current ) ).toEqual(
				both( withSession( UPGRADE_URL, 'next-session' ) )
			);
		} );
	} );

	it( 'hides a dismissed low notice until the credits run out', async () => {
		respondWith( { ai_credits: planSnapshot( 6_000 ), ...PLAN_BUYER } );
		const { result } = renderCredits();
		await waitFor( () => expect( result.current.notice ).toBeDefined() );

		act( () => {
			result.current.notice?.onDismiss?.();
		} );
		expect( result.current.notice ).toBeUndefined();

		act( () => {
			result.current.onTaskUpdate( finalUpdate( planSnapshot( 0 ) ) );
		} );
		expect( result.current.notice?.message ).toBe( 'You’ve used all your site credits.' );
		expect( result.current.isLimitReached ).toBe( true );
	} );

	it( 'offers the plan buyer Add credits on Business and records it as a top-up', async () => {
		respondWith( { ai_credits: planSnapshot( 0, { plan_tier: 'business' } ), ...PLAN_BUYER } );
		const { result } = renderCredits( ImageStudioMode.Edit );
		await waitFor( () => expect( result.current.notice ).toBeDefined() );

		expect( result.current.notice ).toMatchObject( {
			message: 'You’ve used all your site credits.',
			action: { ...addCreditsButton, onClick: expect.any( Function ) },
		} );
		expect( result.current.meter?.action ).toEqual( {
			...addCreditsButton,
			onClick: expect.any( Function ),
		} );
		expect( result.current.meter?.purchaseHint ).toBeUndefined();
		const credits = { ...noticeCredits( 'zero', 0 ), planTier: 'business', ctaType: 'top_up' };
		expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
			mode: ImageStudioMode.Edit,
			trigger: 'open',
			...credits,
		} );

		result.current.notice?.action?.onClick?.();
		expect( trackImageStudioUpgradeNoticeClick ).toHaveBeenCalledWith( {
			mode: ImageStudioMode.Edit,
			trigger: 'open',
			ctaPosition: 'primary',
			...credits,
		} );

		result.current.meter?.action?.onClick?.();
		expect( trackImageStudioUpgradeNoticeClick ).toHaveBeenLastCalledWith( {
			mode: ImageStudioMode.Edit,
			trigger: 'popover',
			ctaPosition: 'primary',
			...credits,
		} );
	} );

	describe( 'the top-ups balance', () => {
		it.each( [
			[ 'the packs left', withPacks( 1_000, 3_000 ), 3_000 ],
			[ '0 for used-up packs', withPacks( 1_000, 0 ), 0 ],
			[ 'none without packs', planSnapshot( 1_000, { plan_tier: 'business' } ), 'none' ],
		] )(
			'sends %s with the notice, its click and the popover opening',
			async ( _case, snapshot, topUpCreditsLeft ) => {
				respondWith( { ai_credits: snapshot, ...PLAN_BUYER } );
				const { result } = renderCredits();
				await waitFor( () => expect( result.current.notice ).toBeDefined() );

				result.current.notice?.action?.onClick?.();
				act( () => {
					result.current.meter?.onToggle( true );
				} );

				const details = expect.objectContaining( { topUpCreditsLeft } );
				expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( details );
				expect( trackImageStudioUpgradeNoticeClick ).toHaveBeenCalledWith( details );
				expect( trackImageStudioCreditsMeterOpened ).toHaveBeenCalledWith( details );
			}
		);

		it( 'sends 0 when Send is blocked after the plan and the packs run out', async () => {
			respondWith( { ai_credits: withPacks( 0, 0 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.isLimitReached ).toBe( true ) );

			act( () => {
				result.current.beforeSubmit();
			} );
			expect( trackImageStudioCreditsMeterOpened ).toHaveBeenCalledWith(
				expect.objectContaining( { trigger: 'submit_blocked', state: 'zero', topUpCreditsLeft: 0 } )
			);
		} );

		it( 'sends 0 when a turn uses the last plan credits and packs, opening the popover by itself', async () => {
			respondWith( { ai_credits: withPacks( 1_000, 3_000 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.isLoading ).toBe( false ) );

			act( () => {
				result.current.onTaskUpdate( finalUpdate( withPacks( 0, 0 ) ) );
			} );

			expect( result.current.meter?.isOpen ).toBe( true );
			expect( trackImageStudioCreditsMeterOpened ).toHaveBeenCalledTimes( 1 );
			expect( trackImageStudioCreditsMeterOpened ).toHaveBeenCalledWith(
				expect.objectContaining( { trigger: 'exhausted', state: 'zero', topUpCreditsLeft: 0 } )
			);
		} );
	} );

	describe( 'the top-up confirmation', () => {
		/** A Business site with 0 plan credits and `bought` top-up credits, `left` of them unspent. */
		const withBought = ( bought: number, left: number ) => ( {
			...withPacks( 0, left ),
			credits_available: left,
			top_up_credits_purchased: bought,
			top_up_credits_used: bought - left,
		} );

		it( 'stays quiet on the first balance, which only sets the baseline', async () => {
			respondWith( { ai_credits: withBought( 100_000, 25_000 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.meter?.status ).toBeDefined() );

			expect( result.current.notice ).toBeUndefined();
			expect( result.current.announcement ).toBeUndefined();
		} );

		it( 'says how many credits a top-up added for 5 seconds, as the Agent’s chat does', async () => {
			respondWith( { ai_credits: withBought( 100_000, 25_000 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.meter?.status ).toBeDefined() );
			vi.useFakeTimers();

			act( () => {
				result.current.onTaskUpdate( finalUpdate( withBought( 200_000, 125_000 ) ) );
			} );
			expect( result.current.notice ).toEqual( {
				message: '100,000 credits added',
				status: 'success',
				action: undefined,
			} );
			expect( result.current.announcement ).toBe( '100,000 credits added' );
			expect( trackImageStudioUpgradeNoticeShown ).not.toHaveBeenCalled();

			act( () => {
				vi.advanceTimersByTime( 5000 );
			} );
			expect( result.current.notice ).toBeUndefined();
			expect( result.current.announcement ).toBeUndefined();
		} );

		it( 'ignores a rise in top-ups that don’t add up, as the balance parser drops them', async () => {
			respondWith( { ai_credits: withBought( 100_000, 25_000 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.meter?.status ).toBeDefined() );

			act( () => {
				result.current.onTaskUpdate(
					finalUpdate( { ...withBought( 200_000, 125_000 ), top_up_credits_remaining: 1 } )
				);
			} );
			expect( result.current.notice ).toBeUndefined();
			expect( result.current.announcement ).toBeUndefined();
		} );

		it( 'gives way to the low notice when the balance is still low', async () => {
			respondWith( { ai_credits: withBought( 100_000, 1_000 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.notice ).toBeDefined() );

			act( () => {
				result.current.onTaskUpdate( finalUpdate( withBought( 105_000, 6_000 ) ) );
			} );
			expect( result.current.notice?.message ).toBe( '6k credits left.' );
			expect( result.current.announcement ).toBeUndefined();
		} );
	} );

	describe( 'once plan credits are spent', () => {
		it( 'shows no notice while top-ups keep the balance healthy, as the Agent’s chat does', async () => {
			respondWith( { ai_credits: withPacks( 0, 25_000 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.meter?.status ).toBeDefined() );

			expect( result.current.notice ).toBeUndefined();
			expect( result.current.meter?.status ).toMatchObject( { remaining: 25_000 } );
			expect( result.current.isLimitReached ).toBe( false );
			expect( result.current.beforeSubmit() ).toBe( true );
			expect( trackImageStudioUpgradeNoticeShown ).not.toHaveBeenCalled();
		} );

		it( 'shows the low notice once the balance falls under 25% of the allowance, which records as usual', async () => {
			respondWith( { ai_credits: withPacks( 0, 25_000 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.meter?.status ).toBeDefined() );
			expect( result.current.notice ).toBeUndefined();

			act( () => {
				result.current.onTaskUpdate( finalUpdate( withPacks( 0, 6_000 ) ) );
			} );
			expect( result.current.notice?.message ).toBe( '6k credits left.' );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledTimes( 1 );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith(
				expect.objectContaining( { state: 'low', topUpCreditsLeft: 6_000 } )
			);

			act( () => {
				result.current.notice?.onDismiss?.();
			} );
			expect( result.current.notice ).toBeUndefined();
		} );
	} );

	describe( 'for people who can’t upgrade the plan', () => {
		it( 'offers an admin Add credits alone when another account bought the plan', async () => {
			respondWith( { ai_credits: planSnapshot( 0 ), ...SECOND_ADMIN } );
			const { result } = renderCredits( ImageStudioMode.Edit );
			await waitFor( () => expect( result.current.notice ).toBeDefined() );

			expect( result.current.notice?.message ).toBe( 'You’ve used all your site credits.' );
			expect( result.current.notice?.action ).toEqual( addCreditsAction );
			expect( result.current.notice?.secondaryAction ).toBeUndefined();
			expect( result.current.meter?.action ).toEqual( addCreditsAction );
			expect( result.current.meter?.secondaryAction ).toBeUndefined();
			expect( result.current.meter?.purchaseHint ).toBeUndefined();
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
				mode: ImageStudioMode.Edit,
				trigger: 'open',
				...noticeCredits( 'zero', 0 ),
				ctaType: 'top_up',
			} );
		} );

		it.each( [
			{
				who: 'someone who can’t buy',
				flags: EDITOR,
				zero: 'You’ve used all your site credits. Ask a site admin to add more.',
				low: '6k credits left. Ask a site admin to add more.',
				purchaseHint: 'Ask a site admin to add more.',
				ctaType: 'contact_admin',
			},
		] )(
			'tells $who who to ask, with no Upgrade',
			async ( { flags, zero, low, purchaseHint, ctaType } ) => {
				respondWith( { ai_credits: planSnapshot( 6_000 ), ...flags } );
				const { result } = renderCredits( ImageStudioMode.Edit );
				await waitFor( () => expect( result.current.notice ).toBeDefined() );

				expect( result.current.notice ).toMatchObject( { message: low, dismissible: true } );
				expect( result.current.notice?.action ).toBeUndefined();
				expect( result.current.meter ).toEqual( {
					status: expect.objectContaining( { plan: 'paid', percent: 15 } ),
					purchaseHint,
					isOpen: false,
					onToggle: expect.any( Function ),
				} );
				expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
					mode: ImageStudioMode.Edit,
					trigger: 'open',
					...noticeCredits( 'low', 6_000 ),
					ctaType,
					ref: 'none',
				} );

				act( () => {
					result.current.onTaskUpdate( finalUpdate( planSnapshot( 0 ) ) );
				} );
				expect( result.current.notice ).toMatchObject( { message: zero, dismissible: false } );
				expect( result.current.notice?.action ).toBeUndefined();
				expect( result.current.meter?.purchaseHint ).toBe( purchaseHint );
				expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenLastCalledWith( {
					mode: ImageStudioMode.Edit,
					trigger: 'refresh',
					...noticeCredits( 'zero', 0 ),
					ctaType,
					ref: 'none',
				} );
			}
		);

		it( 'offers neither Upgrade nor guidance when the server sends no flags', async () => {
			respondWith( { ai_credits: planSnapshot( 0 ) } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.notice ).toBeDefined() );

			expect( result.current.notice?.message ).toBe( 'You’ve used all your site credits.' );
			expect( result.current.notice?.action ).toBeUndefined();
			expect( result.current.meter?.action ).toBeUndefined();
			expect( result.current.meter?.purchaseHint ).toBeUndefined();
		} );

		it( 'offers neither Add credits nor guidance on Business when the server sends no flags', async () => {
			respondWith( { ai_credits: planSnapshot( 0, { plan_tier: 'business' } ) } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.notice ).toBeDefined() );

			expect( result.current.notice?.message ).toBe( 'You’ve used all your site credits.' );
			expect( result.current.notice?.action ).toBeUndefined();
			expect( result.current.meter?.action ).toBeUndefined();
			expect( result.current.meter?.purchaseHint ).toBeUndefined();
		} );

		it( 'keeps who may buy from an opening check that answers after a turn', async () => {
			let resolveFetch: ( value: unknown ) => void = () => {};
			fetchMock.mockReturnValue(
				new Promise( ( resolve ) => {
					resolveFetch = resolve;
				} )
			);
			const { result } = renderCredits();
			await waitFor( () => expect( fetchMock ).toHaveBeenCalled() );

			act( () => {
				result.current.onTaskUpdate( finalUpdate( planSnapshot( 0 ) ) );
			} );
			expect( result.current.notice?.action ).toBeUndefined();
			// Until the check says who may buy, the event can't say whether Upgrade shows.
			expect( trackImageStudioUpgradeNoticeShown ).not.toHaveBeenCalled();

			await act( async () => {
				resolveFetch( {
					ok: true,
					json: async () => ( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } ),
				} );
			} );

			// The turn's balance stays, and the check still says who may buy.
			expect( result.current.isLimitReached ).toBe( true );
			expect( result.current.notice?.action ).toEqual( upgradeAction );
			expect( result.current.meter?.action?.href ).toBe( UPGRADE_URL );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledTimes( 1 );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
				mode: ImageStudioMode.Generate,
				trigger: 'refresh',
				...noticeCredits( 'zero', 0 ),
			} );
		} );

		it( 'records Add credits as a top-up once an opening check answers after a turn', async () => {
			let resolveFetch: ( value: unknown ) => void = () => {};
			fetchMock.mockReturnValue(
				new Promise( ( resolve ) => {
					resolveFetch = resolve;
				} )
			);
			const { result } = renderCredits();
			await waitFor( () => expect( fetchMock ).toHaveBeenCalled() );

			act( () => {
				result.current.onTaskUpdate( finalUpdate( planSnapshot( 0, { plan_tier: 'business' } ) ) );
			} );
			expect( trackImageStudioUpgradeNoticeShown ).not.toHaveBeenCalled();

			await act( async () => {
				resolveFetch( {
					ok: true,
					json: async () => ( {
						ai_credits: planSnapshot( 30_000, { plan_tier: 'business' } ),
						...SECOND_ADMIN,
					} ),
				} );
			} );

			expect( result.current.notice?.action?.href ).toBe( ADD_CREDITS_URL );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledTimes( 1 );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
				mode: ImageStudioMode.Generate,
				trigger: 'refresh',
				...noticeCredits( 'zero', 0 ),
				planTier: 'business',
				ctaType: 'top_up',
			} );
		} );

		it( 'records the notice with Upgrade when a slow opening check answers after 5 seconds', async () => {
			vi.useFakeTimers();
			let resolveFetch: ( value: unknown ) => void = () => {};
			fetchMock.mockReturnValue(
				new Promise( ( resolve ) => {
					resolveFetch = resolve;
				} )
			);
			const { result } = renderCredits();
			await act( async () => {} );

			act( () => {
				result.current.onTaskUpdate( finalUpdate( planSnapshot( 6_000 ) ) );
			} );
			act( () => {
				vi.advanceTimersByTime( 5000 );
			} );
			expect( trackImageStudioUpgradeNoticeShown ).not.toHaveBeenCalled();

			await act( async () => {
				resolveFetch( {
					ok: true,
					json: async () => ( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } ),
				} );
			} );
			expect( result.current.notice?.action ).toEqual( upgradeAction );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledTimes( 1 );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
				mode: ImageStudioMode.Generate,
				trigger: 'refresh',
				...noticeCredits( 'low', 6_000 ),
			} );
		} );

		it( 'records the notice with no Upgrade when the opening check fails', async () => {
			let resolveFetch: ( value: unknown ) => void = () => {};
			fetchMock.mockReturnValue(
				new Promise( ( resolve ) => {
					resolveFetch = resolve;
				} )
			);
			const { result } = renderCredits();
			await waitFor( () => expect( fetchMock ).toHaveBeenCalled() );

			act( () => {
				result.current.onTaskUpdate( finalUpdate( planSnapshot( 6_000 ) ) );
			} );
			await act( async () => {
				resolveFetch( { ok: false, json: async () => ( {} ) } );
			} );

			expect( result.current.notice?.action ).toBeUndefined();
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
				mode: ImageStudioMode.Generate,
				trigger: 'refresh',
				...noticeCredits( 'low', 6_000 ),
				ctaType: 'none',
				ref: 'none',
			} );
		} );

		it( 'checks again after a turn when the opening check failed, and records what it finds', async () => {
			fetchMock.mockResolvedValueOnce( { ok: false, json: async () => ( {} ) } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.isLoading ).toBe( false ) );
			expect( fetchMock ).toHaveBeenCalledTimes( 1 );

			const answer = deferFetch();
			act( () => {
				result.current.onTaskUpdate( finalUpdate( planSnapshot( 6_000 ) ) );
			} );
			await waitFor( () => expect( fetchMock ).toHaveBeenCalledTimes( 2 ) );
			expect( trackImageStudioUpgradeNoticeShown ).not.toHaveBeenCalled();

			await act( async () => {
				answer( { ai_credits: planSnapshot( 6_000 ), ...PLAN_BUYER } );
			} );

			expect( result.current.notice?.action ).toEqual( upgradeAction );
			expect( result.current.meter?.action?.href ).toBe( UPGRADE_URL );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledTimes( 1 );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
				mode: ImageStudioMode.Generate,
				trigger: 'refresh',
				...noticeCredits( 'low', 6_000 ),
			} );
		} );

		it( 'records the notice with no Upgrade when the check after a turn fails too', async () => {
			fetchMock.mockResolvedValue( { ok: false, json: async () => ( {} ) } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.isLoading ).toBe( false ) );

			act( () => {
				result.current.onTaskUpdate( finalUpdate( planSnapshot( 6_000 ) ) );
			} );
			await waitFor( () => expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalled() );

			expect( fetchMock ).toHaveBeenCalledTimes( 2 );
			expect( result.current.notice?.action ).toBeUndefined();
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
				mode: ImageStudioMode.Generate,
				trigger: 'refresh',
				...noticeCredits( 'low', 6_000 ),
				ctaType: 'none',
				ref: 'none',
			} );
		} );

		it( 'records the latest balance when turns at the same level end before the opening check', async () => {
			const answer = deferFetch();
			const { result } = renderCredits();
			await waitFor( () => expect( fetchMock ).toHaveBeenCalled() );

			act( () => {
				result.current.onTaskUpdate( finalUpdate( planSnapshot( 6_000 ) ) );
			} );
			act( () => {
				result.current.onTaskUpdate( finalUpdate( planSnapshot( 5_000 ) ) );
			} );
			await act( async () => {
				answer( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
			} );

			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledTimes( 1 );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
				mode: ImageStudioMode.Generate,
				trigger: 'refresh',
				...noticeCredits( 'low', 5_000 ),
			} );
		} );

		it( 'records only the latest notice from turns that end before the opening check', async () => {
			let resolveFetch: ( value: unknown ) => void = () => {};
			fetchMock.mockReturnValue(
				new Promise( ( resolve ) => {
					resolveFetch = resolve;
				} )
			);
			const { result } = renderCredits();
			await waitFor( () => expect( fetchMock ).toHaveBeenCalled() );

			act( () => {
				result.current.onTaskUpdate( finalUpdate( planSnapshot( 6_000 ) ) );
			} );
			act( () => {
				result.current.onTaskUpdate( finalUpdate( planSnapshot( 30_000 ) ) );
			} );
			await act( async () => {
				resolveFetch( {
					ok: true,
					json: async () => ( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } ),
				} );
			} );

			expect( trackImageStudioUpgradeNoticeShown ).not.toHaveBeenCalled();
		} );
	} );

	it.each( [
		{
			name: 'the site is not on AI credits',
			ok: false,
			body: { code: 'ai_credit_allowance_not_available' },
		},
		{ name: 'the answer is unreadable', ok: true, body: { ai_credits: 'nope' } },
		{
			name: 'the balance doesn’t match the Agent’s shape',
			ok: true,
			body: { ai_credits: planSnapshot( 0, { resets_at: 'soon' } ), ...PLAN_BUYER },
		},
		{
			name: 'the site’s plan includes no credits',
			ok: true,
			body: {
				ai_credits: planSnapshot( 0, {
					reason: 'wpcom_no_plan',
					eligible: false,
					plan_tier: 'free',
					credits_limit: 0,
				} ),
			},
		},
	] )( 'shows nothing when $name', async ( { ok, body } ) => {
		respondWith( body, ok );

		const { result } = renderCredits();
		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );

		expect( stateOf( result ) ).toEqual( NOTHING );
		expect( trackImageStudioUpgradeNoticeShown ).not.toHaveBeenCalled();
	} );

	it( 'shows nothing and logs when the request fails', async () => {
		const consoleError = vi.spyOn( console, 'error' ).mockImplementation( () => {} );
		fetchMock.mockRejectedValue( new Error( 'offline' ) );

		const { result } = renderCredits();
		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );

		expect( stateOf( result ) ).toEqual( NOTHING );
		expect( consoleError ).toHaveBeenCalled();
		consoleError.mockRestore();
	} );

	describe( 'while the page says the site isn’t metered', () => {
		beforeEach( () => {
			window.imageStudioData = { blogId: BLOG_ID, siteType: 'simple', isMetered: false };
		} );

		it( 'doesn’t ask or hold suggestions back, even before the credentials arrive', async () => {
			const { result, rerender } = renderCredits( ImageStudioMode.Generate, undefined );
			expect( stateOf( result ) ).toEqual( NOTHING );

			rerender( { mode: ImageStudioMode.Generate, authProvider } );
			await act( async () => {} );

			expect( fetchMock ).not.toHaveBeenCalled();
			expect( stateOf( result ) ).toEqual( NOTHING );
		} );

		it( 'shows a turn’s balance, and a turn’s zero blocks Send', async () => {
			const { result } = renderCredits();
			await act( async () => {} );

			act( () => {
				result.current.onTaskUpdate( finalUpdate( planSnapshot( 0 ) ) );
			} );

			expect( result.current.isLimitReached ).toBe( true );
			act( () => {
				expect( result.current.beforeSubmit() ).toBe( false );
			} );
			expect( result.current.meter?.isOpen ).toBe( true );
			expect( fetchMock ).not.toHaveBeenCalled();
		} );

		it( 'records a turn’s notice at once, with no Upgrade, since nobody says who may buy', async () => {
			const { result } = renderCredits();
			await act( async () => {} );

			act( () => {
				result.current.onTaskUpdate( finalUpdate( planSnapshot( 6_000 ) ) );
			} );

			expect( result.current.notice?.action ).toBeUndefined();
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
				mode: ImageStudioMode.Generate,
				trigger: 'refresh',
				...noticeCredits( 'low', 6_000 ),
				ctaType: 'none',
				ref: 'none',
			} );
		} );

		it( 'keeps the choice it made on opening until it opens again', async () => {
			respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
			const first = renderCredits();
			window.imageStudioData = { blogId: BLOG_ID, siteType: 'simple', isMetered: true };
			first.rerender( { mode: ImageStudioMode.Generate, authProvider } );
			await act( async () => {} );
			expect( fetchMock ).not.toHaveBeenCalled();

			first.unmount();
			const second = renderCredits();

			await waitFor( () => expect( second.result.current.meter ).toEqual( meterAt( 75 ) ) );
			expect( fetchMock ).toHaveBeenCalledTimes( 1 );
		} );
	} );

	it.each( [
		[ 'doesn’t ask when the page says the site isn’t metered', { isMetered: false }, 0 ],
		[
			'doesn’t ask when the site isn’t metered, even for an Automattician',
			{ isMetered: false, isA11n: true },
			0,
		],
		[ 'asks when the page says the site is metered', { isMetered: true }, 1 ],
		[ 'asks outside dev mode', { isDevMode: false }, 1 ],
		[ 'asks in dev mode', { isDevMode: true }, 1 ],
		[ 'asks when the page leaves the flag out', {}, 1 ],
	] )( '%s', async ( _name, flags, requests ) => {
		window.imageStudioData = { blogId: BLOG_ID, siteType: 'simple', ...flags };
		respondWith( { ai_credits: planSnapshot( 30_000 ) } );

		renderCredits();
		await act( async () => {} );

		expect( fetchMock ).toHaveBeenCalledTimes( requests );
	} );

	it( 'does not ask on a self-hosted site, which can’t be on AI credits', () => {
		window.imageStudioData = { blogId: BLOG_ID, siteType: 'jetpack' };

		const { result } = renderCredits();

		expect( fetchMock ).not.toHaveBeenCalled();
		expect( stateOf( result ) ).toEqual( NOTHING );
	} );

	it( 'does not ask when the page names no site', () => {
		delete window.imageStudioData;

		const { result } = renderCredits();

		expect( fetchMock ).not.toHaveBeenCalled();
		expect( stateOf( result ) ).toEqual( NOTHING );
	} );

	it( 'tries again after a 5xx, and shows the meter when the retry works', async () => {
		vi.useFakeTimers();
		fetchMock
			.mockResolvedValueOnce( { ok: false, status: 503, json: async () => ( {} ) } )
			.mockResolvedValueOnce( {
				ok: true,
				json: async () => ( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } ),
			} );

		const { result } = renderCredits();
		await act( async () => {} );
		expect( fetchMock ).toHaveBeenCalledTimes( 1 );
		expect( result.current.meter ).toBeUndefined();

		await act( async () => {
			vi.advanceTimersByTime( 2000 );
		} );

		expect( fetchMock ).toHaveBeenCalledTimes( 2 );
		expect( result.current.meter ).toEqual( meterAt( 75 ) );
	} );

	it( 'drops a pending retry when another check starts', async () => {
		vi.useFakeTimers();
		fetchMock
			.mockResolvedValueOnce( { ok: false, status: 503, json: async () => ( {} ) } )
			.mockResolvedValueOnce( {
				ok: true,
				json: async () => ( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } ),
			} );

		const { result } = renderCredits();
		await act( async () => {} );
		await act( async () => {
			window.dispatchEvent( new Event( 'focus' ) );
		} );
		expect( fetchMock ).toHaveBeenCalledTimes( 2 );
		expect( result.current.meter ).toEqual( meterAt( 75 ) );

		await act( async () => {
			vi.advanceTimersByTime( 60000 );
		} );

		expect( fetchMock ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'drops a pending retry when the modal closes', async () => {
		vi.useFakeTimers();
		fetchMock.mockResolvedValue( { ok: false, status: 503, json: async () => ( {} ) } );

		const { unmount } = renderCredits();
		await act( async () => {} );
		unmount();
		await act( async () => {
			vi.advanceTimersByTime( 60000 );
		} );

		expect( fetchMock ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'tries again after a network error, a limited number of times', async () => {
		vi.useFakeTimers();
		const consoleError = vi.spyOn( console, 'error' ).mockImplementation( () => {} );
		fetchMock.mockRejectedValue( new Error( 'offline' ) );

		renderCredits();
		await act( async () => {} );
		for ( const delay of [ 2000, 5000, 15000, 60000 ] ) {
			await act( async () => {
				vi.advanceTimersByTime( delay );
			} );
		}

		expect( fetchMock ).toHaveBeenCalledTimes( 4 );
		consoleError.mockRestore();
	} );

	it( 'stays silent and doesn’t try again after a 404', async () => {
		vi.useFakeTimers();
		fetchMock.mockResolvedValue( { ok: false, status: 404, json: async () => ( {} ) } );

		const { result } = renderCredits();
		await act( async () => {} );
		await act( async () => {
			vi.advanceTimersByTime( 60000 );
		} );

		expect( fetchMock ).toHaveBeenCalledTimes( 1 );
		expect( stateOf( result ) ).toEqual( NOTHING );
	} );

	it( 'stops holding suggestions after 5 seconds, and still applies a late answer', async () => {
		vi.useFakeTimers();
		let resolveFetch: ( value: unknown ) => void = () => {};
		fetchMock.mockReturnValue(
			new Promise( ( resolve ) => {
				resolveFetch = resolve;
			} )
		);

		const { result } = renderCredits();
		// Lets the credentials resolve so the request is in flight.
		await act( async () => {} );
		expect( result.current.isLoading ).toBe( true );

		act( () => {
			vi.advanceTimersByTime( 5000 );
		} );
		expect( stateOf( result ) ).toEqual( NOTHING );

		await act( async () => {
			resolveFetch( {
				ok: true,
				json: async () => ( { ai_credits: planSnapshot( 0 ), ...PLAN_BUYER } ),
			} );
		} );

		await waitFor( () => expect( result.current.isLimitReached ).toBe( true ) );
	} );

	it( 'takes the new balance from a turn’s final update, and opens the meter’s details at zero', async () => {
		respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
		const { result } = renderCredits();
		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );

		act( () => {
			result.current.onTaskUpdate( finalUpdate( planSnapshot( 0 ) ) );
		} );

		expect( result.current.isLimitReached ).toBe( true );
		expect( result.current.meter ).toEqual( meterAt( 0, true ) );
		expect( fetchMock ).toHaveBeenCalledTimes( 1 );
		expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
			mode: ImageStudioMode.Generate,
			trigger: 'refresh',
			...noticeCredits( 'zero', 0 ),
		} );
		expect( trackImageStudioCreditsMeterOpened ).toHaveBeenCalledWith( {
			mode: ImageStudioMode.Generate,
			trigger: 'exhausted',
			...meterDetails( 'zero', 0 ),
		} );
	} );

	it.each( [
		{ name: 'a running update', final: false, state: 'working' },
		{ name: 'an update that only names a running state', final: undefined, state: 'working' },
	] as const )( 'waits for the turn to end before using $name', async ( { final, state } ) => {
		respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
		const { result } = renderCredits();
		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );

		act( () => {
			result.current.onTaskUpdate( {
				...finalUpdate( planSnapshot( 0 ) ),
				final,
				status: { state },
			} );
		} );

		expect( result.current.isLimitReached ).toBe( false );
		expect( result.current.meter ).toEqual( meterAt( 75 ) );
	} );

	it( 'takes the balance from a failed turn that has no final flag', async () => {
		respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
		const { result } = renderCredits();
		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );

		act( () => {
			result.current.onTaskUpdate( {
				...finalUpdate( planSnapshot( 0 ) ),
				final: undefined,
				status: { state: 'failed' },
			} );
		} );

		expect( result.current.isLimitReached ).toBe( true );
	} );

	it.each( [
		{ name: 'carries no balance', aiCredits: undefined },
		{ name: 'carries an unreadable balance', aiCredits: { nope: true } },
	] )( 'keeps the last known balance when an update $name', async ( { aiCredits } ) => {
		respondWith( { ai_credits: planSnapshot( 6_000 ), ...PLAN_BUYER } );
		const { result } = renderCredits();
		await waitFor( () => expect( result.current.notice ).toBeDefined() );

		act( () => {
			result.current.onTaskUpdate( finalUpdate( aiCredits ) );
		} );

		expect( result.current.notice?.message ).toBe( '6k credits left.' );
	} );

	it( 'keeps a turn’s balance when the opening check answers after it', async () => {
		let resolveFetch: ( value: unknown ) => void = () => {};
		fetchMock.mockReturnValue(
			new Promise( ( resolve ) => {
				resolveFetch = resolve;
			} )
		);
		const { result } = renderCredits();
		await waitFor( () => expect( fetchMock ).toHaveBeenCalled() );

		act( () => {
			result.current.onTaskUpdate( finalUpdate( planSnapshot( 0 ) ) );
		} );
		await act( async () => {
			resolveFetch( {
				ok: true,
				json: async () => ( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } ),
			} );
		} );

		expect( result.current.isLimitReached ).toBe( true );
		expect( result.current.isLoading ).toBe( false );
		// No balance was known before the turn, so the details stay closed.
		expect( result.current.meter?.isOpen ).toBe( false );
	} );

	it( 'opens the meter’s details when a known balance runs out in the same render', async () => {
		fetchMock.mockReturnValue( new Promise( () => {} ) );
		const { result } = renderCredits();
		await waitFor( () => expect( fetchMock ).toHaveBeenCalled() );

		act( () => {
			result.current.onTaskUpdate( finalUpdate( planSnapshot( 30_000 ) ) );
			result.current.onTaskUpdate( finalUpdate( planSnapshot( 0 ) ) );
		} );

		expect( result.current.meter?.isOpen ).toBe( true );
	} );

	it( 'opens the meter’s details only once when the credits run out', async () => {
		respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
		const { result } = renderCredits();
		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );

		act( () => {
			result.current.onTaskUpdate( finalUpdate( planSnapshot( 0 ) ) );
		} );
		act( () => {
			result.current.meter?.onToggle( false );
		} );
		act( () => {
			result.current.onTaskUpdate( finalUpdate( planSnapshot( 0 ) ) );
		} );

		expect( result.current.meter?.isOpen ).toBe( false );
		expect( trackImageStudioCreditsMeterOpened ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'records a click that opens the popover, but not a close or a repeat', async () => {
		respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
		const { result } = renderCredits( ImageStudioMode.Edit );
		await waitFor( () => expect( result.current.meter ).toBeDefined() );

		act( () => {
			result.current.meter?.onToggle( true );
		} );
		expect( result.current.meter?.isOpen ).toBe( true );
		expect( trackImageStudioCreditsMeterOpened ).toHaveBeenCalledWith( {
			mode: ImageStudioMode.Edit,
			trigger: 'click',
			...meterDetails( 'ok', 30_000 ),
		} );

		act( () => {
			result.current.meter?.onToggle( true );
		} );
		act( () => {
			result.current.meter?.onToggle( false );
		} );
		expect( result.current.meter?.isOpen ).toBe( false );
		expect( trackImageStudioCreditsMeterOpened ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'records every blocked Send, even with the popover already open', async () => {
		respondWith( { ai_credits: planSnapshot( 0 ), ...PLAN_BUYER } );
		const { result } = renderCredits();
		await waitFor( () => expect( result.current.isLimitReached ).toBe( true ) );

		act( () => {
			result.current.beforeSubmit();
		} );
		act( () => {
			result.current.beforeSubmit();
		} );
		expect( result.current.meter?.isOpen ).toBe( true );
		expect( trackImageStudioCreditsMeterOpened ).toHaveBeenCalledTimes( 2 );
		expect( trackImageStudioCreditsMeterOpened ).toHaveBeenLastCalledWith( {
			mode: ImageStudioMode.Generate,
			trigger: 'submit_blocked',
			...meterDetails( 'zero', 0 ),
		} );
	} );

	it( 'returns the same result between renders, so the memoised chat doesn’t re-render', async () => {
		respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
		const { result, rerender } = renderCredits();
		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );

		const first = result.current;
		rerender( { mode: ImageStudioMode.Generate, authProvider } );

		expect( result.current ).toBe( first );
	} );

	it( 'ignores a late response after the modal closed', async () => {
		let resolveFetch: ( value: unknown ) => void = () => {};
		fetchMock.mockReturnValue(
			new Promise( ( resolve ) => {
				resolveFetch = resolve;
			} )
		);

		const { unmount } = renderCredits();
		await waitFor( () => expect( fetchMock ).toHaveBeenCalled() );
		unmount();

		await act( async () => {
			resolveFetch( {
				ok: true,
				json: async () => ( { ai_credits: planSnapshot( 0 ), ...PLAN_BUYER } ),
			} );
		} );

		expect( trackImageStudioUpgradeNoticeShown ).not.toHaveBeenCalled();
	} );

	it( 'aborts a running check when the modal closes, without logging it as a failure', async () => {
		const consoleError = vi.spyOn( console, 'error' ).mockImplementation( () => {} );
		fetchUntilAborted();
		const { unmount } = renderCredits();
		await waitFor( () => expect( fetchMock ).toHaveBeenCalled() );

		unmount();
		await act( async () => {} );

		expect( signalOf( 0 ).aborted ).toBe( true );
		expect( consoleError ).not.toHaveBeenCalled();
		consoleError.mockRestore();
	} );

	it( 'aborts a running check when the credentials change', async () => {
		fetchMock.mockReturnValue( new Promise( () => {} ) );
		const { rerender } = renderCredits();
		await waitFor( () => expect( fetchMock ).toHaveBeenCalled() );

		rerender( {
			mode: ImageStudioMode.Generate,
			authProvider: async () => ( { Authorization: 'Bearer next' } ),
		} );

		expect( signalOf( 0 ).aborted ).toBe( true );
	} );

	it( 'ignores a late answer to the old credentials’ check', async () => {
		const answer = deferFetch();
		const { result, rerender } = renderCredits();
		await waitFor( () => expect( fetchMock ).toHaveBeenCalled() );

		respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
		rerender( {
			mode: ImageStudioMode.Generate,
			authProvider: async () => ( { Authorization: 'Bearer next' } ),
		} );
		await waitFor( () => expect( result.current.meter ).toEqual( meterAt( 75 ) ) );

		await act( async () => {
			answer( { ai_credits: planSnapshot( 0 ), ...PLAN_BUYER } );
		} );

		expect( result.current.meter ).toEqual( meterAt( 75 ) );
		expect( trackImageStudioUpgradeNoticeShown ).not.toHaveBeenCalled();
	} );

	describe( 'on returning to the page', () => {
		const RETURN_EVENTS = [ 'focus', 'online', 'visibilitychange' ];

		/** Fires each event where the browser does, and lets a check it starts get its credentials. */
		const returnToPage = ( events: string[] ) =>
			act( async () => {
				events.forEach( ( event ) =>
					( event === 'visibilitychange' ? document : window ).dispatchEvent( new Event( event ) )
				);
			} );

		afterEach( () => {
			Reflect.deleteProperty( document, 'visibilityState' );
		} );

		it( 'shows credits bought in checkout’s tab once the page has focus again', async () => {
			respondWith( {
				ai_credits: {
					...withPacks( 0, 0 ),
					top_up_credits_purchased: 0,
					top_up_credits_used: 0,
				},
				...PLAN_BUYER,
			} );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.isLimitReached ).toBe( true ) );

			respondWith( { ai_credits: withPacks( 0, 100_000 ), ...PLAN_BUYER } );
			await returnToPage( [ 'focus' ] );

			await waitFor( () => expect( result.current.isLimitReached ).toBe( false ) );
			expect( result.current.notice?.message ).toBe( '100,000 credits added' );
			expect( result.current.meter?.status ).toMatchObject( { remaining: 100_000 } );
			expect( result.current.beforeSubmit() ).toBe( true );
		} );

		it.each( [ 'visibilitychange', 'online' ] )(
			'checks the balance again on %s',
			async ( event ) => {
				respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
				const { result } = renderCredits();
				await waitFor( () => expect( result.current.meter ).toEqual( meterAt( 75 ) ) );

				respondWith( { ai_credits: planSnapshot( 20_000 ), ...PLAN_BUYER } );
				await returnToPage( [ event ] );

				await waitFor( () => expect( result.current.meter ).toEqual( meterAt( 50 ) ) );
				expect( fetchMock ).toHaveBeenCalledTimes( 2 );
			}
		);

		it( 'doesn’t check while the page is hidden', async () => {
			respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.isLoading ).toBe( false ) );

			Object.defineProperty( document, 'visibilityState', { configurable: true, value: 'hidden' } );
			await returnToPage( RETURN_EVENTS );

			expect( fetchMock ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'starts one check for events that arrive while it runs', async () => {
			respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.isLoading ).toBe( false ) );

			const answer = deferFetch();
			await returnToPage( [ 'focus', 'visibilitychange' ] );
			await returnToPage( [ 'online' ] );
			expect( fetchMock ).toHaveBeenCalledTimes( 2 );

			await act( async () => {
				answer( { ai_credits: planSnapshot( 20_000 ), ...PLAN_BUYER } );
			} );
			expect( result.current.meter ).toEqual( meterAt( 50 ) );
		} );

		it( 'doesn’t start a check while the opening check runs', async () => {
			const answer = deferFetch();
			const { result } = renderCredits();
			await waitFor( () => expect( fetchMock ).toHaveBeenCalled() );

			await returnToPage( RETURN_EVENTS );
			expect( fetchMock ).toHaveBeenCalledTimes( 1 );

			await act( async () => {
				answer( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
			} );
			expect( result.current.meter ).toEqual( meterAt( 75 ) );
		} );

		it.each( [
			{ name: 'the page names no site', data: undefined, auth: authProvider },
			{
				name: 'the site is self-hosted',
				data: { blogId: BLOG_ID, siteType: 'jetpack' },
				auth: authProvider,
			},
			{
				name: 'the page says the site isn’t metered',
				data: { blogId: BLOG_ID, siteType: 'simple', isMetered: false },
				auth: authProvider,
			},
			{
				name: 'the credentials haven’t arrived',
				data: { blogId: BLOG_ID, siteType: 'simple' },
				auth: undefined,
			},
		] as const )( 'doesn’t check when $name', async ( { data, auth } ) => {
			window.imageStudioData = data;
			renderHook( () => useAiCredits( { mode: ImageStudioMode.Generate, authProvider: auth } ) );

			await returnToPage( RETURN_EVENTS );

			expect( fetchMock ).not.toHaveBeenCalled();
		} );

		it( 'keeps the balance and the Upgrade link when the check fails', async () => {
			respondWith( { ai_credits: planSnapshot( 6_000 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.notice ).toBeDefined() );

			const answer = deferFetch();
			await returnToPage( [ 'focus' ] );
			await act( async () => {
				answer( {}, false );
			} );

			expect( fetchMock ).toHaveBeenCalledTimes( 2 );
			expect( result.current.notice ).toMatchObject( {
				message: '6k credits left.',
				action: upgradeAction,
			} );
			expect( result.current.meter ).toEqual( meterAt( 15 ) );
		} );

		it( 'records no notice event when the balance stays at the same level', async () => {
			respondWith( { ai_credits: planSnapshot( 6_000 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.notice ).toBeDefined() );

			respondWith( { ai_credits: planSnapshot( 5_000 ), ...PLAN_BUYER } );
			await returnToPage( [ 'focus' ] );

			await waitFor( () => expect( result.current.notice?.message ).toBe( '5k credits left.' ) );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'records the notice as a refresh when the balance changes level', async () => {
			respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.meter ).toBeDefined() );

			respondWith( { ai_credits: planSnapshot( 6_000 ), ...PLAN_BUYER } );
			await returnToPage( [ 'focus' ] );

			await waitFor( () => expect( result.current.notice ).toBeDefined() );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledTimes( 1 );
			expect( trackImageStudioUpgradeNoticeShown ).toHaveBeenCalledWith( {
				mode: ImageStudioMode.Generate,
				trigger: 'refresh',
				...noticeCredits( 'low', 6_000 ),
			} );
		} );

		it( 'keeps the popover open', async () => {
			respondWith( { ai_credits: planSnapshot( 30_000 ), ...PLAN_BUYER } );
			const { result } = renderCredits();
			await waitFor( () => expect( result.current.meter ).toBeDefined() );
			act( () => {
				result.current.meter?.onToggle( true );
			} );

			respondWith( { ai_credits: planSnapshot( 20_000 ), ...PLAN_BUYER } );
			await returnToPage( [ 'focus' ] );

			await waitFor( () => expect( result.current.meter ).toEqual( meterAt( 50, true ) ) );
		} );
	} );
} );
