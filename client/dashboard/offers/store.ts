import { useSyncExternalStore } from 'react';
import { DEFAULT_FEATURED_OFFER_ID, getOffers } from './data';
import type { BannerMode, OfferDialogSource, OfferSurface, OffersPrototypeState } from './types';

/**
 * Local state for the offers prototype. It lives in `localStorage`, so what the prototype panel
 * sets survives a reload, and a "first visit" can be replayed on demand. Nothing is sent to a
 * server.
 */

const STORAGE_KEY = 'msd_offers_prototype_v3';
const HOUR_MS = 60 * 60 * 1000;

export function createInitialState( now = Date.now() ): OffersPrototypeState {
	return {
		surfaces: { home: true, offersPage: true, notification: true, splash: false },
		featuredOfferId: DEFAULT_FEATURED_OFFER_ID,
		deadlines: Object.fromEntries(
			getOffers().map( ( offer ) => [ offer.id, now + offer.durationHours * HOUR_MS ] )
		),
		splashSeen: false,
		splashEveryLoad: false,
		notificationSeen: false,
		notificationRead: false,
		notificationDismissed: false,
		bannerDismissed: false,
		relevantOnly: true,
		bannerMode: 'smart',
		bannerViews: 0,
		bannerCounted: false,
		dialogSource: null,
		splashShown: false,
	};
}

function readStoredState(): OffersPrototypeState {
	const initial = createInitialState();
	try {
		const raw = window.localStorage.getItem( STORAGE_KEY );
		if ( ! raw ) {
			return initial;
		}
		const stored = JSON.parse( raw ) as Partial< OffersPrototypeState >;
		return {
			...initial,
			...stored,
			surfaces: { ...initial.surfaces, ...stored.surfaces },
			deadlines: { ...initial.deadlines, ...stored.deadlines },
			// A dialog never reopens by itself after a reload.
			dialogSource: null,
			splashShown: false,
			bannerCounted: false,
			// Demo mode: every load counts as a first visit.
			splashSeen: stored.splashEveryLoad ? false : ( stored.splashSeen ?? initial.splashSeen ),
		};
	} catch {
		return initial;
	}
}

function persist( state: OffersPrototypeState ) {
	try {
		const { dialogSource, splashShown, bannerCounted, ...rest } = state; // eslint-disable-line @typescript-eslint/no-unused-vars
		window.localStorage.setItem( STORAGE_KEY, JSON.stringify( rest ) );
	} catch {
		// Storage can be unavailable (private mode, quota). The prototype still works for the session.
	}
}

let state: OffersPrototypeState | undefined;
const listeners = new Set< () => void >();

function getState(): OffersPrototypeState {
	state ??= readStoredState();
	return state;
}

function setState( update: ( current: OffersPrototypeState ) => OffersPrototypeState ) {
	state = update( getState() );
	persist( state );
	listeners.forEach( ( listener ) => listener() );
}

function subscribe( listener: () => void ) {
	listeners.add( listener );
	return () => {
		listeners.delete( listener );
	};
}

export function getOffersPrototypeState() {
	return getState();
}

/** Drops the cached state so the next read comes from storage again. For tests. */
export function resetOffersPrototypeStoreForTests() {
	state = undefined;
	listeners.clear();
}

export function useOffersPrototype(): OffersPrototypeState {
	return useSyncExternalStore( subscribe, getState, getState );
}

export const offersPrototypeActions = {
	setSurface( surface: OfferSurface, enabled: boolean ) {
		setState( ( current ) => ( {
			...current,
			surfaces: { ...current.surfaces, [ surface ]: enabled },
		} ) );
	},

	/**
	 * Picking an offer by hand takes over from the account's own pick, and shows the splash again
	 * with it, so the change can be seen straight away.
	 */
	setFeaturedOffer( featuredOfferId: string ) {
		setState( ( current ) => ( {
			...current,
			featuredOfferId,
			relevantOnly: false,
			...( current.surfaces.splash ? { splashSeen: false, dialogSource: 'splash' as const } : {} ),
		} ) );
	},

	/** Makes the featured offer end `hours` from now. Zero ends it immediately. */
	setFeaturedDeadlineIn( hours: number ) {
		setState( ( current ) => ( {
			...current,
			deadlines: {
				...current.deadlines,
				[ current.featuredOfferId ]: Date.now() + hours * HOUR_MS,
			},
		} ) );
	},

	openDialog( dialogSource: OfferDialogSource ) {
		setState( ( current ) => ( { ...current, dialogSource } ) );
	},

	closeDialog() {
		setState( ( current ) => ( {
			...current,
			dialogSource: null,
			// Closing the splash, however it closed, is the "seen it" moment. The splash that opens by
			// itself has no `dialogSource`, so only the notification's dialog is left out.
			splashSeen: current.splashSeen || current.dialogSource !== 'notification',
			splashShown: current.splashShown || current.dialogSource !== 'notification',
		} ) );
	},

	setSplashEveryLoad( splashEveryLoad: boolean ) {
		setState( ( current ) => ( {
			...current,
			splashEveryLoad,
			splashSeen: splashEveryLoad ? false : current.splashSeen,
		} ) );
	},

	/** Shows the first-visit splash again, right now. */
	replaySplash() {
		setState( ( current ) => ( { ...current, splashSeen: false, dialogSource: 'splash' } ) );
	},

	markNotificationSeen() {
		setState( ( current ) =>
			current.notificationSeen ? current : { ...current, notificationSeen: true }
		);
	},

	markNotificationRead() {
		setState( ( current ) => ( { ...current, notificationSeen: true, notificationRead: true } ) );
	},

	dismissNotification() {
		setState( ( current ) => ( {
			...current,
			notificationSeen: true,
			notificationDismissed: true,
		} ) );
	},

	/** Lights the bell up again and puts the offer back in the panel. */
	relightNotification() {
		setState( ( current ) => ( {
			...current,
			notificationSeen: false,
			notificationRead: false,
			notificationDismissed: false,
		} ) );
	},

	dismissBanner() {
		setState( ( current ) => ( { ...current, bannerDismissed: true } ) );
	},

	restoreBanner() {
		setState( ( current ) => ( {
			...current,
			bannerDismissed: false,
			bannerViews: 0,
			bannerCounted: false,
		} ) );
	},

	setBannerMode( bannerMode: BannerMode ) {
		setState( ( current ) => ( { ...current, bannerMode } ) );
	},

	setRelevantOnly( relevantOnly: boolean ) {
		setState( ( current ) => ( { ...current, relevantOnly } ) );
	},

	/** Counts this page load as one showing of the Home banner. Once per load. */
	countBannerView() {
		setState( ( current ) =>
			current.bannerCounted
				? current
				: { ...current, bannerViews: current.bannerViews + 1, bannerCounted: true }
		);
	},

	/** Back to a brand-new visitor: every surface on, nothing seen, fresh clocks. */
	resetAll() {
		setState( () => createInitialState() );
	},
};
