/**
 * Development only: prototype controls for the A4A dashboard. They change what the
 * dashboard reads about the agency (approval, age, tier, revenue, partner manager,
 * directory listing, earnings) so a designer can see Home in any state without
 * touching the account. Nothing here is written back. Off unless the
 * `a4a-prototype-controls` flag is on, which it is only in development.
 */
import configApi from '@automattic/calypso-config';
import type {
	Agency,
	AgencyApprovalStatus,
	AgencyLeadMatchingResponse,
	AgencyTierId,
} from '@automattic/api-core';

const STORAGE_KEY = 'a4a-prototype-controls';
const DAY = 24 * 60 * 60 * 1000;

export interface PrototypeOverrides {
	/** Owner (`a4a_administrator`) or team member (`a4a_manager`). */
	role?: 'owner' | 'member';
	approvalStatus?: AgencyApprovalStatus;
	daysSinceJoined?: number;
	tierId?: AgencyTierId;
	influencedRevenue?: number;
	/** Referral spend, own purchases and store sales behind influenced revenue. */
	influencedRevenueSources?: { referrals: number; purchases: number; storeSales: number };
	partnerManager?: boolean;
	directoryListing?: boolean;
	/** The free call: not booked yet, booked, or already held. */
	call?: 'none' | 'booked' | 'done';
	earnings?:
		| 'none'
		| 'first'
		| 'under-minimum'
		| 'few'
		| 'partner'
		| 'referrals-only'
		| 'dropping'
		| 'sample';
}

export const PROTOTYPE_TIER_LABELS: Record< AgencyTierId, string > = {
	'emerging-partner': 'Account activated',
	'agency-partner': 'Agency Partner',
	'pro-agency-partner': 'Pro Agency Partner',
	'vip-pro-agency-partner': 'VIP Pro Agency Partner',
	'premier-partner': 'Premier Partner',
};

/**
 * Every agency capability the dashboard checks. Owners get all of them. Team members get
 * all but the four removals, per the role map in wpcom's class-agency-user-repository.php.
 */
const ALL_CAPABILITIES = [
	'a4a_read_managed_sites',
	'a4a_read_reports',
	'a4a_edit_reports',
	'a4a_read_marketplace',
	'a4a_read_referrals',
	'a4a_read_migrations',
	'a4a_read_partner_directory',
	'a4a_read_agency_tier',
	'a4a_read_users',
	'a4a_read_learn',
	'a4a_read_amplify',
	'a4a_read_exclusive_offers',
	'a4a_jetpack_licensing',
	'a4a_edit_user_invites',
	'a4a_remove_users',
	'a4a_revoke_licenses',
	'a4a_remove_payment_methods',
	'a4a_remove_managed_sites',
];
const OWNER_ONLY_CAPABILITIES = [
	'a4a_remove_users',
	'a4a_revoke_licenses',
	'a4a_remove_payment_methods',
	'a4a_remove_managed_sites',
];

export const isPrototypeControlsEnabled = () => configApi.isEnabled( 'a4a-prototype-controls' );

export function getPrototypeOverrides(): PrototypeOverrides {
	if ( ! isPrototypeControlsEnabled() || typeof window === 'undefined' ) {
		return {};
	}
	try {
		const stored = JSON.parse( window.localStorage.getItem( STORAGE_KEY ) ?? '{}' );
		return stored && typeof stored === 'object' && stored.overrides ? stored.overrides : {};
	} catch {
		return {};
	}
}

/** The panel keeps its own UI state (position, preset) in the same record. */
export function readPrototypeControlsRecord(): Record< string, unknown > {
	try {
		const stored = JSON.parse( window.localStorage.getItem( STORAGE_KEY ) ?? '{}' );
		return stored && typeof stored === 'object' ? stored : {};
	} catch {
		return {};
	}
}

export function writePrototypeControlsRecord( record: Record< string, unknown > ) {
	try {
		window.localStorage.setItem( STORAGE_KEY, JSON.stringify( record ) );
	} catch {
		// Storage can be unavailable; the controls then last until reload.
	}
}

export function applyAgencyOverrides( agency: Agency | null ): Agency | null {
	const o = getPrototypeOverrides();
	if ( ! agency || ! Object.keys( o ).length ) {
		return agency;
	}
	// Every scenario is an agency that signed up on the new dashboard, so it has no move to be
	// welcomed to: new sign-ups are forced in with no source.
	const next: Agency = {
		...agency,
		dashboard_opt_in: {
			value: 'forced-opt-in',
			updated_at: agency.dashboard_opt_in?.updated_at ?? '',
			source: '',
		},
	};
	if ( o.role ) {
		const real = agency.user?.capabilities ?? [];
		const owner = Array.from( new Set( [ ...real, ...ALL_CAPABILITIES ] ) );
		next.user = {
			...agency.user,
			role: o.role === 'owner' ? 'a4a_administrator' : 'a4a_manager',
			capabilities:
				o.role === 'owner'
					? owner
					: owner.filter( ( capability ) => ! OWNER_ONLY_CAPABILITIES.includes( capability ) ),
		};
	}
	if ( o.approvalStatus ) {
		next.approval_status = o.approvalStatus;
	}
	if ( o.daysSinceJoined !== undefined ) {
		next.created_at = new Date( Date.now() - o.daysSinceJoined * DAY ).toISOString();
	}
	if ( o.tierId ) {
		next.tier = { ...agency.tier, id: o.tierId, label: PROTOTYPE_TIER_LABELS[ o.tierId ] };
	}
	if ( o.influencedRevenue !== undefined ) {
		next.influenced_revenue = o.influencedRevenue;
	}
	if ( o.influencedRevenueSources ) {
		const { referrals, purchases, storeSales } = o.influencedRevenueSources;
		next.influenced_revenue_by_source = {
			referrals,
			purchases,
			woopayments: storeSales / 100,
			woopayments_tpv: storeSales,
		};
	}
	if ( o.earnings ) {
		next.commission_history = earningsHistoryOverride();
	}
	if ( o.partnerManager !== undefined ) {
		next.partner_manager = o.partnerManager ? { name: 'Jamie Lee', avatar_url: null } : null;
	}
	if ( o.directoryListing !== undefined ) {
		next.partner_directory = o.directoryListing
			? { allowed: true, directories: [ 'wordpress', 'woocommerce' ] }
			: { allowed: false, directories: [] };
		next.profile = {
			...agency.profile,
			partner_directory_application: o.directoryListing
				? { directories: [ { directory: 'wordpress', status: 'approved' } ] }
				: undefined,
			listing_details: { ...agency.profile?.listing_details, is_available: o.directoryListing },
		} as Agency[ 'profile' ];
	}
	return next;
}

/** With a listing turned on, the matching profile reads as not filled in, so its card shows. */
export function applyLeadMatchingOverride(
	agencyId: number,
	real: () => Promise< AgencyLeadMatchingResponse >
): Promise< AgencyLeadMatchingResponse > {
	if ( getPrototypeOverrides().directoryListing ) {
		return Promise.resolve( { agency_id: agencyId, lead_matching_profile: null } );
	}
	return real();
}

const daysAgo = ( days: number ) => new Date( Date.now() - days * DAY ).toISOString();

function sampleReferral(
	id: number,
	email: string,
	current: number,
	previous: number,
	status = 'active'
) {
	return {
		id,
		status,
		checkout_url: '',
		client: { id: id * 10, email },
		products: [
			{
				status,
				product_id: 2000 + id,
				quantity: 1,
				site_assigned: '',
				referral_id: id,
				license: {
					license_key: `k${ id }`,
					issued_at: daysAgo( 40 ),
					attached_at: daysAgo( 39 ),
					revoked_at: null,
				},
				commissions: {
					estimated_commission_current_quarter: current,
					estimated_commission_previous_quarter: previous,
				},
			},
		],
	};
}

const SAMPLE_STORES = [ 501, 502, 503 ];

/** One quarter of WooPayments: store sales and the 5 bps paid on them. */
const woo = ( tpv: number ) => ( {
	payout: tpv * 0.0005,
	tpv,
	transactions: Math.round( tpv / 75 ),
} );

export type EarningsScenarioId = NonNullable< PrototypeOverrides[ 'earnings' ] >;

/**
 * Each earnings scenario as quarters of commission. Referral commission is 50% on Jetpack and
 * Woo extensions and 20% on hosting, so it runs at roughly a quarter to a third of referral spend
 * in influenced revenue. WooPayments pays 5 bps of store sales. "This quarter" is so far, about
 * two thirds of the way through.
 */
interface EarningsScenario {
	label: string;
	/** Each referral's commission this quarter and last, and a pending one with nothing yet. */
	referrals: [ email: string, current: number, previous: number ][];
	pendingReferrals?: string[];
	stores: number;
	/** Store sales this quarter and last; nothing when there are no stores. */
	storeSales?: { current: number; previous: number; total: number };
	/** Closed quarters before last quarter, oldest first: referral and WooPayments commission. */
	history: [ referrals: number, woopayments: number ][];
}

export const EARNINGS_SCENARIOS: Record<
	Exclude< EarningsScenarioId, 'none' >,
	EarningsScenario
> = {
	first: {
		label: 'First quarter, 1 referral',
		// Joined last quarter; one hosting referral started this quarter.
		referrals: [ [ 'hello@corner-bakery.example', 36, 0 ] ],
		stores: 0,
		history: [],
	},
	'under-minimum': {
		label: 'Under the $50 minimum',
		referrals: [ [ 'hello@corner-bakery.example', 14, 12 ] ],
		stores: 1,
		storeSales: { current: 9000, previous: 8000, total: 17000 },
		history: [],
	},
	few: {
		label: '1 referral and 1 store, since Sept',
		// $40 a month in Jetpack and Woo extensions since September, at 50%.
		referrals: [ [ 'hello@corner-bakery.example', 40, 20 ] ],
		pendingReferrals: [ 'owner@harbor.example' ],
		stores: 1,
		// $12,000 in September, $32,000 so far this quarter.
		storeSales: { current: 32000, previous: 12000, total: 44000 },
		history: [],
	},
	partner: {
		label: '2 referrals and 1 busy store, 3 quarters',
		referrals: [
			[ 'hello@corner-bakery.example', 100, 70 ],
			[ 'team@ridgeline.example', 60, 40 ],
		],
		pendingReferrals: [ 'owner@harbor.example' ],
		stores: 1,
		storeSales: { current: 60000, previous: 56000, total: 184000 },
		// April to June: $60 referrals, $68,000 in store sales.
		history: [ [ 60, 34 ] ],
	},
	'referrals-only': {
		label: 'Referrals only, a year in',
		referrals: [
			[ 'ops@bluefin.example', 120, 150 ],
			[ 'team@ridgeline.example', 70, 80 ],
		],
		stores: 0,
		history: [
			[ 140, 0 ],
			[ 180, 0 ],
			[ 210, 0 ],
		],
	},
	dropping: {
		label: 'Lost a big client this quarter',
		referrals: [
			[ 'ops@bluefin.example', 0, 900 ],
			[ 'hello@corner-bakery.example', 260, 380 ],
			[ 'team@ridgeline.example', 180, 240 ],
		],
		stores: 2,
		storeSales: { current: 110000, previous: 200000, total: 820000 },
		history: [
			[ 1300, 95 ],
			[ 1450, 105 ],
			[ 1500, 100 ],
		],
	},
	sample: {
		label: '3 referrals and 3 stores, 2 years',
		// $21,000 referral spend and $1.28M store sales this year.
		referrals: [
			[ 'ops@bluefin.example', 520, 780 ],
			[ 'hello@corner-bakery.example', 350, 450 ],
			[ 'team@ridgeline.example', 280, 420 ],
		],
		pendingReferrals: [ 'owner@harbor.example' ],
		stores: 3,
		storeSales: { current: 230000, previous: 370000, total: 1280000 },
		// Oct to Dec last year, then Jan to Mar and Apr to Jun.
		history: [
			[ 1200, 140 ],
			[ 1350, 165 ],
			[ 1500, 175 ],
		],
	},
};

/** The quarter `back` quarters before this one, as `YYYY-Qn`. */
function quarterKey( back: number ) {
	const now = new Date();
	const index = now.getFullYear() * 4 + Math.floor( now.getMonth() / 3 ) - back;
	return `${ Math.floor( index / 4 ) }-Q${ ( index % 4 ) + 1 }`;
}

/** The proposed `commission_history` for the chosen scenario: closed quarters before last quarter. */
export function earningsHistoryOverride(): Agency[ 'commission_history' ] | undefined {
	const earnings = getPrototypeOverrides().earnings;
	if ( ! earnings ) {
		return undefined;
	}
	if ( earnings === 'none' ) {
		return [];
	}
	const { history } = EARNINGS_SCENARIOS[ earnings ];
	return history.map( ( [ referrals, woopayments ], index ) => ( {
		quarter: quarterKey( history.length - index + 1 ),
		referrals,
		woopayments,
	} ) );
}

/**
 * Earnings as the API would send them. `undefined` means use the real request.
 * Typed loosely on purpose: these mirror raw API responses for a dev-only tool.
 */
export function earningsOverride(
	kind: 'referrals' | 'payout' | 'woopayments' | 'stores'
): unknown {
	const earnings = getPrototypeOverrides().earnings;
	if ( ! earnings ) {
		return undefined;
	}
	const scenario = earnings === 'none' ? undefined : EARNINGS_SCENARIOS[ earnings ];
	switch ( kind ) {
		case 'referrals':
			return scenario
				? [
						...scenario.referrals.map( ( [ email, current, previous ], index ) =>
							sampleReferral( index + 1, email, current, previous )
						),
						...( scenario.pendingReferrals ?? [] ).map( ( email, index ) =>
							sampleReferral( 50 + index, email, 0, 0, 'pending' )
						),
					]
				: [];
		case 'payout':
			return {
				total_amount: 0,
				total_commission: 0,
				start_date: '',
				end_date: '',
				next_payout_date: '',
				client_data: [],
			};
		case 'woopayments': {
			const sales = scenario?.storeSales;
			if ( ! scenario?.stores || ! sales ) {
				return { status: 'ok', data: null };
			}
			const current = woo( sales.current );
			return {
				status: 'ok',
				data: {
					total: woo( sales.total ),
					estimated: {
						...current,
						current_quarter: current,
						previous_quarter: woo( sales.previous ),
					},
					commission_eligible_sites: SAMPLE_STORES.slice( 0, scenario.stores ),
				},
			};
		}
		case 'stores':
			return SAMPLE_STORES.slice( 0, scenario?.stores ?? 0 ).map( ( blog_id ) => ( { blog_id } ) );
	}
}
