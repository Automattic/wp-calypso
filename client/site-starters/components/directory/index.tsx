import { siteStartersQuery } from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { __, _n, sprintf } from '@wordpress/i18n';
import { preventWidows } from 'calypso/lib/formatting';
import { CategoryNav } from 'calypso/site-starters/components/category-nav';
import { SiteStartersPageViewTracker } from 'calypso/site-starters/components/page-view-tracker';
import { SeoHead } from 'calypso/site-starters/components/seo-head';
import { StarterCard } from 'calypso/site-starters/components/starter-card';
import { useSiteStartersContext } from 'calypso/site-starters/context';

import './style.scss';

// The first row of the widest grid.
const ABOVE_THE_FOLD_COUNT = 3;

export function SiteStartersDirectory() {
	const { locale, category } = useSiteStartersContext();
	const { data } = useQuery( siteStartersQuery( locale, category ) );

	const starters = data?.starters ?? [];
	const categories = data?.categories ?? [];
	const currentCategory = categories.find( ( { slug } ) => slug === category );

	const description = __(
		'Ready-made sites you can start from and keep building with your own AI agent.'
	);

	const title = currentCategory
		? sprintf(
				/* translators: %s is a category name, e.g. "Local business". */
				__( '%s starters' ),
				currentCategory.name
			)
		: __( 'Starters' );

	const metaDescription = currentCategory
		? sprintf(
				/* translators: %s is a category name, e.g. "Local business". */
				__(
					'Browse %s starters: ready-made sites you can start from and keep building with your own AI agent.'
				),
				currentCategory.name
			)
		: description;

	return (
		<div className="site-starters-directory">
			<SeoHead title={ title } description={ metaDescription } image={ starters[ 0 ]?.image } />
			<SiteStartersPageViewTracker
				path={ category ? '/starters/category/:category' : '/starters' }
				title="Site Starters"
			/>

			<header className="site-starters-directory__header">
				<div className="site-starters-directory__header-inner">
					<h1>{ __( 'Starters' ) }</h1>
					<p className="site-starters-directory__description">{ preventWidows( description ) }</p>
				</div>
			</header>

			<div className="site-starters-directory__body">
				<CategoryNav categories={ categories } currentCategory={ category } />

				<section
					className="site-starters-directory__results"
					aria-labelledby="site-starters-directory-results-heading"
				>
					<div className="site-starters-directory__results-header">
						<h2 id="site-starters-directory-results-heading">
							{ currentCategory?.name ?? __( 'All starters' ) }
						</h2>
						{ data && (
							<span className="site-starters-directory__count">
								{ sprintf(
									/* translators: %s is the number of starters. */
									_n( '%s starter', '%s starters', starters.length ),
									formatNumber( starters.length )
								) }
							</span>
						) }
					</div>

					{ starters.length > 0 && (
						<ul className="site-starters-directory__grid">
							{ starters.map( ( starter, index ) => (
								<li key={ starter.slug }>
									<StarterCard
										starter={ starter }
										isAboveTheFold={ index < ABOVE_THE_FOLD_COUNT }
									/>
								</li>
							) ) }
						</ul>
					) }

					{ data && starters.length === 0 && (
						<p className="site-starters-directory__empty">
							{ __( 'There are no starters here yet. Check back soon.' ) }
						</p>
					) }
				</section>
			</div>
		</div>
	);
}
