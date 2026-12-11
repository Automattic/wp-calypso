import { __, sprintf } from '@wordpress/i18n';
import { OPEN_CHAT_URL_PARAM, ORCHESTRATOR_AGENT_ID, ORCHESTRATOR_AGENT_URL } from '../constants';
import { getActiveSessionId } from './agent-session';
import { CALYPSO_HOSTS } from './session-handoff';
import type { CreditsPlanTier, CreditsStatus } from './credits';
import type { UseAgentChatConfig } from '@automattic/agenttic-client';
import type { AgentsManagerSite } from '@automattic/data-stores';

/** The opted-in allowance draft's terminal result.ai_credits contract. */
export interface CreditSnapshot {
	schema_version: 1;
	policy_id: 'wpcom-site-monthly-v1' | 'wpcom-site-plan-period-v1';
	cost_version: 'provider-cost-v1';
	accounting_mode: 'provider_cost';
	reason: 'wpcom_site_plan';
	eligible: true;
	preview: true;
	enforcement: 'site_allowance';
	blog_id: number;
	plan_tier?: CreditsPlanTier;
	credits_limit: number;
	credits_used: number;
	credits_remaining: number;
	/** Plan and top-up credits left together; absent from older snapshots. */
	credits_available?: number;
	/**
	 * The top-up fields come together, only on sites enrolled in top-ups.
	 * Purchased and remaining are null when purchases are unreadable.
	 */
	top_up_credits_purchased?: number | null;
	/** All-time usage: top-ups never reset. */
	top_up_credits_used?: number;
	top_up_credits_remaining?: number | null;
	/**
	 * The next plan up with more monthly credits, and that allowance. Both or neither: absent on Business and
	 * Commerce, since no plan has more credits, and from older snapshots.
	 */
	upgrade_plan_tier?: string;
	upgrade_credits_limit?: number;
	/** That plan's name in the user's language, e.g. "Premium", when the server can name it. */
	upgrade_plan_name?: string;
	exhausted: boolean;
	blocked: boolean;
	resets_at: string;
}

function isUtcTimestamp( value: unknown ): value is string {
	return (
		typeof value === 'string' &&
		/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|\+00:00)$/.test( value ) &&
		Number.isFinite( Date.parse( value ) ) &&
		new Date( value ).toISOString() === value.replace( /(?:Z|\+00:00)$/, '.000Z' )
	);
}

function isCreditAmount( value: unknown ): value is number {
	return typeof value === 'number' && Number.isSafeInteger( value ) && value >= 0;
}

/** Drops an upgrade with no more credits than the site has now: the offer sells the upgrade on its credits. */
function parseUpgrade(
	snapshot: Record< string, unknown >,
	limit: number
): Pick< CreditSnapshot, 'upgrade_plan_tier' | 'upgrade_credits_limit' | 'upgrade_plan_name' > {
	const {
		upgrade_plan_tier: planTier,
		upgrade_credits_limit: credits,
		upgrade_plan_name: planName,
	} = snapshot;
	if (
		typeof planTier !== 'string' ||
		! planTier ||
		! isCreditAmount( credits ) ||
		credits <= limit
	) {
		return {};
	}
	const name = typeof planName === 'string' ? planName.trim() : '';
	return {
		upgrade_plan_tier: planTier,
		upgrade_credits_limit: credits,
		...( name ? { upgrade_plan_name: name } : {} ),
	};
}

/**
 * Keeps top-ups only when each field is readable and their balance adds up to the
 * combined balance. Anything else drops them, which hides their row but keeps the plan balance.
 */
function parseTopUps(
	snapshot: Record< string, unknown >,
	planRemaining: number,
	available: number
): Pick<
	CreditSnapshot,
	'top_up_credits_purchased' | 'top_up_credits_used' | 'top_up_credits_remaining'
> {
	const {
		top_up_credits_purchased: purchased,
		top_up_credits_used: used,
		top_up_credits_remaining: remaining,
	} = snapshot;
	if (
		! isCreditAmount( used ) ||
		( purchased !== null && ! isCreditAmount( purchased ) ) ||
		( remaining !== null &&
			( ! isCreditAmount( remaining ) || available !== planRemaining + remaining ) )
	) {
		return {};
	}
	return {
		top_up_credits_purchased: purchased,
		top_up_credits_used: used,
		top_up_credits_remaining: remaining,
	};
}

/** Missing or unreadable allowance metadata is unknown, never a zero balance. */
export function parseCreditSnapshot( value: unknown, siteId: number ): CreditSnapshot | undefined {
	if ( ! value || typeof value !== 'object' ) {
		return undefined;
	}
	const snapshot = value as Record< string, unknown >;
	const {
		credits_limit: limit,
		credits_used: used,
		credits_remaining: remaining,
		// An older snapshot has no combined balance, so its balance is the plan's.
		credits_available: available = remaining,
	} = snapshot;
	if (
		snapshot.schema_version !== 1 ||
		( snapshot.policy_id !== 'wpcom-site-monthly-v1' &&
			snapshot.policy_id !== 'wpcom-site-plan-period-v1' ) ||
		snapshot.cost_version !== 'provider-cost-v1' ||
		snapshot.accounting_mode !== 'provider_cost' ||
		snapshot.reason !== 'wpcom_site_plan' ||
		snapshot.eligible !== true ||
		snapshot.preview !== true ||
		snapshot.enforcement !== 'site_allowance' ||
		snapshot.blog_id !== siteId ||
		! [ limit, used, remaining, available ].every( isCreditAmount ) ||
		typeof limit !== 'number' ||
		limit <= 0 ||
		typeof used !== 'number' ||
		typeof remaining !== 'number' ||
		typeof available !== 'number' ||
		remaining !== Math.max( 0, limit - used ) ||
		available < remaining ||
		snapshot.exhausted !== ( available === 0 ) ||
		typeof snapshot.blocked !== 'boolean' ||
		( snapshot.blocked && ! snapshot.exhausted ) ||
		! isUtcTimestamp( snapshot.resets_at )
	) {
		return undefined;
	}
	const {
		plan_tier: planTier,
		top_up_credits_purchased,
		top_up_credits_used,
		top_up_credits_remaining,
		upgrade_plan_tier,
		upgrade_credits_limit,
		upgrade_plan_name,
		...balance
	} = snapshot;
	const isKnownTier =
		planTier === 'personal' ||
		planTier === 'premium' ||
		planTier === 'business' ||
		planTier === 'commerce';
	return {
		...balance,
		...( isKnownTier ? { plan_tier: planTier } : {} ),
		...parseTopUps( snapshot, remaining, available ),
		...parseUpgrade( snapshot, limit ),
	} as CreditSnapshot;
}

export function getLiveCreditSiteId(
	siteKey: string,
	config: UseAgentChatConfig
): number | undefined {
	const siteId = Number( siteKey );
	return config.agentId === ORCHESTRATOR_AGENT_ID &&
		config.agentUrl === ORCHESTRATOR_AGENT_URL &&
		Number.isSafeInteger( siteId ) &&
		siteId > 0
		? siteId
		: undefined;
}

/** The meter's status for a valid allowance snapshot, so other chats can show the same balance. */
export function parseLiveCreditsStatus(
	value: unknown,
	siteId: number,
	locale: string
): CreditsStatus | undefined {
	const snapshot = parseCreditSnapshot( value, siteId );
	return snapshot && buildLiveCreditsStatus( snapshot, locale );
}

/** The reset date as the credits UI shows it: month and day in UTC, in the chat's language. */
function formatCreditsResetDate( resetsAt: string, locale: string ): string {
	const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', timeZone: 'UTC' };
	try {
		return new Date( resetsAt ).toLocaleDateString( locale, options );
	} catch {
		return new Date( resetsAt ).toLocaleDateString( 'en', options );
	}
}

export function buildLiveCreditsStatus( snapshot: CreditSnapshot, locale: string ): CreditsStatus {
	const percent = ( 100 * snapshot.credits_remaining ) / snapshot.credits_limit;
	const {
		top_up_credits_purchased: topUpsPurchased,
		top_up_credits_remaining: topUpsRemaining,
		upgrade_plan_tier: upgradePlanTier,
		upgrade_credits_limit: upgradeCredits,
		upgrade_plan_name: upgradePlanName,
	} = snapshot;
	const resetDate = formatCreditsResetDate( snapshot.resets_at, locale );
	return {
		plan: 'paid',
		...( snapshot.plan_tier ? { planTier: snapshot.plan_tier } : {} ),
		...( upgradePlanTier && upgradeCredits
			? {
					upgrade: {
						monthlyCredits: upgradeCredits,
						...( upgradePlanName ? { planName: upgradePlanName } : {} ),
					},
				}
			: {} ),
		percent,
		remaining: snapshot.credits_available ?? snapshot.credits_remaining,
		pools: [
			{
				id: 'plan',
				label: __( 'Monthly plan', __i18n_text_domain__ ),
				percent,
				remaining: snapshot.credits_remaining,
				total: snapshot.credits_limit,
				dateLabel: sprintf(
					/* translators: %s: the server-provided reset date, formatted in UTC. */
					__( 'Resets %s (UTC)', __i18n_text_domain__ ),
					resetDate
				),
			},
			// No top-ups pool for a site that never bought top-ups, or whose purchases are unreadable.
			...( ( topUpsPurchased ?? 0 ) > 0 && typeof topUpsRemaining === 'number'
				? [
						{
							id: 'topups' as const,
							label: __( 'Top-ups', __i18n_text_domain__ ),
							remaining: topUpsRemaining,
						},
					]
				: [] ),
		],
	};
}

/** Tags purchases from the credits prompts. Checkout copies it onto the purchase, and Tracks events send it as `ref`. */
export const CREDITS_UPGRADE_SOURCE = 'wp_ai_credits';

/** The store's AI credits product. Kept here because this package doesn't depend on `@automattic/api-core`. */
const CREDITS_TOP_UP_PRODUCT = 'ai-credits-lifetime';

/** Credits one Add credits click buys: one pack, with no amount picker. */
export const CREDITS_TOP_UP_AMOUNT = 100000;

/** A plan upgrade, or a credits pack. Tracks events send it as `cta_type`. */
export type CreditsPurchaseKind = 'upgrade' | 'top_up';

export interface CreditsPurchaseLink {
	kind: CreditsPurchaseKind;
	url: string;
}

// Upgrading is the better deal on the lower plans. Business and Commerce buy a
// credits pack instead, and Commerce has no plan to upgrade to.
const CREDITS_PURCHASE_KIND_BY_TIER: Record< CreditsPlanTier, CreditsPurchaseKind > = {
	personal: 'upgrade',
	premium: 'upgrade',
	business: 'top_up',
	commerce: 'top_up',
};

/** The address with the chat open on arrival, without checkout's `plan_upgraded`, which would show Jetpack's upgrade notice again. */
function getReturnUrl( href: string ): string {
	const url = new URL( href );
	url.searchParams.delete( 'plan_upgraded' );
	url.searchParams.set( OPEN_CHAT_URL_PARAM, 'true' );
	return url.href;
}

/** The Calypso route that opens the same editor in wp-admin, or else the site's home. */
function getCalypsoReturnUrl( siteFragment: string, page: URL ): string {
	const postId = page.searchParams.get( 'post' );
	if ( postId !== null ) {
		return getReturnUrl(
			`https://wordpress.com/post/${ siteFragment }/${ encodeURIComponent( postId ) }`
		);
	}
	if ( page.pathname.endsWith( '/wp-admin/site-editor.php' ) ) {
		return getReturnUrl( `https://wordpress.com/site-editor/${ siteFragment }${ page.search }` );
	}
	return getReturnUrl( `https://wordpress.com/home/${ siteFragment }` );
}

/**
 * Returns checkout to the page Add credits was clicked on. `cancel_to` takes only Calypso and
 * Dashboard pages, while `checkoutBackUrl` and `redirect_to` also take the site's own host, where
 * a wp-admin page keeps its address. Other pages, or a site given by ID, return through Calypso.
 */
function getCreditsReturnQuery(
	site: string | number,
	siteFragment: string
): { redirect_to: string; cancel_to: string; checkoutBackUrl?: string } {
	const page = new URL( window.location.href );
	if ( CALYPSO_HOSTS.includes( page.hostname ) ) {
		const returnUrl = getReturnUrl( page.href );
		return { redirect_to: returnUrl, cancel_to: returnUrl };
	}

	const calypsoReturnUrl = getCalypsoReturnUrl( siteFragment, page );
	if ( page.hostname === site && page.pathname.startsWith( '/wp-admin/' ) ) {
		const returnUrl = getReturnUrl( page.href );
		return { redirect_to: returnUrl, cancel_to: calypsoReturnUrl, checkoutBackUrl: returnUrl };
	}
	return { redirect_to: calypsoReturnUrl, cancel_to: calypsoReturnUrl };
}

/** An empty ID, or the Tracks standard's `none` for a missing one, names no session. */
function getAiSessionQuery( aiSessionId?: string ): { ai_session_id?: string } {
	return aiSessionId && aiSessionId !== 'none' ? { ai_session_id: aiSessionId } : {};
}

/** The checkout for one credits pack, which any site can buy whatever its plan. */
export function getTopUpPurchaseLink(
	site: string | number,
	aiSessionId?: string
): CreditsPurchaseLink {
	const siteFragment = encodeURIComponent( site );
	const query = new URLSearchParams( {
		source: CREDITS_UPGRADE_SOURCE,
		...getAiSessionQuery( aiSessionId ),
		...getCreditsReturnQuery( site, siteFragment ),
	} );
	return {
		kind: 'top_up',
		url: `https://wordpress.com/checkout/${ siteFragment }/${ CREDITS_TOP_UP_PRODUCT }:-q-${ CREDITS_TOP_UP_AMOUNT }?${ query }`,
	};
}

/**
 * The plans page or the credits pack checkout, by the site's plan. Calypso's
 * plans and checkout routes take the site's domain or its ID. Add credits returns to
 * the page it was clicked on, with the chat open. Pass the
 * `ai_session_id` the chat's click event sends, so checkout can save it on the purchase.
 */
export function getCreditsPurchaseLink(
	status: CreditsStatus,
	site: string | number,
	aiSessionId?: string
): CreditsPurchaseLink | undefined {
	const kind = status.planTier && CREDITS_PURCHASE_KIND_BY_TIER[ status.planTier ];
	if ( ! kind ) {
		return undefined;
	}

	if ( kind === 'upgrade' ) {
		// No return address: the plans page passes `redirect_to` on to checkout, which then
		// skips its own pages after a plan purchase. Only the plans page's downgrade and
		// renewal buttons read `cancel_to`.
		const query = new URLSearchParams( {
			source: CREDITS_UPGRADE_SOURCE,
			...getAiSessionQuery( aiSessionId ),
		} );
		return { kind, url: `https://wordpress.com/plans/${ encodeURIComponent( site ) }?${ query }` };
	}

	return getTopUpPurchaseLink( site, aiSessionId );
}

/** The site's domain when it is the one the authenticated balance belongs to. */
function getLiveCreditsSiteDomain(
	siteId: number | undefined,
	site?: AgentsManagerSite | null
): string | undefined {
	if (
		! siteId ||
		Number( site?.ID ) !== siteId ||
		! site?.domain.trim() ||
		[ '.', '..' ].includes( site.domain )
	) {
		return undefined;
	}
	return site.domain;
}

/**
 * Bind the purchase destination to the same site as the authenticated balance, and
 * to the session the credits Tracks events send as `ai_session_id`.
 */
export function getLiveCreditsPurchaseLink(
	status: CreditsStatus,
	siteId: number | undefined,
	site?: AgentsManagerSite | null
): CreditsPurchaseLink | undefined {
	const domain = getLiveCreditsSiteDomain( siteId, site );
	return domain ? getCreditsPurchaseLink( status, domain, getActiveSessionId() ) : undefined;
}

/** The credits pack checkout, bound to the balance's site as `getLiveCreditsPurchaseLink()` is. */
export function getLiveCreditsTopUpLink(
	siteId: number | undefined,
	site?: AgentsManagerSite | null
): CreditsPurchaseLink | undefined {
	const domain = getLiveCreditsSiteDomain( siteId, site );
	return domain ? getTopUpPurchaseLink( domain, getActiveSessionId() ) : undefined;
}
