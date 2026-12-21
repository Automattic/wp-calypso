import { agencyEnablementResourcesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useLayoutEffect, useRef } from 'react';
import ResourceRecommendations from '../../resources/learn/resource-recommendations';
import type { AgencyEnablementResource } from '@automattic/api-core';
import '../../resources/learn/style.scss';

const LIBRARY_ITEMS = 8;

/**
 * Lets a row run edge to edge across the content column, past the page's padding and its
 * centred max width: sets how far it is from each edge as `--a4a-bleed-start` and `-end`.
 */
function useFullBleed< T extends HTMLElement >() {
	const ref = useRef< T >( null );
	useLayoutEffect( () => {
		const element = ref.current;
		const column = element?.closest( '.dashboard-page-layout' )?.parentElement;
		if ( ! element || ! column ) {
			return;
		}
		const measure = () => {
			const outer = column.getBoundingClientRect();
			const inner = element.getBoundingClientRect();
			const isRtl = getComputedStyle( element ).direction === 'rtl';
			const left = inner.left - outer.left;
			const right = outer.right - inner.right;
			element.style.setProperty( '--a4a-bleed-start', `${ isRtl ? right : left }px` );
			element.style.setProperty( '--a4a-bleed-end', `${ isRtl ? left : right }px` );
		};
		measure();
		const observer = new ResizeObserver( measure );
		observer.observe( column );
		observer.observe( element );
		return () => observer.disconnect();
	}, [] );
	return ref;
}

/**
 * The Library's own picks: its "Recommended for you" row plus anything marked "Top resource",
 * sorted the way the Library sorts them (top resources first, then newest).
 */
function getLibraryPicks( resources: AgencyEnablementResource[] ) {
	return resources
		.filter( ( resource ) => resource.is_recommended || resource.is_featured )
		.sort(
			( a, b ) =>
				Number( b.is_featured ) - Number( a.is_featured ) ||
				new Date( b.created_at ).getTime() - new Date( a.created_at ).getTime()
		)
		.slice( 0, LIBRARY_ITEMS );
}

/**
 * The Library's own picks as a row of its branded cards, running edge to edge, ending on a card
 * that opens the whole Library.
 */
export default function LibraryRow( {
	libraryHref,
	onItemClick,
}: {
	libraryHref: string;
	onItemClick?: ( id: string ) => void;
} ) {
	const router = useRouter();
	const libraryRef = useFullBleed< HTMLDivElement >();
	const { data } = useQuery( agencyEnablementResourcesQuery() );
	const picks = getLibraryPicks( data?.results ?? [] );
	const total = data?.results?.length ?? 0;

	return (
		<div className="a4a-home-library" ref={ libraryRef }>
			<ResourceRecommendations
				title={ __( 'Get started in the Library' ) }
				resources={ picks }
				endTile={
					<a
						className="a4a-home-library__all"
						href={ libraryHref }
						onClick={ ( event ) => {
							event.preventDefault();
							onItemClick?.( 'library' );
							router.navigate( { href: libraryHref } );
						} }
					>
						<span className="a4a-home-library__all-title">{ __( 'See the whole Library' ) }</span>
						<span>
							{ sprintf(
								/* translators: %d is a number of resources */
								_n(
									'%d guide, video and deck on our products, selling and running client sites.',
									'%d guides, videos and decks on our products, selling and running client sites.',
									total
								),
								total
							) }
						</span>
					</a>
				}
				onSelectResource={ ( resource, event ) => {
					event.preventDefault();
					onItemClick?.( 'library-resource' );
					router.navigate( { href: `${ libraryHref }?resource=${ resource.id }` } );
				} }
			/>
		</div>
	);
}
