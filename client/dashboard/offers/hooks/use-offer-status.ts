import { sitesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { rankAccountOffers } from '../account-offer';
import { getOffer } from '../data';
import { useOffersPrototype } from '../store';
import { getTimeParts, isOffersPrototypeEnabled } from '../utils';
import type { AccountOffer } from '../account-offer';
import type { Offer, OfferSite } from '../types';
import type { TimeParts } from '../utils';
import type { Site } from '@automattic/api-core';

/** Re-renders every second while `active`, and returns the current time. */
export function useNow( active = true ) {
	const [ now, setNow ] = useState( () => Date.now() );

	useEffect( () => {
		if ( ! active ) {
			return;
		}
		setNow( Date.now() );
		const interval = setInterval( () => setNow( Date.now() ), 1000 );
		return () => clearInterval( interval );
	}, [ active ] );

	return now;
}

export interface OfferStatus {
	offer: Offer;
	deadline: number;
	time: TimeParts;
	isLive: boolean;
	/** The site the offer is about, when it is about one. */
	site?: OfferSite;
}

/** The offer, its end time, and whether it has ended yet. Ticks once a second. */
export function useOfferStatus( offerId: string ): OfferStatus {
	const { deadlines } = useOffersPrototype();
	const offer = getOffer( offerId );
	const deadline = deadlines[ offer.id ] ?? 0;
	const now = useNow();
	const time = getTimeParts( deadline - now );

	return { offer, deadline, time, isLive: ! time.isExpired };
}

function describeSite( site: Site ): OfferSite {
	return {
		name: site.name || site.slug,
		url: site.slug,
		planName: site.plan?.product_name_short ?? '',
	};
}

/** The first site on the account whose plan has expired, for the renew offer to be about. */
export function useExpiredSite(): OfferSite | undefined {
	const { data: sites } = useQuery( { ...sitesQuery(), enabled: isOffersPrototypeEnabled() } );
	const expired = sites?.find( ( site ) => site.plan?.expired && ! site.is_deleted );
	return expired ? describeSite( expired ) : undefined;
}

/** Every offer that could suit the account's sites, best first. Empty until the sites load. */
export function useAccountOffers(): AccountOffer[] {
	// Only the prototype uses this, and only when it has no offer picked by hand.
	const { relevantOnly } = useOffersPrototype();
	const { data: sites } = useQuery( {
		...sitesQuery(),
		enabled: isOffersPrototypeEnabled() && relevantOnly,
	} );
	return useMemo( () => ( sites ? rankAccountOffers( sites, describeSite ) : [] ), [ sites ] );
}

/** The one offer the banner promotes for this account, by the banner mode. Null if none. */
export function useAccountOffer(): AccountOffer | null {
	const { bannerMode } = useOffersPrototype();
	const offers = useAccountOffers();
	return (
		( bannerMode === 'trial'
			? offers.find( ( offer ) => offer.offerId === 'business-trial' )
			: offers[ 0 ] ) ?? null
	);
}

/**
 * The offer the bell, the Offers tab, the sidebar label, the splash and the Home banner all
 * promote. With "relevant only" on it comes from the account, and with no reason for one it is
 * not live, so every surface stays quiet. With it off it is the offer picked in the panel.
 */
export function useFeaturedOffer(): OfferStatus {
	const { featuredOfferId, relevantOnly } = useOffersPrototype();
	const account = useAccountOffer();
	const status = useOfferStatus(
		relevantOnly ? ( account?.offerId ?? featuredOfferId ) : featuredOfferId
	);
	if ( ! relevantOnly ) {
		return status;
	}
	return { ...status, isLive: status.isLive && account !== null, site: account?.site };
}
