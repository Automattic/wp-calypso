import { agencyEnablementResourcesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { Icon } from '@wordpress/components';
import { __, _n, sprintf } from '@wordpress/i18n';
import {
	cloudUpload,
	globe,
	group,
	payment,
	people,
	receipt,
	send,
	starFilled,
	store,
	wordpress,
} from '@wordpress/icons';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Card } from '../../../components/card';
import { Text } from '../../../components/text';
import { getOnboardingTourSections } from '../../onboarding-tour/sections';
import ResourceRecommendations from '../../resources/learn/resource-recommendations';
import WelcomePanel, { PATTERNS } from './welcome-panel';
import type { OnboardingTourSectionId } from '../../onboarding-tour/section-ids';
import type { OnboardingTourLinks } from '../../onboarding-tour/sections';
import type { AgencyEnablementResource } from '@automattic/api-core';
import type { ReactNode } from 'react';
import '../../resources/learn/style.scss';

// The dashboard's own icons, one a part of the tour.
const TOUR_ICONS: Partial< Record< OnboardingTourSectionId, JSX.Element > > = {
	sites: wordpress,
	marketplace: store,
	purchases: receipt,
	referrals: send,
	migrations: cloudUpload,
	woopayments: payment,
	'partner-directory': people,
	'agency-tiers': starFilled,
	team: group,
};

/** One short line a part, from what that part of the tour says. */
function getTourLines(): Partial< Record< OnboardingTourSectionId, string > > {
	return {
		sites: __( 'All client sites' ),
		marketplace: __( 'Agency prices' ),
		purchases: __( 'Licenses, billing' ),
		referrals: __( 'Earn commission' ),
		migrations: __( 'Better hosting' ),
		woopayments: __( 'Share of store sales' ),
		'partner-directory': __( 'Get leads' ),
		'agency-tiers': __( 'Grow your rewards' ),
		team: __( 'Invite your team' ),
	};
}

/** The tour's sections worth jumping to; the welcome and the call are left off. */
const TOUR_SKIP = [ 'overview', 'growth-call' ];
// Only the titles are used here, so the links don't matter.
const NO_TOUR_LINKS: OnboardingTourLinks = {
	overview: '',
	sites: '',
	marketplace: '',
	purchases: '',
	referrals: '',
	migrations: '',
	woopayments: '',
	partnerDirectory: '',
	tiers: '',
	team: '',
};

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
 * The welcome letter beside one card: the tour by section while the review runs, or what to do
 * first once approved (passed in as `aside`).
 */
export default function WaitCards( {
	stage,
	firstName,
	onScheduleCall,
	isSchedulingCall,
	onItemClick,
	aside,
}: {
	stage: 'pending' | 'approved';
	firstName?: string;
	aside?: ReactNode;
	onScheduleCall: () => void;
	isSchedulingCall?: boolean;
	onItemClick?: ( id: string ) => void;
} ) {
	const videoArt = useMemo( () => PATTERNS[ Math.floor( Math.random() * PATTERNS.length ) ], [] );
	const tourLines = getTourLines();
	const tourSections = getOnboardingTourSections( NO_TOUR_LINKS ).filter(
		( section ) => ! TOUR_SKIP.includes( section.id )
	);

	return (
		<div className="a4a-home-wait">
			<WelcomePanel
				art={ videoArt }
				stage={ stage }
				firstName={ firstName }
				onScheduleCall={ onScheduleCall }
				isSchedulingCall={ isSchedulingCall }
				onItemClick={ onItemClick }
			/>
			{ aside ?? (
				<Card className="a4a-home-wait-card">
					<div className="a4a-home-wait-card__body">
						<div className="a4a-home-wait-card__text">
							<Text as="h3" size={ 15 } lineHeight="20px" weight={ 500 }>
								{ __( 'Take the tour' ) }
							</Text>
							<Text as="p" size={ 13 } lineHeight="20px">
								{ __( 'A quick look around your dashboard. Jump to any part:' ) }
							</Text>
						</div>
						<ul className="a4a-home-wait-card__tour">
							{ tourSections.map( ( section ) => (
								<li key={ section.id }>
									<a
										href={ `#onboarding-tour-${ section.id }` }
										onClick={ () => onItemClick?.( `tour-${ section.id }` ) }
									>
										<Icon icon={ TOUR_ICONS[ section.id ] ?? globe } size={ 20 } />
										<span>
											<span>{ section.title }</span>
											<Text size={ 12 } lineHeight="16px" variant="muted">
												{ tourLines[ section.id ] }
											</Text>
										</span>
									</a>
								</li>
							) ) }
						</ul>
					</div>
				</Card>
			) }
		</div>
	);
}

/**
 * The Library's own picks as a row of its branded cards, running edge to edge, ending on a card
 * that opens the whole Library.
 */
export function LibraryRow( {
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
