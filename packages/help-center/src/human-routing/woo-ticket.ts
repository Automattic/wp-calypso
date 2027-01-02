import { getWooEmergencyTags, normalizeStoreUrl, WOO_CORE_PRODUCT_SLUG } from './woo-handoff';
import type { HumanRoutingFlags, HumanSupportQuestionType } from './types';
import type { WooHandoffProduct, WooHandoffStore } from './woo-handoff';
import type { Message } from '@automattic/odie-client';

/** The support form's categories, which set the ticket's Zendesk fields and subject prefix. */
export type WooTicketHelpCategory =
	'broken' | 'before-buy' | 'start-scale-store' | 'account' | 'vendor';

/** The body of WooCommerce.com's `POST /wccom/support-form/create-ticket`, as the support form sends it. */
export type WooTicketRequest = {
	subject: string;
	message: string;
	helpCategory: WooTicketHelpCategory;
	productSlug?: string;
	websiteOption?: 'connected-site' | 'manual-site';
	websiteURL?: string;
	connectedSiteID?: number;
	isSiteOffline?: boolean;
	/** Lets a technical ticket through without a System Status Report, tagged `woo_ssr_unavailable`. */
	isSsrUnavailable?: boolean;
	/** A System Status Report the merchant pasted. WooCommerce.com rejects the ticket if it's invalid. */
	SSR?: string;
	/** The account ticket's topic, which WooCommerce.com shows as the ticket's Topic. */
	accountHelpTopic?: string;
	tags: string[];
	aiChatId?: number;
};

export type WooTicketPlan = {
	request: WooTicketRequest;
	/**
	 * Set when the ticket should carry the connected store's System Status Report: refresh it with
	 * `get-ssr` first, and send `fallback` instead if the refresh fails.
	 */
	ssr: { siteId: number; fallback: WooTicketRequest } | null;
};

/** The Woo preset gives the Help Center's chats this Zendesk tag. Tickets don't get it, so it's added here. */
export const WOO_HELP_CENTER_TAG = 'woo_support_flow_help_center';

/** Tells Zendesk a ticket is about a charge the merchant doesn't recognize (row 2). */
const WOO_UNKNOWN_CHARGE_TAG = 'woo_unknown_charge';

/** The support form's account topic for the same request, so the ticket reads the same. */
const WOO_UNKNOWN_CHARGE_TOPIC = 'I need help with an unrecognized charge.';
/**
 * Why a request that would have started a chat gets a ticket. The tag lets HEs find, and answer first,
 * the tickets that were chats, and keeps planned closures apart from times nobody was online. While
 * chat is off, an emergency that would have been a ticket anyway gets `woo_chat_off` too.
 */
const WOO_CHAT_FALLBACK_TAGS = {
	'chat-off': 'woo_chat_off',
	'no-he-online': 'woo_no_he_online',
} as const;

export type WooChatFallback = keyof typeof WOO_CHAT_FALLBACK_TAGS;

const HELP_CATEGORIES: Record< HumanSupportQuestionType, WooTicketHelpCategory > = {
	'technical-support': 'broken',
	'pre-sales': 'before-buy',
	'start-scale-store': 'start-scale-store',
	account: 'account',
	'marketplace-vendor': 'vendor',
};

const SUBJECT_LENGTH = 100;
const TRANSCRIPT_LENGTH = 8000;

/** Without a question, the bot's flags sent the request here, and an unknown charge is an account matter. */
export const getWooTicketHelpCategory = (
	question: HumanSupportQuestionType | null
): WooTicketHelpCategory => ( question ? HELP_CATEGORIES[ question ] : 'account' );

// Messages loaded from the AI chat's history have no `type`. Only those sent from the page do.
const getText = ( message: Message ) =>
	( ! message.type || message.type === 'message' ) && typeof message.content === 'string'
		? message.content.trim()
		: '';

const truncate = ( text: string, length: number ) =>
	text.length > length ? `${ text.slice( 0, length - 1 ).trimEnd() }…` : text;

function getSubject( messages: Message[] ) {
	const first = messages.find( ( message ) => message.role === 'user' && getText( message ) );

	return first
		? truncate( getText( first ).replace( /\s+/g, ' ' ), SUBJECT_LENGTH )
		: 'Help Center request';
}

function getMessage( {
	messages,
	odieId,
	storeUrl,
	note,
}: {
	messages: Message[];
	odieId: number | null;
	storeUrl: string | null;
	note: string | null;
} ) {
	const header = [
		'Sent from the Help Center on WooCommerce.com, after a chat with the AI assistant.',
		odieId ? `AI chat: ${ odieId }` : null,
		storeUrl ? `Store: ${ storeUrl }` : null,
		note,
	].filter( Boolean );

	const transcript = messages
		.filter( getText )
		.map(
			( message ) => `${ message.role === 'user' ? 'Merchant' : 'AI' }: ${ getText( message ) }`
		)
		.join( '\n\n' );

	// The end of the chat is where the merchant asked for a person, so keep that part.
	const cappedTranscript =
		transcript.length > TRANSCRIPT_LENGTH
			? `…${ transcript.slice( -TRANSCRIPT_LENGTH ) }`
			: transcript;

	return [ header.join( '\n' ), cappedTranscript ].filter( Boolean ).join( '\n\n---\n\n' );
}

/**
 * How the ticket names the store, and whether it carries the store's System Status Report, as the
 * support form decides. WooCommerce.com never pulls the report for a vendor's ticket, so the
 * merchant pastes one instead (`withPastedSsr`).
 */
function getWebsite( {
	helpCategory,
	store,
	url,
	product,
	isSiteDown,
}: {
	helpCategory: WooTicketHelpCategory;
	store: WooHandoffStore | null;
	url: string | null;
	product: WooHandoffProduct | null;
	isSiteDown: boolean;
} ): {
	fields: Partial< WooTicketRequest >;
	ssr: { siteId: number; fields: Partial< WooTicketRequest > } | null;
} {
	if ( ! url || ( helpCategory !== 'broken' && helpCategory !== 'before-buy' ) ) {
		return { fields: {}, ssr: null };
	}

	if ( helpCategory === 'before-buy' ) {
		return { fields: { websiteOption: 'manual-site', websiteURL: url }, ssr: null };
	}

	const manual: Partial< WooTicketRequest > = {
		websiteOption: 'manual-site',
		websiteURL: url,
		...( isSiteDown ? { isSiteOffline: true } : { isSsrUnavailable: true } ),
	};

	if ( isSiteDown || ! store?.id || product?.supportType === 'third_party' ) {
		return { fields: manual, ssr: null };
	}

	return {
		fields: { websiteOption: 'connected-site', connectedSiteID: store.id, websiteURL: url },
		ssr: { siteId: store.id, fields: manual },
	};
}

/**
 * The ticket for a request the who-gets-a-human table sends to a ticket or a vendor (WOOPUBR-2404),
 * built from the merchant's answers, the bot's flags and the AI chat.
 */
export function getWooTicketPlan( {
	question,
	product,
	store,
	storeUrl,
	flags,
	chat,
	hasMerchantData,
	chatFallback = null,
}: {
	question: HumanSupportQuestionType | null;
	product: WooHandoffProduct | null;
	/** The connected store the merchant picked, if they picked one. */
	store: WooHandoffStore | null;
	/** The picked store's URL, or the address typed for another site. */
	storeUrl: string | null;
	flags: HumanRoutingFlags;
	chat: { odieId?: number | null; messages: Message[] };
	hasMerchantData: boolean;
	/** Set when the request would have started a chat, or is an emergency while chat is off. */
	chatFallback?: WooChatFallback | null;
} ): WooTicketPlan {
	const helpCategory = getWooTicketHelpCategory( question );
	const url = storeUrl ? normalizeStoreUrl( storeUrl ) : null;
	// Without a product, technical support goes to Core: WooCommerce.com didn't send the merchant's
	// products, or the merchant's product isn't among them.
	const isCoreFallback = helpCategory === 'broken' && ! product;
	let note = null;
	if ( isCoreFallback ) {
		note = hasMerchantData
			? "The merchant's product isn't in their WooCommerce.com product list, so this ticket is filed under WooCommerce Core."
			: "WooCommerce.com didn't send the merchant's products, so this ticket is filed under WooCommerce Core.";
	}
	const website = getWebsite( {
		helpCategory,
		store,
		url,
		product,
		isSiteDown: flags.isEmergency && flags.emergencyType === 'site_down',
	} );

	const common: WooTicketRequest = {
		subject: getSubject( chat.messages ),
		message: getMessage( {
			messages: chat.messages,
			odieId: chat.odieId ?? null,
			storeUrl: url,
			note,
		} ),
		helpCategory,
		...( helpCategory === 'broken' && {
			productSlug: product?.slug ?? WOO_CORE_PRODUCT_SLUG,
		} ),
		...( flags.isUnknownCharge && { accountHelpTopic: WOO_UNKNOWN_CHARGE_TOPIC } ),
		tags: [
			WOO_HELP_CENTER_TAG,
			...getWooEmergencyTags( flags ),
			...( flags.isUnknownCharge ? [ WOO_UNKNOWN_CHARGE_TAG ] : [] ),
			...( chatFallback ? [ WOO_CHAT_FALLBACK_TAGS[ chatFallback ] ] : [] ),
		],
		...( chat.odieId && { aiChatId: chat.odieId } ),
	};

	return {
		request: { ...common, ...website.fields },
		ssr: website.ssr && {
			siteId: website.ssr.siteId,
			fallback: { ...common, ...website.ssr.fields },
		},
	};
}

/**
 * Sends the System Status Report the merchant pasted with a technical ticket that has none, or marks
 * their store as offline when they can't get one. Without the unavailable flag, WooCommerce.com
 * rejects a report it can't read instead of dropping it, so the merchant can fix it.
 */
export function withPastedSsr(
	plan: WooTicketPlan,
	{ pastedSsr, isSiteOffline }: { pastedSsr: string; isSiteOffline: boolean }
): WooTicketPlan {
	const ssr = pastedSsr.trim();
	if ( ! plan.request.isSsrUnavailable || ( ! ssr && ! isSiteOffline ) ) {
		return plan;
	}

	const { isSsrUnavailable, ...request } = plan.request;

	return {
		...plan,
		request: { ...request, ...( isSiteOffline ? { isSiteOffline } : { SSR: ssr } ) },
	};
}
