import { useLocale } from '@automattic/i18n-utils';
import { LocalizedLink } from 'calypso/my-sites/patterns/components/localized-link';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import { getDemoHighlights } from 'calypso/site-starters/lib/demo-highlights';
import {
	getResizedImageSrcSet,
	getResizedImageUrl,
} from 'calypso/site-starters/lib/get-resized-image-url';
import { getStarterPath } from 'calypso/site-starters/paths';
import type { SiteStarterSummary } from '@automattic/api-core';

import './style.scss';

export const CARD_IMAGE_WIDTHS = [ 400, 800, 1200 ];

// Matches the grid columns in the directory's style.scss.
const CARD_IMAGE_SIZES =
	'(min-width: 1480px) 380px, (min-width: 960px) 28vw, (min-width: 782px) 36vw, (min-width: 600px) 45vw, 100vw';

type StarterCardProps = {
	starter: SiteStarterSummary;
	isAboveTheFold?: boolean;
};

export function StarterCard( { starter, isAboveTheFold = false }: StarterCardProps ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const locale = useLocale();
	const { slug, title, excerpt, image } = starter;
	const highlights = getDemoHighlights( slug, locale );
	const imageUrl = image ? getResizedImageUrl( image.url, CARD_IMAGE_WIDTHS[ 1 ] ) : null;

	return (
		<LocalizedLink
			className="site-starters-card"
			href={ getStarterPath( slug, false ) }
			onClick={ () => recordSiteStartersEvent( 'calypso_site_starters_starter_click', { slug } ) }
		>
			<div className="site-starters-card__image">
				{ image && imageUrl && (
					<img
						src={ imageUrl }
						srcSet={ getResizedImageSrcSet( image.url, CARD_IMAGE_WIDTHS ) }
						sizes={ CARD_IMAGE_SIZES }
						width={ image.width }
						height={ image.height }
						// The title next to it names the link.
						alt=""
						loading={ isAboveTheFold ? 'eager' : 'lazy' }
						decoding="async"
					/>
				) }
			</div>
			<div className="site-starters-card__meta">
				<h3 className="site-starters-card__title">{ title }</h3>
				{ excerpt && <p className="site-starters-card__excerpt">{ excerpt }</p> }
				{ highlights.length > 0 && (
					<ul className="site-starters-card__highlights">
						{ highlights.map( ( highlight ) => (
							<li key={ highlight }>{ highlight }</li>
						) ) }
					</ul>
				) }
			</div>
		</LocalizedLink>
	);
}
