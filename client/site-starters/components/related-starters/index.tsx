import { siteStartersQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __, sprintf } from '@wordpress/i18n';
import { LocalizedLink } from 'calypso/my-sites/patterns/components/localized-link';
import { StarterCard } from 'calypso/site-starters/components/starter-card';
import { useSiteStartersContext } from 'calypso/site-starters/context';
import { getCategoryPath } from 'calypso/site-starters/paths';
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
					<h2 id="site-starters-related-heading">
						{ sprintf(
							/* translators: %s is a category name, e.g. "Local business". */
							__( 'More %s starters' ),
							category.name
						) }
					</h2>
					<LocalizedLink href={ getCategoryPath( category.slug, false ) }>
						{ __( 'See all' ) }
					</LocalizedLink>
				</div>

				<ul className="site-starters-related__grid">
					{ starters.map( ( starter ) => (
						<li key={ starter.slug }>
							<StarterCard starter={ starter } />
						</li>
					) ) }
				</ul>
			</div>
		</section>
	);
}
