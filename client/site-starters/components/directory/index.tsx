import { siteStartersQuery } from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { VisuallyHidden } from '@wordpress/components';
import {
	createInterpolateElement,
	useDeferredValue,
	useEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { preventWidows } from 'calypso/lib/formatting';
import { CategoryNav } from 'calypso/site-starters/components/category-nav';
import { SiteStartersPageViewTracker } from 'calypso/site-starters/components/page-view-tracker';
import { SearchField } from 'calypso/site-starters/components/search-field';
import { SeoHead } from 'calypso/site-starters/components/seo-head';
import { StarterCard } from 'calypso/site-starters/components/starter-card';
import { useSiteStartersContext } from 'calypso/site-starters/context';
import {
	useRecordSiteStartersEvent,
	type StarterClickSource,
} from 'calypso/site-starters/hooks/use-record-site-starters-event';
import type { SiteStarterSummary } from '@automattic/api-core';

import './style.scss';

// The first row of the widest grid.
const ABOVE_THE_FOLD_COUNT = 3;

// How long typing has to pause before a search counts.
const SEARCH_EVENT_DELAY_MS = 1000;

function matchesSearch( { title, excerpt }: SiteStarterSummary, normalizedTerm: string ) {
	return (
		! normalizedTerm ||
		title.toLocaleLowerCase().includes( normalizedTerm ) ||
		excerpt.toLocaleLowerCase().includes( normalizedTerm )
	);
}

function StarterGrid( {
	starters,
	source,
	aboveTheFoldCount = ABOVE_THE_FOLD_COUNT,
}: {
	starters: SiteStarterSummary[];
	source: StarterClickSource;
	aboveTheFoldCount?: number;
} ) {
	return (
		<ul className="site-starters-directory__grid">
			{ starters.map( ( starter, index ) => (
				<li key={ starter.slug }>
					<StarterCard
						starter={ starter }
						source={ source }
						position={ index + 1 }
						isAboveTheFold={ index < aboveTheFoldCount }
					/>
				</li>
			) ) }
		</ul>
	);
}

export function SiteStartersDirectory() {
	const { locale, category, search } = useSiteStartersContext();
	const { data } = useQuery( siteStartersQuery( locale, category ) );
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const [ searchTerm, setSearchTerm ] = useState( search ?? '' );
	const deferredSearchTerm = useDeferredValue( searchTerm );
	// Only searches typed here count: a `?q=` address, reloaded or shared, isn't a new search.
	const initialSearchTerm = ( search ?? '' ).trim().toLocaleLowerCase();
	const [ pausedSearchTerm, setPausedSearchTerm ] = useState( initialSearchTerm );
	const recordedSearchTerm = useRef( initialSearchTerm );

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

	const normalizedTerm = deferredSearchTerm.trim().toLocaleLowerCase();
	// A search on a category's page looks through every starter, so it doesn't dead-end there.
	const isSearchingEverywhere = !! category && !! normalizedTerm;
	const { data: everyStarterData, isPending: isEveryStarterPending } = useQuery( {
		...siteStartersQuery( locale ),
		enabled: isSearchingEverywhere,
	} );

	const allStarters = data?.starters ?? [];
	const categories = data?.categories ?? [];
	const currentCategory = categories.find( ( { slug } ) => slug === category );

	const starters = allStarters.filter( ( starter ) => matchesSearch( starter, normalizedTerm ) );
	const categorySlugs = new Set( allStarters.map( ( { slug } ) => slug ) );
	const otherStarters = isSearchingEverywhere
		? ( everyStarterData?.starters ?? [] ).filter(
				( starter ) =>
					! categorySlugs.has( starter.slug ) && matchesSearch( starter, normalizedTerm )
			)
		: [];
	const resultCount = starters.length + otherStarters.length;
	const areResultsReady = !! data && ! ( isSearchingEverywhere && isEveryStarterPending );
	// A failed search of every category would undercount, so it isn't recorded.
	const isResultCountKnown = !! data && ( ! isSearchingEverywhere || !! everyStarterData );

	useEffect( () => {
		const term = searchTerm.trim().toLocaleLowerCase();
		const timeout = setTimeout( () => setPausedSearchTerm( term ), SEARCH_EVENT_DELAY_MS );
		return () => clearTimeout( timeout );
	}, [ searchTerm ] );

	// Once per search, when its results are in. Clearing the box lets the same words count again.
	useEffect( () => {
		if ( ! pausedSearchTerm ) {
			recordedSearchTerm.current = '';
			return;
		}
		if (
			pausedSearchTerm !== normalizedTerm ||
			! isResultCountKnown ||
			pausedSearchTerm === recordedSearchTerm.current
		) {
			return;
		}
		recordedSearchTerm.current = pausedSearchTerm;
		recordSiteStartersEvent( 'calypso_site_starters_search', {
			search_term: pausedSearchTerm,
			result_count: resultCount,
			scope: category ? 'category' : 'all',
		} );
	}, [
		pausedSearchTerm,
		normalizedTerm,
		isResultCountKnown,
		resultCount,
		category,
		recordSiteStartersEvent,
	] );

	let source: StarterClickSource = 'directory';
	if ( normalizedTerm ) {
		source = 'search';
	} else if ( category ) {
		source = 'category';
	}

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
							_n( '%s result', '%s results', resultCount ),
							formatNumber( resultCount )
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

					{ starters.length > 0 && <StarterGrid starters={ starters } source={ source } /> }

					{ areResultsReady && allStarters.length > 0 && resultCount === 0 && (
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

				{ otherStarters.length > 0 && (
					<section
						className="site-starters-directory__results"
						aria-labelledby="site-starters-directory-other-results-heading"
					>
						{ starters.length > 0 ? (
							<h2
								id="site-starters-directory-other-results-heading"
								className="site-starters-directory__results-heading"
							>
								{ __( 'More from other categories' ) }
							</h2>
						) : (
							<p
								id="site-starters-directory-other-results-heading"
								className="site-starters-directory__empty site-starters-directory__fallback-notice"
							>
								{ createInterpolateElement(
									/* translators: <category /> is a category name, e.g. "Local business". */
									__( 'No starters match in <category />. Showing results from all categories.' ),
									{ category: <strong>{ currentCategory?.name ?? '' }</strong> }
								) }
							</p>
						) }
						<StarterGrid
							starters={ otherStarters }
							source="other_categories"
							aboveTheFoldCount={ starters.length ? 0 : ABOVE_THE_FOLD_COUNT }
						/>
					</section>
				) }
			</div>
		</div>
	);
}
