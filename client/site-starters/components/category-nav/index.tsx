import { isEnabled } from '@automattic/calypso-config';
import { Dropdown } from '@wordpress/components';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Icon, chevronDown } from '@wordpress/icons';
import clsx from 'clsx';
import { LocalizedLink } from 'calypso/my-sites/patterns/components/localized-link';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import { getCategoryPath, getStartersPath } from 'calypso/site-starters/paths';
import type { SiteStarterCategory } from '@automattic/api-core';

import './style.scss';

// Temporary, for trying the layout with many categories: the verticals from the templates
// research, in its priority order. Only on in development; remove before this ships.
const DEMO_CATEGORIES: SiteStarterCategory[] = [
	'Creative portfolios',
	'Writers, newsletters and podcasts',
	'Trades and home services',
	'Professional firms and agents',
	'Small product brands and makers',
	'Weddings and events',
	'Health, wellness and beauty by appointment',
	'Launch and waitlist pages',
	'Coaches, consultants and solo experts',
	'Nonprofits, churches and clubs',
	'Classes, lessons and workshops',
	'Restaurants, cafes and food makers',
	'Small stays and hosted experiences',
].map( ( name ) => ( {
	slug: name
		.toLowerCase()
		.replace( /[^a-z]+/g, '-' )
		.replace( /^-|-$/g, '' ),
	name,
	parent: null,
	count: 0,
} ) );

// Matches the gap between chips in style.scss.
const CHIP_GAP = 8;

type CategoryNavProps = {
	categories: SiteStarterCategory[];
	currentCategory?: string;
};

type Chip = {
	slug?: string;
	label: string;
	href: string;
};

/**
 * Returns the top-level category a category sits under, or the category itself when it is
 * top-level. A category whose parent isn't in the list counts as top-level.
 */
function getTopLevel( categories: SiteStarterCategory[], slug?: string ) {
	const seen: SiteStarterCategory[] = [];
	let current = categories.find( ( category ) => category.slug === slug );

	while ( current && ! seen.includes( current ) ) {
		seen.push( current );
		const parentSlug = current.parent;
		const parent = categories.find( ( category ) => category.slug === parentSlug );

		if ( ! parent ) {
			return current;
		}

		current = parent;
	}

	return seen[ seen.length - 1 ];
}

/**
 * How many chips fit in the row, leaving room for the More button when some don't. When the
 * selected chip is among the hidden ones, the More button shows its name, so its width changes.
 */
export function countVisible(
	chipWidths: number[],
	available: number,
	moreWidth: number,
	selectedMoreWidth: number,
	selectedIndex: number
) {
	const total = chipWidths.reduce( ( sum, width ) => sum + width, 0 );

	if ( total + CHIP_GAP * ( chipWidths.length - 1 ) <= available ) {
		return chipWidths.length;
	}

	const fit = ( buttonWidth: number ) => {
		let used = buttonWidth;
		let count = 0;

		for ( const width of chipWidths ) {
			if ( used + width + CHIP_GAP > available ) {
				break;
			}
			used += width + CHIP_GAP;
			count++;
		}

		return Math.max( count, 1 );
	};

	const count = fit( moreWidth );

	return selectedIndex >= count ? fit( selectedMoreWidth ) : count;
}

/**
 * One row of chips: All, then the top-level categories, the ones with the most starters first.
 * Chips that don't fit go into a More menu. A subcategory's page highlights the chip of the
 * category it sits under. Every chip is a link, so each view has its own URL.
 */
export function CategoryNav( { categories, currentCategory }: CategoryNavProps ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const rowRef = useRef< HTMLDivElement >( null );
	const measureRef = useRef< HTMLDivElement >( null );
	const [ visibleCount, setVisibleCount ] = useState( Infinity );

	const allCategories = isEnabled( 'site-starters/demo-categories' )
		? [
				...categories,
				...DEMO_CATEGORIES.filter(
					( demo ) => ! categories.some( ( { slug } ) => slug === demo.slug )
				),
			]
		: categories;

	const isTopLevel = ( { parent }: SiteStarterCategory ) =>
		! parent || ! allCategories.some( ( { slug } ) => slug === parent );

	const selectedTop = getTopLevel( allCategories, currentCategory );
	const chips: Chip[] = [
		{ label: __( 'All' ), href: getStartersPath( false ) },
		...allCategories
			.filter( isTopLevel )
			.sort( ( a, b ) => b.count - a.count )
			.map( ( { slug, name } ) => ( { slug, label: name, href: getCategoryPath( slug, false ) } ) ),
	];
	const selectedIndex = chips.findIndex( ( chip ) => chip.slug === selectedTop?.slug );
	const selectedLabel = chips[ selectedIndex ]?.label ?? '';

	useEffect( () => {
		const row = rowRef.current;
		const measure = measureRef.current;

		if ( ! row || ! measure || typeof ResizeObserver === 'undefined' ) {
			return;
		}

		const update = () => {
			// A row with no width hasn't been laid out (or is hidden): leave every chip in it.
			if ( ! row.clientWidth ) {
				return;
			}

			const items = Array.from( measure.children ) as HTMLElement[];
			const chipWidths = items.slice( 0, chips.length ).map( ( item ) => item.offsetWidth );
			const [ moreWidth, selectedMoreWidth ] = items
				.slice( chips.length )
				.map( ( item ) => item.offsetWidth );

			setVisibleCount(
				countVisible( chipWidths, row.clientWidth, moreWidth, selectedMoreWidth, selectedIndex )
			);
		};

		const observer = new ResizeObserver( update );
		observer.observe( row );
		update();

		return () => observer.disconnect();
	}, [ chips.length, selectedIndex, selectedLabel ] );

	if ( ! categories.length ) {
		return null;
	}

	const recordClick = ( slug?: string ) => () =>
		recordSiteStartersEvent( 'calypso_site_starters_category_click', { category: slug } );

	const visible = chips.slice( 0, visibleCount );
	const hidden = chips.slice( visibleCount );
	const isSelectedHidden = selectedIndex >= visibleCount;

	const renderChip = ( chip: Chip ) => {
		const isActive = chip.slug === selectedTop?.slug;
		return (
			<li key={ chip.slug ?? 'all' }>
				<LocalizedLink
					href={ chip.href }
					className={ clsx( 'site-starters-category-nav__chip', { 'is-active': isActive } ) }
					aria-current={ isActive ? 'page' : undefined }
					onClick={ recordClick( chip.slug ) }
				>
					{ chip.label }
				</LocalizedLink>
			</li>
		);
	};

	return (
		<nav className="site-starters-category-nav" aria-label={ __( 'Starter categories' ) }>
			<div className="site-starters-category-nav__row" ref={ rowRef }>
				<ul>{ visible.map( renderChip ) }</ul>

				{ hidden.length > 0 && (
					<Dropdown
						popoverProps={ { placement: 'bottom-start' } }
						renderToggle={ ( { isOpen, onToggle } ) => (
							<button
								type="button"
								className={ clsx(
									'site-starters-category-nav__chip',
									'site-starters-category-nav__more',
									{ 'is-active': isSelectedHidden }
								) }
								aria-expanded={ isOpen }
								onClick={ onToggle }
							>
								{ isSelectedHidden ? selectedLabel : __( 'More' ) }
								<Icon icon={ chevronDown } size={ 18 } />
							</button>
						) }
						renderContent={ ( { onClose } ) => (
							<ul className="site-starters-category-nav__menu">
								{ hidden.map( ( chip ) => {
									const isActive = chip.slug === selectedTop?.slug;
									return (
										<li key={ chip.slug }>
											<LocalizedLink
												href={ chip.href }
												className={ clsx( 'site-starters-category-nav__menu-item', {
													'is-active': isActive,
												} ) }
												aria-current={ isActive ? 'page' : undefined }
												onClick={ () => {
													recordClick( chip.slug )();
													onClose();
												} }
											>
												{ chip.label }
											</LocalizedLink>
										</li>
									);
								} ) }
							</ul>
						) }
					/>
				) }
			</div>

			{ /* Every chip at its natural width, out of sight, so the row knows what fits. */ }
			<div className="site-starters-category-nav__measure" ref={ measureRef } aria-hidden="true">
				{ chips.map( ( chip ) => (
					<span key={ chip.slug ?? 'all' } className="site-starters-category-nav__chip">
						{ chip.label }
					</span>
				) ) }
				<span className="site-starters-category-nav__chip site-starters-category-nav__more">
					{ __( 'More' ) }
					<Icon icon={ chevronDown } size={ 18 } />
				</span>
				<span className="site-starters-category-nav__chip site-starters-category-nav__more">
					{ selectedLabel }
					<Icon icon={ chevronDown } size={ 18 } />
				</span>
			</div>
		</nav>
	);
}
