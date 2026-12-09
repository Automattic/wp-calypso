import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import { useAnalytics } from '../../../app/analytics';
import { useIntlLocale } from '../../../app/locale';
import { getCategoryLabels } from '../../data';
import { useOfferStatus } from '../../hooks/use-offer-status';
import {
	formatClaimsShort,
	formatTimeLeft,
	getOfferHeadline,
	getThemeClassName,
} from '../../utils';
import { OfferCreative } from '../offer-creative';
import { OfferCta } from '../offer-cta';
import { OfferPerks } from '../offer-perks';
import type { OfferSite } from '../../types';

import './style.scss';

/** One offer in the grid on the Offers page. Goes quiet, with no button, once it has ended. */
export function OfferCard( {
	offerId,
	isFeatured = false,
	siteSlug,
	site,
}: {
	offerId: string;
	isFeatured?: boolean;
	siteSlug?: string;
	site?: OfferSite;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const locale = useIntlLocale();
	const { offer, time, isLive } = useOfferStatus( offerId );

	return (
		<article
			className={ clsx( 'offers-card', getThemeClassName( offer.theme ), {
				'is-featured': isFeatured,
				'is-ended': ! isLive,
			} ) }
		>
			<div className="offers-card__media">
				<OfferCreative offer={ offer } site={ site } />
			</div>
			<div className="offers-card__body">
				<span className="offers-card__category">{ getCategoryLabels()[ offer.category ] }</span>
				<h3 className="offers-card__headline">{ getOfferHeadline( offer, site ) }</h3>
				<p className="offers-card__summary">{ offer.summary }</p>
				<OfferPerks perks={ offer.perks.slice( 0, 3 ) } size="small" />
				<div className="offers-card__footer">
					<span className="offers-card__time">
						{ isLive
							? ( formatClaimsShort( offer, locale ) ?? formatTimeLeft( time ) )
							: __( 'This offer has ended' ) }
					</span>
					{ isLive && (
						<OfferCta
							offer={ offer }
							variant="solid"
							siteSlug={ siteSlug }
							onClick={ () =>
								recordTracksEvent( 'calypso_dashboard_offers_card_click', { offer_id: offer.id } )
							}
						/>
					) }
				</div>
			</div>
		</article>
	);
}
