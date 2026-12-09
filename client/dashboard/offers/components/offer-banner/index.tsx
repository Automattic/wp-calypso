import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { close } from '@wordpress/icons';
import clsx from 'clsx';
import { useEffect } from 'react';
import { useAnalytics } from '../../../app/analytics';
import RouterLinkButton from '../../../components/router-link-button';
import { useFeaturedOffer, useOfferStatus } from '../../hooks/use-offer-status';
import { offersPrototypeActions, useOffersPrototype } from '../../store';
import { getOfferHeadline, getThemeClassName } from '../../utils';
import { OfferCreative } from '../offer-creative';
import { OfferCta } from '../offer-cta';
import { OfferPill } from '../offer-pill';
import { OfferUrgency } from '../offer-urgency';
import type { OfferSite } from '../../types';

import './style.scss';

export const BANNER_VIEW_CAP = 3;

/**
 * Surface A. The loud offer banner at the top of Home. It carries the featured offer, a live
 * countdown and a way to dismiss it, and it goes away by itself when the offer ends.
 */
export function OfferBanner( {
	className,
	offerId,
	siteSlug,
	site,
}: {
	className?: string;
	/** Promote this offer, on a page that picks its own, instead of the featured one. */
	offerId?: string;
	/** Sends the call to action to this site's own checkout. */
	siteSlug?: string;
	/** The site the offer is for, so a renewal can name it. */
	site?: OfferSite;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const {
		surfaces,
		bannerDismissed,
		splashSeen,
		splashShown,
		dialogSource,
		bannerViews,
		bannerCounted,
	} = useOffersPrototype();
	const featured = useFeaturedOffer();
	const chosen = useOfferStatus( offerId ?? featured.offer.id );
	const { offer, time, isLive } = offerId ? chosen : featured;
	const bannerSite = offerId ? site : featured.site;
	// A page that picks its own offer always shows it. The Home banner can be switched off or closed.
	// The Home banner retires after a few page loads: people stop seeing what is always there.
	const bannerViewNumber = bannerCounted ? bannerViews : bannerViews + 1;
	// Home does not repeat the offer the splash is showing, or has just shown.
	const isSplashOpen = dialogSource === 'splash' || ( surfaces.splash && ! splashSeen );
	const isVisible = offerId
		? isLive
		: surfaces.home &&
			! bannerDismissed &&
			isLive &&
			! isSplashOpen &&
			! splashShown &&
			bannerViewNumber <= BANNER_VIEW_CAP;

	useEffect( () => {
		if ( isVisible ) {
			recordTracksEvent( 'calypso_dashboard_offers_banner_view', { offer_id: offer.id } );
			if ( ! offerId ) {
				offersPrototypeActions.countBannerView();
			}
		}
	}, [ isVisible, offer.id, offerId, recordTracksEvent ] );

	if ( ! isVisible ) {
		return null;
	}

	return (
		<section
			className={ clsx( 'offers-banner', getThemeClassName( offer.theme ), className ) }
			aria-label={ getOfferHeadline( offer, bannerSite ) }
		>
			<div className="offers-banner__visual">
				<OfferCreative offer={ offer } site={ bannerSite } />
			</div>
			<div className="offers-banner__content">
				<OfferPill>
					{ bannerSite && ! offerId
						? sprintf(
								/* translators: %s is the name of a site */
								__( 'For %s' ),
								bannerSite.name
							)
						: offer.eyebrow }
				</OfferPill>
				<h2 className="offers-banner__headline">{ getOfferHeadline( offer, bannerSite ) }</h2>
				<p className="offers-banner__summary">{ offer.summary }</p>
				<div className="offers-banner__actions">
					<OfferCta
						offer={ offer }
						siteSlug={ siteSlug ?? bannerSite?.url }
						onClick={ () =>
							recordTracksEvent( 'calypso_dashboard_offers_banner_click', { offer_id: offer.id } )
						}
					/>
					{ ! offerId && (
						<RouterLinkButton className="offers-banner__link" to="/offers" variant="link">
							{ __( 'See all offers' ) }
						</RouterLinkButton>
					) }
				</div>
				<OfferUrgency className="offers-banner__countdown" offer={ offer } time={ time } />
			</div>
			{ ! offerId && (
				<Button
					className="offers-banner__dismiss"
					icon={ close }
					label={ __( 'Dismiss offer' ) }
					onClick={ () => {
						recordTracksEvent( 'calypso_dashboard_offers_banner_dismiss', { offer_id: offer.id } );
						offersPrototypeActions.dismissBanner();
					} }
				/>
			) }
		</section>
	);
}
