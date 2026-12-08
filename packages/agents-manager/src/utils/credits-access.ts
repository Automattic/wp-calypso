import { __, _n, sprintf } from '@wordpress/i18n';
import { formatCreditsShort } from './credits';
import type { CreditsPurchaseKind, CreditsPurchaseLink } from './live-credits';
import type { NoticeConfig } from '@automattic/agenttic-ui';

/** Who may buy, from the `/ai/credits` response. A turn's final update doesn't carry it. */
export interface CreditsAccess {
	canBuyCredits?: boolean;
	canUpgrade?: boolean;
	isStaging?: boolean;
}

/** Who to ask, or where credits come from, for people who can't buy for the site themselves. */
export type CreditsAskToUpgrade = 'site-admin' | 'production-site';

/** The call to action a credits notice shows, as Tracks events report it. */
export type CreditsCtaType = CreditsPurchaseKind | 'contact_admin' | 'none';

export interface CreditsPurchaseOptions {
	/** The first offer, Upgrade or Add credits, for someone checkout would sell it to. */
	purchaseUrl?: string;
	/** Which purchase `purchaseUrl` starts; set together with it. */
	purchaseKind?: CreditsPurchaseKind;
	/** Add credits as a second offer, after Upgrade. */
	topUpUrl?: string;
	askToUpgrade?: CreditsAskToUpgrade;
	/** The meter's details message, shown in place of the purchase button. */
	purchaseHint?: string;
}

/** A purchase link, shaped like the chat notice's link action so one object serves the notice and the meter. */
export interface CreditsPurchaseAction {
	label: string;
	href: string;
	target?: string;
	rel?: string;
	/** Runs before the link opens, for example to record the click. */
	onClick?: () => void;
}

/** Leaves out any flag that isn't a boolean, as from an older server or one that can't tell. */
export function parseCreditsAccess( data: unknown ): CreditsAccess {
	const {
		can_buy_credits: canBuyCredits,
		can_upgrade: canUpgrade,
		is_staging: isStaging,
	} = data && typeof data === 'object' ? ( data as Record< string, unknown > ) : {};
	return {
		canBuyCredits: typeof canBuyCredits === 'boolean' ? canBuyCredits : undefined,
		canUpgrade: typeof canUpgrade === 'boolean' ? canUpgrade : undefined,
		isStaging: typeof isStaging === 'boolean' ? isStaging : undefined,
	};
}

/**
 * What checkout would sell this person. Any site admin can buy a credits pack, but only the
 * plan buyer can upgrade, so on a plan that upgrades first the buyer gets Upgrade, then Add
 * credits, and other admins get Add credits. Everyone else is told to ask a site admin, and
 * nothing shows when the server doesn't say whether they can buy credits. A staging site
 * offers nothing and says its credits come from the production site.
 */
export function getCreditsPurchaseOptions(
	planPurchaseLink: CreditsPurchaseLink | undefined,
	topUpLink: CreditsPurchaseLink | undefined,
	access: CreditsAccess | undefined
): CreditsPurchaseOptions {
	if ( ! planPurchaseLink ) {
		return {};
	}
	if ( access?.isStaging ) {
		return {
			askToUpgrade: 'production-site',
			purchaseHint: __( 'Credits are shared with your production site.', __i18n_text_domain__ ),
		};
	}
	if ( access?.canBuyCredits === undefined ) {
		return {};
	}
	if ( ! access.canBuyCredits ) {
		return {
			askToUpgrade: 'site-admin',
			purchaseHint: __( 'Ask a site admin to add more.', __i18n_text_domain__ ),
		};
	}
	if ( planPurchaseLink.kind === 'upgrade' && access.canUpgrade === true ) {
		return {
			purchaseUrl: planPurchaseLink.url,
			purchaseKind: 'upgrade',
			topUpUrl: topUpLink?.url,
		};
	}
	const addCreditsLink = planPurchaseLink.kind === 'top_up' ? planPurchaseLink : topUpLink;
	return addCreditsLink ? { purchaseUrl: addCreditsLink.url, purchaseKind: 'top_up' } : {};
}

/** The Upgrade or Add credits button. It opens a new tab, so the chat and its draft stay. */
export function getCreditsPurchaseAction( {
	purchaseUrl,
	purchaseKind,
}: CreditsPurchaseOptions ): CreditsPurchaseAction | undefined {
	if ( ! purchaseUrl || ! purchaseKind ) {
		return undefined;
	}
	return {
		label:
			purchaseKind === 'top_up'
				? __( 'Add credits', __i18n_text_domain__ )
				: __( 'Upgrade', __i18n_text_domain__ ),
		href: purchaseUrl,
		target: '_blank',
		rel: 'noopener noreferrer',
	};
}

/** The call to action the notice shows: the purchase link, or who to ask. */
export function getCreditsCtaType(
	purchaseKind: CreditsPurchaseKind | undefined,
	askToUpgrade?: CreditsAskToUpgrade
): CreditsCtaType {
	if ( purchaseKind ) {
		return purchaseKind;
	}
	if ( askToUpgrade === 'site-admin' ) {
		return 'contact_admin';
	}

	return 'none';
}

/** The low, zero-balance or top-ups notice for site credits, with who to ask or where credits come from when the reader can't buy. */
export function getCreditsNoticeMessage(
	level: 'low' | 'out' | 'top_ups',
	remaining: number,
	askToUpgrade?: CreditsAskToUpgrade
): string {
	if ( level === 'out' ) {
		if ( askToUpgrade === 'site-admin' ) {
			return __(
				'You’ve used all your site credits. Ask a site admin to add more.',
				__i18n_text_domain__
			);
		}
		if ( askToUpgrade === 'production-site' ) {
			return __(
				'You’ve used all your site credits. Credits are shared with your production site.',
				__i18n_text_domain__
			);
		}
		return __( 'You’ve used all your site credits.', __i18n_text_domain__ );
	}
	if ( level === 'top_ups' ) {
		if ( askToUpgrade === 'site-admin' ) {
			return sprintf(
				/* translators: %s: top-up credits left in short form, e.g. "25k" */
				__( 'Now using top-ups: %s left. Ask a site admin to add more.', __i18n_text_domain__ ),
				formatCreditsShort( remaining )
			);
		}
		if ( askToUpgrade === 'production-site' ) {
			return sprintf(
				/* translators: %s: top-up credits left in short form, e.g. "25k" */
				__(
					'Now using top-ups: %s left. Credits are shared with your production site.',
					__i18n_text_domain__
				),
				formatCreditsShort( remaining )
			);
		}
		return sprintf(
			/* translators: %s: top-up credits left in short form, e.g. "25k" */
			__( 'Now using top-ups: %s left.', __i18n_text_domain__ ),
			formatCreditsShort( remaining )
		);
	}
	if ( askToUpgrade === 'site-admin' ) {
		return sprintf(
			/* translators: %s: site credits left in short form, e.g. "800" or "8.5k" */
			_n(
				'%s credit left. Ask a site admin to add more.',
				'%s credits left. Ask a site admin to add more.',
				remaining,
				__i18n_text_domain__
			),
			formatCreditsShort( remaining )
		);
	}
	if ( askToUpgrade === 'production-site' ) {
		return sprintf(
			/* translators: %s: site credits left in short form, e.g. "800" or "8.5k" */
			_n(
				'%s credit left. Credits are shared with your production site.',
				'%s credits left. Credits are shared with your production site.',
				remaining,
				__i18n_text_domain__
			),
			formatCreditsShort( remaining )
		);
	}
	return sprintf(
		/* translators: %s: site credits left in short form, e.g. "800" or "8.5k" */
		_n( '%s credit left.', '%s credits left.', remaining, __i18n_text_domain__ ),
		formatCreditsShort( remaining )
	);
}

/** The zero-balance notice, which stays until the balance changes. */
export function getCreditsOutNotice(
	remaining: number,
	askToUpgrade: CreditsAskToUpgrade | undefined,
	action: CreditsPurchaseAction | undefined,
	secondaryAction: CreditsPurchaseAction | undefined
): NoticeConfig {
	return {
		icon: false,
		message: getCreditsNoticeMessage( 'out', remaining, askToUpgrade ),
		action,
		secondaryAction,
		dismissible: false,
	};
}

/** Once plan credits are used up and top-ups pay for replies. The caller keeps whether it was closed. */
export function getCreditsTopUpsNotice(
	remaining: number,
	askToUpgrade: CreditsAskToUpgrade | undefined,
	action: CreditsPurchaseAction | undefined,
	secondaryAction: CreditsPurchaseAction | undefined,
	onDismiss: () => void
): NoticeConfig {
	return {
		icon: false,
		message: getCreditsNoticeMessage( 'top_ups', remaining, askToUpgrade ),
		action,
		secondaryAction,
		dismissible: true,
		onDismiss,
	};
}

/**
 * The card in the thread for a reply refused for no credits, with Add credits as its link, or
 * Upgrade and Add credits as two links for the plan buyer. Output in the turn means it isn't called
 * unsent: an edit may have landed. Someone who can't buy gets the title alone, or `hint` under
 * it when given; the composer's notice says who may buy.
 */
export function getCreditsRefusalNotice(
	action: CreditsPurchaseAction | undefined,
	hasTurnOutput: boolean,
	secondaryAction?: CreditsPurchaseAction,
	hint?: string
): NoticeConfig {
	let message = hint ?? '';
	if ( action && secondaryAction ) {
		message = __( 'Upgrade or add credits to keep working.', __i18n_text_domain__ );
	} else if ( action ) {
		message = __( 'Add credits to keep working.', __i18n_text_domain__ );
	}
	return {
		icon: false,
		title: hasTurnOutput
			? __( 'Your request didn’t complete', __i18n_text_domain__ )
			: __( 'Your message wasn’t sent', __i18n_text_domain__ ),
		message,
		action,
		...( action && secondaryAction && { secondaryAction } ),
		dismissible: false,
	};
}

/** After a reply refused for no credits, once the balance is above 0 again, with Try again where the chat can resend. */
export function getCreditsBackNotice( action?: NoticeConfig[ 'action' ] ): NoticeConfig {
	return {
		icon: false,
		message: __( 'Your site has credits again.', __i18n_text_domain__ ),
		action,
		dismissible: false,
	};
}
