import { vi } from 'vitest';
import { getCreditsLabel, isCreditsExhausted } from '../credits';
import {
	buildLiveCreditsStatus,
	getCreditsPurchaseLink,
	getTopUpPurchaseLink,
	parseCreditSnapshot,
	parseLiveCreditsStatus,
} from '../live-credits';
import { creditSnapshot } from './fixtures/credit-snapshot';
import { localNumber } from './fixtures/local-number';
import type { CreditsPlanTier } from '../credits';

vi.mock( '@wordpress/i18n', () => ( {
	__: ( text: string ) => text,
	_n: ( single: string, plural: string, count: number ) => ( count === 1 ? single : plural ),
	sprintf: ( format: string, value: unknown ) => format.replace( '%s', String( value ) ),
} ) );

it( 'adapts the real draft allowance to one exact paid pool with its server reset date', () => {
	const snapshot = creditSnapshot();
	expect( parseCreditSnapshot( snapshot, 123 ) ).toEqual( snapshot );
	expect( buildLiveCreditsStatus( snapshot, 'en' ) ).toEqual( {
		plan: 'paid',
		percent: 98,
		remaining: 2450,
		pools: [
			{
				id: 'plan',
				label: 'Monthly plan',
				percent: 98,
				remaining: 2450,
				total: 2500,
				dateLabel: 'Resets Oct 1 (UTC)',
			},
		],
	} );
} );
it( 'gives other chats the meter status for a valid snapshot and nothing for an unknown one', () => {
	const snapshot = creditSnapshot();
	expect( parseLiveCreditsStatus( snapshot, 123, 'en' ) ).toEqual(
		buildLiveCreditsStatus( snapshot, 'en' )
	);
	expect( parseLiveCreditsStatus( snapshot, 456, 'en' ) ).toBeUndefined();
} );
describe( 'getCreditsPurchaseLink', () => {
	const statusOn = ( planTier: CreditsPlanTier | undefined ) => ( {
		...buildLiveCreditsStatus( creditSnapshot(), 'en' ),
		planTier,
	} );

	/** The link's page and its decoded query, so each return address reads as written. */
	const partsOf = ( url = '' ) => {
		const { origin, pathname, searchParams } = new URL( url );
		return { page: `${ origin }${ pathname }`, query: Object.fromEntries( searchParams ) };
	};
	const HOME = 'https://wordpress.com/home/example.wordpress.com?ai-open=true';
	const SAVED_POST = '/wp-admin/post.php?post=42&action=edit';

	afterEach( () => {
		window.history.replaceState( {}, '', '/' );
		vi.unstubAllGlobals();
	} );

	it.each( [ 'personal', 'premium' ] as const )( 'sends %s to the plans page', ( planTier ) => {
		expect( getCreditsPurchaseLink( statusOn( planTier ), 'example.wordpress.com' ) ).toEqual( {
			kind: 'upgrade',
			url: 'https://wordpress.com/plans/example.wordpress.com?source=wp_ai_credits',
		} );
	} );

	it.each( [ 'business', 'commerce' ] as const )(
		'sends %s to checkout for one 100,000-credit pack, returning after buying or leaving',
		( planTier ) => {
			expect( getCreditsPurchaseLink( statusOn( planTier ), 'example.wordpress.com' ) ).toEqual( {
				kind: 'top_up',
				url: 'https://wordpress.com/checkout/example.wordpress.com/ai-credits-lifetime:-q-100000?source=wp_ai_credits&redirect_to=https%3A%2F%2Fwordpress.com%2Fhome%2Fexample.wordpress.com%3Fai-open%3Dtrue&cancel_to=https%3A%2F%2Fwordpress.com%2Fhome%2Fexample.wordpress.com%3Fai-open%3Dtrue',
			} );
		}
	);

	describe( 'Add credits’ return address', () => {
		const SITE = 'example.wordpress.com';
		const MAPPED_SITE = 'example.com';
		const POST_EDITOR = `https://${ SITE }/wp-admin/post.php?post=42&action=edit`;
		const SITE_EDITOR_QUERY = 'p=%2Fwp_template%2Fpub%2Ftheme%2F%2Fhome&canvas=edit';
		const SITE_EDITOR = `https://${ SITE }/wp-admin/site-editor.php?${ SITE_EDITOR_QUERY }`;
		const MEDIA_LIBRARY = `https://${ SITE }/wp-admin/upload.php`;

		/** The return parameters of the Add credits link built on `href` for `site`. */
		const returnsFrom = ( href: string, site: string | number = SITE ) => {
			vi.stubGlobal( 'location', new URL( href ) );
			const { source, ...returns } = partsOf( getTopUpPurchaseLink( site ).url ).query;
			return returns;
		};

		it.each( [
			[
				'the site editor',
				SITE_EDITOR,
				`${ SITE_EDITOR }&ai-open=true`,
				`https://wordpress.com/site-editor/${ SITE }?${ SITE_EDITOR_QUERY }&ai-open=true`,
			],
			[
				'the post editor',
				POST_EDITOR,
				`${ POST_EDITOR }&ai-open=true`,
				`https://wordpress.com/post/${ SITE }/42?ai-open=true`,
			],
			[
				'the Media Library',
				MEDIA_LIBRARY,
				`${ MEDIA_LIBRARY }?ai-open=true`,
				`https://wordpress.com/home/${ SITE }?ai-open=true`,
			],
		] )(
			'returns from %s on the site’s host to that page, through Calypso if checkout refuses it',
			( _page, href, pageUrl, calypsoUrl ) => {
				expect( returnsFrom( href ) ).toEqual( {
					redirect_to: pageUrl,
					cancel_to: calypsoUrl,
					checkoutBackUrl: pageUrl,
				} );
			}
		);

		it.each( [
			[
				'the site editor',
				SITE_EDITOR,
				`https://wordpress.com/site-editor/${ MAPPED_SITE }?${ SITE_EDITOR_QUERY }&ai-open=true`,
			],
			[
				'the post editor',
				POST_EDITOR,
				`https://wordpress.com/post/${ MAPPED_SITE }/42?ai-open=true`,
			],
			[
				'the Media Library',
				MEDIA_LIBRARY,
				`https://wordpress.com/home/${ MAPPED_SITE }?ai-open=true`,
			],
		] )( 'returns from %s on another host through Calypso', ( _page, href, calypsoUrl ) => {
			expect( returnsFrom( href, MAPPED_SITE ) ).toEqual( {
				redirect_to: calypsoUrl,
				cancel_to: calypsoUrl,
			} );
		} );

		it( 'returns from a page on the site’s host outside wp-admin through Calypso', () => {
			expect( returnsFrom( `https://${ SITE }/2026/12/hello/` ) ).toEqual( {
				redirect_to: `https://wordpress.com/home/${ SITE }?ai-open=true`,
				cancel_to: `https://wordpress.com/home/${ SITE }?ai-open=true`,
			} );
		} );

		it( 'returns a site given by ID through Calypso, as Image Studio gives it', () => {
			expect( returnsFrom( POST_EDITOR, 123 ) ).toEqual( {
				redirect_to: 'https://wordpress.com/post/123/42?ai-open=true',
				cancel_to: 'https://wordpress.com/post/123/42?ai-open=true',
			} );
		} );

		it.each( [
			`https://wordpress.com/stats/day/${ SITE }`,
			`https://my.wordpress.com/sites/${ SITE }/settings`,
		] )( 'returns from %s to that page', ( href ) => {
			expect( returnsFrom( href ) ).toEqual( {
				redirect_to: `${ href }?ai-open=true`,
				cancel_to: `${ href }?ai-open=true`,
			} );
		} );

		it.each( [
			[ 'the site’s host', MEDIA_LIBRARY, SITE, 'redirect_to', MEDIA_LIBRARY ],
			[
				'another host',
				`https://${ SITE }/wp-admin/site-editor.php`,
				MAPPED_SITE,
				'cancel_to',
				`https://wordpress.com/site-editor/${ MAPPED_SITE }`,
			],
			[
				'Calypso',
				`https://wordpress.com/stats/day/${ SITE }`,
				SITE,
				'cancel_to',
				`https://wordpress.com/stats/day/${ SITE }`,
			],
		] )(
			'drops checkout’s `plan_upgraded` from a return from %s',
			( _where, page, site, param, returnPage ) => {
				const href = `${ page }?item=7&plan_upgraded=1`;
				expect( returnsFrom( href, site ) ).toMatchObject( {
					[ param ]: `${ returnPage }?item=7&ai-open=true`,
				} );
			}
		);

		it( 'gives Upgrade no return address', () => {
			vi.stubGlobal( 'location', new URL( SITE_EDITOR ) );
			expect( partsOf( getCreditsPurchaseLink( statusOn( 'premium' ), SITE )?.url ) ).toEqual( {
				page: `https://wordpress.com/plans/${ SITE }`,
				query: { source: 'wp_ai_credits' },
			} );
		} );
	} );

	it.each( [
		[ 'upgrade', 'personal', 'https://wordpress.com/plans/123', {} ],
		[
			'credits pack and its return',
			'business',
			'https://wordpress.com/checkout/123/ai-credits-lifetime:-q-100000',
			{
				redirect_to: 'https://wordpress.com/post/123/42?ai-open=true',
				cancel_to: 'https://wordpress.com/post/123/42?ai-open=true',
			},
		],
	] as const )( 'links the %s by site ID', ( _kind, planTier, page, returns ) => {
		window.history.replaceState( {}, '', SAVED_POST );
		expect( partsOf( getCreditsPurchaseLink( statusOn( planTier ), 123 )?.url ) ).toEqual( {
			page,
			query: { source: 'wp_ai_credits', ...returns },
		} );
	} );

	it( 'keeps the encoded site in the return address', () => {
		const link = getCreditsPurchaseLink( statusOn( 'business' ), 'mapped.example::blog' );
		expect( partsOf( link?.url ).query ).toMatchObject( {
			redirect_to: 'https://wordpress.com/home/mapped.example%3A%3Ablog?ai-open=true',
			cancel_to: 'https://wordpress.com/home/mapped.example%3A%3Ablog?ai-open=true',
		} );
	} );

	it( 'gives an unknown plan no link', () => {
		window.history.replaceState( {}, '', SAVED_POST );
		expect( getCreditsPurchaseLink( statusOn( undefined ), 123 ) ).toBeUndefined();
	} );

	describe( 'the chat’s session', () => {
		const LINKS = [
			[ 'Upgrade', 'premium', 'https://wordpress.com/plans/example.wordpress.com', {} ],
			[
				'Add credits',
				'business',
				'https://wordpress.com/checkout/example.wordpress.com/ai-credits-lifetime:-q-100000',
				{ redirect_to: HOME, cancel_to: HOME },
			],
		] as const;

		it.each( LINKS )(
			'goes on %s as ai_session_id, beside its other parameters',
			( _label, planTier, page, returns ) => {
				const link = getCreditsPurchaseLink(
					statusOn( planTier ),
					'example.wordpress.com',
					'5c2b0b4e-session'
				);
				expect( partsOf( link?.url ) ).toEqual( {
					page,
					query: {
						source: 'wp_ai_credits',
						ai_session_id: '5c2b0b4e-session',
						...returns,
					},
				} );
			}
		);

		it.each(
			LINKS.flatMap( ( [ label, planTier ] ) =>
				[ undefined, '', 'none' ].map(
					( aiSessionId ) => [ label, aiSessionId, planTier ] as const
				)
			)
		)( 'leaves %s without ai_session_id for the session %o', ( _label, aiSessionId, planTier ) => {
			const link = getCreditsPurchaseLink(
				statusOn( planTier ),
				'example.wordpress.com',
				aiSessionId
			);
			expect( partsOf( link?.url ).query ).not.toHaveProperty( 'ai_session_id' );
			expect( link ).toEqual(
				getCreditsPurchaseLink( statusOn( planTier ), 'example.wordpress.com' )
			);
		} );
	} );
} );
it.each( [
	[ 'wpcom-site-monthly-v1', '2026-10-01T00:00:00Z', 'Oct 1' ],
	[ 'wpcom-site-plan-period-v1', '2026-10-17T14:30:00+00:00', 'Oct 17' ],
] as const )( 'accepts %s and displays its server reset date', ( policy_id, resets_at, date ) => {
	const snapshot = {
		...creditSnapshot(),
		policy_id,
		resets_at,
		period_start: '2026-09-17T14:30:00+00:00',
	};
	const parsed = parseCreditSnapshot( snapshot, 123 );
	expect( parsed ).toEqual( snapshot );
	expect( buildLiveCreditsStatus( parsed!, 'en' ) ).toMatchObject( {
		plan: 'paid',
		remaining: 2450,
		pools: [ { dateLabel: `Resets ${ date } (UTC)` } ],
	} );
} );
it( 'formats the reset date in the given language', () => {
	const snapshot = { ...creditSnapshot(), resets_at: '2027-01-05T00:00:00Z' };
	expect( buildLiveCreditsStatus( snapshot, 'ja' ) ).toMatchObject( {
		pools: [ { dateLabel: 'Resets 1月5日 (UTC)' } ],
	} );
} );
it.each( [ 'wpcom-site-plan-period-v2', 'wpcom-site-monthly-v2', '', null ] )(
	'rejects unsupported policy %o',
	( policy_id ) => {
		expect( parseCreditSnapshot( { ...creditSnapshot(), policy_id }, 123 ) ).toBeUndefined();
	}
);
it.each( [
	{ blog_id: 456 },
	{ credits_remaining: 2400 },
	{ resets_at: '2026-10-17T14:30:00+01:00' },
	{ reason: 'wpcom_no_plan', eligible: false, credits_limit: 0 },
] )( 'retains paid snapshot validation for plan-period metadata %o', ( overrides ) => {
	expect(
		parseCreditSnapshot(
			{ ...creditSnapshot(), policy_id: 'wpcom-site-plan-period-v1', ...overrides },
			123
		)
	).toBeUndefined();
} );
it.each( [ 'personal', 'premium', 'business', 'commerce' ] as const )(
	'preserves the server tier %s independently of the allowance amount',
	( plan_tier ) => {
		const snapshot = creditSnapshot( { plan_tier } );
		const parsed = parseCreditSnapshot( snapshot, 123 );
		expect( parsed ).toEqual( snapshot );
		expect( buildLiveCreditsStatus( parsed!, 'en' ) ).toMatchObject( {
			plan: 'paid',
			planTier: plan_tier,
			remaining: 2450,
		} );
	}
);
it( 'retains legacy balances without inferring a tier from the allowance', () => {
	const parsed = parseCreditSnapshot( creditSnapshot(), 123 );
	const status = buildLiveCreditsStatus( parsed!, 'en' );
	expect( parsed ).not.toHaveProperty( 'plan_tier' );
	expect( status ).not.toHaveProperty( 'planTier' );
	expect( status ).toMatchObject( { plan: 'paid', remaining: 2450 } );
} );
it.each( [
	undefined,
	null,
	'',
	'free',
	'enterprise',
	'Personal',
	2500,
	false,
	{},
	[ 'personal' ],
] )(
	'ignores unknown tier %o without discarding or mutating the numeric snapshot',
	( plan_tier ) => {
		const snapshot = Object.freeze( { ...creditSnapshot(), plan_tier } );
		const parsed = parseCreditSnapshot( snapshot, 123 );
		expect( parsed ).toEqual( creditSnapshot() );
		expect( parsed ).not.toHaveProperty( 'plan_tier' );
		const status = buildLiveCreditsStatus( parsed!, 'en' );
		expect( status ).not.toHaveProperty( 'planTier' );
		expect( status ).toMatchObject( { plan: 'paid', remaining: 2450 } );
		expect( snapshot.plan_tier ).toBe( plan_tier );
	}
);
describe( 'upgrade plan', () => {
	it( 'names the plan an upgrade leads to and its monthly credits', () => {
		const snapshot = creditSnapshot( {
			plan_tier: 'personal',
			upgrade_plan_tier: 'premium',
			upgrade_credits_limit: 30000,
			upgrade_plan_name: 'Premium',
		} );
		expect( parseCreditSnapshot( snapshot, 123 ) ).toEqual( snapshot );
		expect( buildLiveCreditsStatus( snapshot, 'en' ).upgrade ).toEqual( {
			monthlyCredits: 30000,
			planName: 'Premium',
		} );
	} );

	it.each( [
		[ 'no more credits than now', { upgrade_plan_tier: 'commerce', upgrade_credits_limit: 2500 } ],
		[ 'no allowance', { upgrade_plan_tier: 'premium' } ],
	] )( 'drops an upgrade plan with %s and keeps the balance', ( _label, upgrade ) => {
		const parsed = parseCreditSnapshot( { ...creditSnapshot(), ...upgrade }, 123 );
		expect( parsed ).toEqual( creditSnapshot() );
		expect( buildLiveCreditsStatus( parsed!, 'en' ) ).not.toHaveProperty( 'upgrade' );
	} );
} );
it.each( [ false, true ] )(
	'accepts exhausted completion and blocked rejection (blocked=%s)',
	( blocked ) => {
		const snapshot = creditSnapshot( {
			credits_used: 2501,
			credits_remaining: 0,
			exhausted: true,
			blocked,
		} );
		expect( parseCreditSnapshot( snapshot, 123 ) ).toEqual( snapshot );
		expect( buildLiveCreditsStatus( snapshot, 'en' ).remaining ).toBe( 0 );
	}
);
it( 'preserves the exact positive balance instead of treating display rounding as exhaustion', () => {
	const snapshot = creditSnapshot( { credits_used: 2499, credits_remaining: 1 } );
	expect( parseCreditSnapshot( snapshot, 123 ) ).toEqual( snapshot );
	expect( buildLiveCreditsStatus( snapshot, 'en' ) ).toMatchObject( {
		percent: 0.04,
		remaining: 1,
	} );
} );
describe( 'combined balance', () => {
	// No plan credits left, but top-ups: the server counts the site as not exhausted.
	const topUpsOnly = creditSnapshot( {
		credits_used: 2500,
		credits_remaining: 0,
		credits_available: 67000,
	} );

	it( 'keeps the plan balance when an older snapshot has no combined balance', () => {
		const parsed = parseCreditSnapshot( creditSnapshot(), 123 );
		expect( parsed ).not.toHaveProperty( 'credits_available' );
		expect( buildLiveCreditsStatus( parsed!, 'en' ) ).toMatchObject( {
			percent: 98,
			remaining: 2450,
		} );
		expect(
			parseCreditSnapshot(
				creditSnapshot( { credits_used: 2500, credits_remaining: 0, exhausted: true } ),
				123
			)
		).toBeDefined();
	} );

	it( 'accepts a combined balance equal to the plan balance', () => {
		const snapshot = creditSnapshot( { credits_available: 2450 } );
		expect( parseCreditSnapshot( snapshot, 123 ) ).toEqual( snapshot );
		expect( buildLiveCreditsStatus( snapshot, 'en' ) ).toMatchObject( {
			percent: 98,
			remaining: 2450,
		} );
	} );

	it( 'reads top-ups as spendable once the plan credits run out', () => {
		expect( parseCreditSnapshot( topUpsOnly, 123 ) ).toEqual( topUpsOnly );
		const status = buildLiveCreditsStatus( topUpsOnly, 'en' );
		expect( status ).toMatchObject( {
			percent: 0,
			remaining: 67000,
			pools: [ { id: 'plan', percent: 0, remaining: 0, total: 2500 } ],
		} );
		expect( isCreditsExhausted( status ) ).toBe( false );
		expect( getCreditsLabel( status ) ).toBe( `${ localNumber( 67 ) }k credits left` );
	} );

	it( 'reads an exhausted combined balance', () => {
		const snapshot = creditSnapshot( {
			credits_used: 2500,
			credits_remaining: 0,
			credits_available: 0,
			exhausted: true,
		} );
		expect( parseCreditSnapshot( snapshot, 123 ) ).toEqual( snapshot );
		expect( isCreditsExhausted( buildLiveCreditsStatus( snapshot, 'en' ) ) ).toBe( true );
	} );

	it.each( [
		{ credits_available: -1 },
		{ credits_available: 2450.5 },
		{ credits_available: '67000' },
		{ credits_available: null },
		{ credits_available: Number.MAX_SAFE_INTEGER + 1 },
		{ credits_available: 2449 },
		{ ...topUpsOnly, exhausted: true },
		{ ...topUpsOnly, credits_available: 0 },
		{ ...topUpsOnly, blocked: true },
	] )( 'rejects an unreadable or inconsistent combined balance %o', ( overrides ) => {
		expect( parseCreditSnapshot( { ...creditSnapshot(), ...overrides }, 123 ) ).toBeUndefined();
	} );
} );
describe( 'top-ups', () => {
	// 10,800 of 15,000 plan credits left, and 67,000 of 100,000 top-up credits.
	const plan = {
		credits_limit: 15000,
		credits_used: 4200,
		credits_remaining: 10800,
		credits_available: 10800,
	};
	const withTopUps = creditSnapshot( {
		...plan,
		credits_available: 77800,
		top_up_credits_purchased: 100000,
		top_up_credits_used: 33000,
		top_up_credits_remaining: 67000,
	} );
	const planPool = {
		id: 'plan',
		label: 'Monthly plan',
		percent: 72,
		remaining: 10800,
		total: 15000,
		dateLabel: 'Resets Oct 1 (UTC)',
	};
	const withoutTopUps = ( snapshot: object ) =>
		Object.fromEntries(
			Object.entries( snapshot ).filter( ( [ key ] ) => ! key.startsWith( 'top_up_' ) )
		);

	it( 'adds a balance-only top-ups pool after the plan pool', () => {
		const parsed = parseCreditSnapshot( withTopUps, 123 );
		expect( parsed ).toEqual( withTopUps );
		const status = buildLiveCreditsStatus( parsed!, 'en' );
		expect( status ).toEqual( {
			plan: 'paid',
			percent: 72,
			remaining: 77800,
			pools: [ planPool, { id: 'topups', label: 'Top-ups', remaining: 67000 } ],
		} );
		expect( getCreditsLabel( status ) ).toBe( `${ localNumber( 77.8 ) }k credits left` );
	} );

	it.each( [
		[ 'used up', {} ],
		[ 'used beyond purchases', { top_up_credits_used: 100500 } ],
		[
			'used up with the plan credits',
			{ credits_used: 15000, credits_remaining: 0, credits_available: 0, exhausted: true },
		],
	] as const )( 'shows bought top-ups %s as zero', ( _, overrides ) => {
		const snapshot = creditSnapshot( {
			...plan,
			top_up_credits_purchased: 100000,
			top_up_credits_used: 100000,
			top_up_credits_remaining: 0,
			...overrides,
		} );
		const parsed = parseCreditSnapshot( snapshot, 123 );
		expect( parsed ).toEqual( snapshot );
		expect( buildLiveCreditsStatus( parsed!, 'en' ).pools[ 1 ] ).toEqual( {
			id: 'topups',
			label: 'Top-ups',
			remaining: 0,
		} );
	} );

	it.each( [
		[ 'a site not enrolled in top-ups', {} ],
		[
			'unreadable purchases',
			{
				top_up_credits_purchased: null,
				top_up_credits_used: 33000,
				top_up_credits_remaining: null,
			},
		],
		[
			'a site that never bought top-ups',
			{ top_up_credits_purchased: 0, top_up_credits_used: 0, top_up_credits_remaining: 0 },
		],
		[
			'purchases with an unknown balance',
			{
				top_up_credits_purchased: 100000,
				top_up_credits_used: 33000,
				top_up_credits_remaining: null,
			},
		],
		[
			'a balance with unknown purchases',
			{
				credits_available: 77800,
				top_up_credits_purchased: null,
				top_up_credits_used: 33000,
				top_up_credits_remaining: 67000,
			},
		],
	] as const )( 'has no top-ups pool for %s', ( _, topUps ) => {
		const snapshot = creditSnapshot( { ...plan, ...topUps } );
		const parsed = parseCreditSnapshot( snapshot, 123 );
		expect( parsed ).toEqual( snapshot );
		expect( buildLiveCreditsStatus( parsed!, 'en' ) ).toMatchObject( {
			remaining: snapshot.credits_available,
			pools: [ planPool ],
		} );
	} );

	it.each( [
		{ top_up_credits_used: -1 },
		{ top_up_credits_used: '33000' },
		{ top_up_credits_used: null },
		{ top_up_credits_used: undefined },
		{ top_up_credits_purchased: 100000.5 },
		{ top_up_credits_purchased: Number.MAX_SAFE_INTEGER + 1 },
		{ top_up_credits_purchased: '100000' },
		{ top_up_credits_purchased: undefined },
		{ top_up_credits_remaining: -1 },
		{ top_up_credits_remaining: '67000' },
		{ top_up_credits_remaining: undefined },
		{ top_up_credits_remaining: 66999 },
		{ credits_available: 77799 },
		{ credits_available: 10800 },
		{ credits_available: undefined },
	] )( 'drops malformed or inconsistent top-ups and keeps the plan balance %o', ( overrides ) => {
		const snapshot = { ...withTopUps, ...overrides };
		const parsed = parseCreditSnapshot( snapshot, 123 );
		expect( parsed ).toEqual( withoutTopUps( snapshot ) );
		expect( buildLiveCreditsStatus( parsed!, 'en' ) ).toMatchObject( {
			remaining: snapshot.credits_available ?? 10800,
			pools: [ planPool ],
		} );
	} );
} );

it.each( [ null, false, undefined ] )(
	'treats missing/unreadable backend status as unknown: %o',
	( snapshot ) => {
		expect( parseCreditSnapshot( snapshot, 123 ) ).toBeUndefined();
	}
);
it.each( [
	{ schema_version: 2 },
	{ policy_id: 'other' },
	{ cost_version: 'other' },
	{ accounting_mode: 'other' },
	{ reason: 'other' },
	{ eligible: false },
	{ preview: false },
	{ enforcement: 'none' },
	{ blog_id: 456 },
	{ credits_limit: 0 },
	{ credits_limit: Number.MAX_SAFE_INTEGER + 1 },
	{ credits_used: '50' },
	{ credits_remaining: NaN },
	{ credits_remaining: Infinity },
	{ credits_remaining: -1 },
	{ credits_used: 49.5, credits_remaining: 2450.5 },
	{ credits_remaining: 2400 },
	{ exhausted: true },
	{ blocked: true },
	{ blocked: 'false' },
	{ resets_at: '2026-02-30T00:00:00Z' },
	{ resets_at: null },
] )( 'rejects wrong-site, unsupported or inconsistent snapshots %o', ( overrides ) => {
	expect( parseCreditSnapshot( { ...creditSnapshot(), ...overrides }, 123 ) ).toBeUndefined();
} );

it.each( [ '2026-10-01T00:00:00Z', '2026-10-01T00:00:00+00:00', '2028-02-29T23:59:59+00:00' ] )(
	'accepts the UTC reset timestamp %s',
	( resets_at ) => {
		const snapshot = creditSnapshot( { resets_at } );
		expect( parseCreditSnapshot( snapshot, 123 ) ).toEqual( snapshot );
	}
);
it.each( [
	'2026-02-30T00:00:00+00:00',
	'2026-02-29T00:00:00Z',
	'2026-10-01T24:00:00+00:00',
	'2026-10-01T00:00:00+01:00',
	'2026-10-01T00:00:00-01:00',
	'2026-10-01T00:00:00',
	'2026-10-01T00:00:00.123Z',
] )( 'rejects invalid or unsupported UTC reset timestamp %s', ( resets_at ) => {
	expect( parseCreditSnapshot( creditSnapshot( { resets_at } ), 123 ) ).toBeUndefined();
} );
