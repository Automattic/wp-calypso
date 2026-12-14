import { siteStartersQuery } from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { VisuallyHidden } from '@wordpress/components';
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
		'Real sites, designed and tested by people. Add your details, then your AI agent builds yours on WordPress.com.'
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
					'Browse %s starters: real sites, designed and tested by people, ready for your AI agent to build on WordPress.com.'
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
				<h1>
					<span>{ __( 'Starters made by people' ) }</span>
					<span>{ __( 'Ready for your agent' ) }</span>
				</h1>
				<p className="site-starters-directory__description">{ preventWidows( description ) }</p>
			</header>

			<div className="site-starters-directory__body">
				<aside className="site-starters-directory__sidebar">
					{ data && (
						<p className="site-starters-directory__count" aria-live="polite">
							{ sprintf(
								/* translators: %s is the number of starters. */
								_n( '%s starter', '%s starters', starters.length ),
								formatNumber( starters.length )
							) }
						</p>
					) }
					<CategoryNav categories={ categories } currentCategory={ category } />
				</aside>

				<section
					className="site-starters-directory__results"
					aria-labelledby="site-starters-directory-results-heading"
				>
					<VisuallyHidden as="h2" id="site-starters-directory-results-heading">
						{ currentCategory?.name ?? __( 'All starters' ) }
					</VisuallyHidden>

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
