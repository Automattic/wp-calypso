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
	welcomeBandClosed?: boolean;
	earnings?: 'none' | 'few' | 'partner' | 'sample';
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
	const next: Agency = { ...agency };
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
	const sample = earnings === 'sample';
	const few = earnings === 'few';
	const partner = earnings === 'partner';
	switch ( kind ) {
		case 'referrals':
			if ( partner ) {
				return [
					sampleReferral( 1, 'hello@corner-bakery.example', 60, 55 ),
					sampleReferral( 2, 'team@ridgeline.example', 30, 25 ),
					sampleReferral( 3, 'owner@harbor.example', 0, 0, 'pending' ),
				];
			}
			if ( few ) {
				return [
					// $40 a month in Jetpack and Woo extensions since September, at 50% commission.
					sampleReferral( 1, 'hello@corner-bakery.example', 60, 20 ),
					sampleReferral( 2, 'owner@harbor.example', 0, 0, 'pending' ),
				];
			}
			return sample
				? [
						sampleReferral( 1, 'ops@bluefin.example', 186, 140 ),
						sampleReferral( 2, 'hello@corner-bakery.example', 94, 88 ),
						sampleReferral( 3, 'team@ridgeline.example', 61, 0 ),
						sampleReferral( 4, 'owner@harbor.example', 0, 0, 'pending' ),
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
		case 'woopayments':
			if ( partner ) {
				// One store: $184,000 in sales this year, at 5 bps.
				return {
					status: 'ok',
					data: {
						total: { payout: 92, tpv: 184000, transactions: 2400 },
						estimated: {
							payout: 30,
							tpv: 60000,
							transactions: 790,
							current_quarter: { payout: 30, tpv: 60000, transactions: 790 },
							previous_quarter: { payout: 28, tpv: 55000, transactions: 720 },
						},
						commission_eligible_sites: SAMPLE_STORES.slice( 0, 1 ),
					},
				};
			}
			if ( few ) {
				// One new client store since September, at 5 bps: $12,000 in Q3, $32,000 so far in Q4.
				return {
					status: 'ok',
					data: {
						total: { payout: 22, tpv: 44000, transactions: 610 },
						estimated: {
							payout: 16,
							tpv: 32000,
							transactions: 440,
							current_quarter: { payout: 16, tpv: 32000, transactions: 440 },
							previous_quarter: { payout: 6, tpv: 12000, transactions: 170 },
						},
						commission_eligible_sites: SAMPLE_STORES.slice( 0, 1 ),
					},
				};
			}
			return sample
				? {
						status: 'ok',
						data: {
							total: { payout: 642, tpv: 1284000, transactions: 9310 },
							estimated: {
								payout: 214,
								tpv: 428000,
								transactions: 3100,
								current_quarter: { payout: 214, tpv: 428000, transactions: 3100 },
								previous_quarter: { payout: 198, tpv: 396000, transactions: 2870 },
							},
							commission_eligible_sites: SAMPLE_STORES,
						},
					}
				: { status: 'ok', data: null };
		case 'stores':
			if ( few || partner ) {
				return SAMPLE_STORES.slice( 0, 1 ).map( ( blog_id ) => ( { blog_id } ) );
			}
			return sample ? SAMPLE_STORES.map( ( blog_id ) => ( { blog_id } ) ) : [];
	}
}
