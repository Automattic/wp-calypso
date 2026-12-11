export type OfferCategory = 'limited-time' | 'discount' | 'promotion';

/** Colour world for an offer's creative. See `components/offer-creative/style.scss`. */
export type BannerMode = 'trial' | 'smart';

export type OfferTheme = 'blue' | 'ink' | 'paper' | 'sand';

/** Which ad layout draws an offer. Each one is its own composition, not a recolour. */
export type OfferCreativeKind =
	'trial' | 'plan' | 'terms' | 'backup' | 'mailbox' | 'domain' | 'storage' | 'renew';

/** The site an offer is shown for, when it is shown for one. */
export interface OfferSite {
	name: string;
	url: string;
	planName: string;
}

export interface Offer {
	id: string;
	category: OfferCategory;
	theme: OfferTheme;
	creative: OfferCreativeKind;
	/** PLACEHOLDER prices for a `plan` creative. */
	pricing?: { plan: string; was: string; now: string };
	/** Small label above the headline, e.g. "Limited-time offer". */
	eyebrow: string;
	headline: string;
	/** The big number on the seal, e.g. "40%" or "FREE". */
	discountLabel: string;
	/** The word under the big number, e.g. "off" or "domain". */
	discountNote: string;
	summary: string;
	perks: string[];
	ctaLabel: string;
	coupon?: string;
	/** WordPress.com path the call to action opens. */
	path: string;
	/** How long a freshly reset prototype gives this offer before it ends. */
	durationHours: number;
	/**
	 * An always-on offer. It has no countdown: it shows how many people claimed it recently.
	 * PLACEHOLDER numbers in the prototype; production would read them from billing.
	 */
	evergreen?: { sites: number; days: number; what: string };
}

/** The surfaces the prototype lights up. Each can be switched off from the prototype panel. */
export type OfferSurface = 'home' | 'offersPage' | 'notification' | 'splash';

/** Where an open offer dialog came from. */
export type OfferDialogSource = 'splash' | 'notification';

export interface OffersPrototypeState {
	surfaces: Record< OfferSurface, boolean >;
	featuredOfferId: string;
	/** Epoch milliseconds at which each offer ends. */
	deadlines: Record< string, number >;
	splashSeen: boolean;
	/** When true the splash shows on every page load, not only the first visit. */
	splashEveryLoad: boolean;
	/** The bell has been looked at. */
	notificationSeen: boolean;
	/** The offer's row in the panel has been opened. */
	notificationRead: boolean;
	notificationDismissed: boolean;
	bannerDismissed: boolean;
	/** Promote an offer only when this account has a reason for one, rather than always. */
	relevantOnly: boolean;
	/** What the Home banner promotes: the free trial, or the best fit for the account. */
	bannerMode: BannerMode;
	/** How many page loads have shown the Home banner. It retires after a few. */
	bannerViews: number;
	/** This page load has been counted in `bannerViews`. Not stored. */
	bannerCounted: boolean;
	/** Which dialog is open right now. Not persisted. */
	dialogSource: OfferDialogSource | null;
	/** The splash has been shown on this page load, so Home does not repeat its offer. Not stored. */
	splashShown: boolean;
}
