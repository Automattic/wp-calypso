import { siteStartersQuery } from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { VisuallyHidden } from '@wordpress/components';
import { useDeferredValue, useEffect, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { preventWidows } from 'calypso/lib/formatting';
import { CategoryNav } from 'calypso/site-starters/components/category-nav';
import { SiteStartersPageViewTracker } from 'calypso/site-starters/components/page-view-tracker';
import { SearchField } from 'calypso/site-starters/components/search-field';
import { SeoHead } from 'calypso/site-starters/components/seo-head';
import { StarterCard } from 'calypso/site-starters/components/starter-card';
import { useSiteStartersContext } from 'calypso/site-starters/context';
import { getDemoHighlights } from 'calypso/site-starters/lib/demo-highlights';
import type { SiteStarterSummary } from '@automattic/api-core';

import './style.scss';

// The first row of the widest grid.
const ABOVE_THE_FOLD_COUNT = 3;

function matchesSearch(
	{ title, excerpt, slug }: SiteStarterSummary,
	normalizedTerm: string,
	locale: string
) {
	return (
		! normalizedTerm ||
		title.toLocaleLowerCase().includes( normalizedTerm ) ||
		excerpt.toLocaleLowerCase().includes( normalizedTerm ) ||
		getDemoHighlights( slug, locale ).some( ( { label } ) =>
			label.toLocaleLowerCase().includes( normalizedTerm )
		)
	);
}

export function SiteStartersDirectory() {
	const { locale, category, search } = useSiteStartersContext();
	const { data } = useQuery( siteStartersQuery( locale, category ) );
	const [ searchTerm, setSearchTerm ] = useState( search ?? '' );
	const deferredSearchTerm = useDeferredValue( searchTerm );

	// A search from the header arrives as `?q=`. Once the visitor edits it here, the address follows,
	// so a reload or a shared link shows what they see.
	useEffect( () => {
		const url = new URL( window.location.href );
		if ( ( url.searchParams.get( 'q' ) ?? '' ) === deferredSearchTerm ) {
			return;
		}
		if ( deferredSearchTerm ) {
			url.searchParams.set( 'q', deferredSearchTerm );
		} else {
			url.searchParams.delete( 'q' );
		}
		window.history.replaceState( window.history.state, '', url );
	}, [ deferredSearchTerm ] );

	const allStarters = data?.starters ?? [];
	const normalizedTerm = deferredSearchTerm.trim().toLocaleLowerCase();
	const starters = allStarters.filter( ( starter ) =>
		matchesSearch( starter, normalizedTerm, locale )
	);
	const categories = data?.categories ?? [];
	const currentCategory = categories.find( ( { slug } ) => slug === category );

	const description = __(
		'Pick a design, then make it yours with your favorite AI app or on WordPress.com.'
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
				<div className="site-starters-directory__intro">
					<h1>{ __( 'Starter projects' ) }</h1>
					<p className="site-starters-directory__description">{ preventWidows( description ) }</p>
				</div>
			</header>

			<div className="site-starters-directory__filters">
				<div className="site-starters-directory__filters-inner">
					<CategoryNav categories={ categories } currentCategory={ category } />
					<SearchField
						className="site-starters-directory__search"
						value={ searchTerm }
						onChange={ setSearchTerm }
					/>
				</div>
			</div>

			<div className="site-starters-directory__body">
				{ data && (
					<VisuallyHidden as="p" aria-live="polite">
						{ sprintf(
							/* translators: %s is the number of starters. */
							_n( '%s result', '%s results', starters.length ),
							formatNumber( starters.length )
						) }
					</VisuallyHidden>
				) }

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

					{ data && allStarters.length > 0 && starters.length === 0 && (
						<p className="site-starters-directory__empty">
							{ __( 'No starters match your search. Try other words.' ) }
						</p>
					) }

					{ data && allStarters.length === 0 && (
						<p className="site-starters-directory__empty">
							{ __( 'There are no starters here yet. Check back soon.' ) }
						</p>
					) }
				</section>
			</div>
		</div>
	);
}
