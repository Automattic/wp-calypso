import { siteStartersQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { LocalizedLink } from 'calypso/my-sites/patterns/components/localized-link';
import { StarterCard } from 'calypso/site-starters/components/starter-card';
import { useSiteStartersContext } from 'calypso/site-starters/context';
import { getStartersPath } from 'calypso/site-starters/paths';
import type { SiteStarter } from '@automattic/api-core';

import './style.scss';

const RELATED_STARTERS_COUNT = 3;

type RelatedStartersProps = {
	category: SiteStarter[ 'categories' ][ number ];
	excludeSlug: string;
};

export function RelatedStarters( { category, excludeSlug }: RelatedStartersProps ) {
	const { locale } = useSiteStartersContext();
	const { data } = useQuery( siteStartersQuery( locale, category.slug ) );

	const starters = ( data?.starters ?? [] )
		.filter( ( { slug } ) => slug !== excludeSlug )
		.slice( 0, RELATED_STARTERS_COUNT );

	if ( ! starters.length ) {
		return null;
	}

	return (
		<section className="site-starters-related" aria-labelledby="site-starters-related-heading">
			<div className="site-starters-related__inner">
				<div className="site-starters-related__header">
					<h2 id="site-starters-related-heading">{ __( 'More like this' ) }</h2>
					<LocalizedLink href={ getStartersPath( false ) }>
						{ __( 'See all starter projects' ) }
					</LocalizedLink>
				</div>

				<ul className="site-starters-related__grid">
					{ starters.map( ( starter, index ) => (
						<li key={ starter.slug }>
							<StarterCard starter={ starter } source="related" position={ index + 1 } />
						</li>
					) ) }
				</ul>
			</div>
		</section>
	);
}
