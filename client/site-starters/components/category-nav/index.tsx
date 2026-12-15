import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import { LocalizedLink } from 'calypso/my-sites/patterns/components/localized-link';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import { getCategoryPath, getStartersPath } from 'calypso/site-starters/paths';
import type { SiteStarterCategory } from '@automattic/api-core';

import './style.scss';

type CategoryNavProps = {
	categories: SiteStarterCategory[];
	currentCategory?: string;
};

type CategoryChipProps = {
	href: string;
	label: string;
	isActive: boolean;
	onClick: () => void;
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

function CategoryChip( { href, label, isActive, onClick }: CategoryChipProps ) {
	return (
		<li>
			<LocalizedLink
				href={ href }
				className={ clsx( 'site-starters-category-nav__chip', { 'is-active': isActive } ) }
				aria-current={ isActive ? 'page' : undefined }
				onClick={ onClick }
			>
				{ label }
			</LocalizedLink>
		</li>
	);
}

/**
 * One row of chips: All, then the top-level categories. A subcategory's page highlights the chip
 * of the category it sits under. Every chip is a link, so each view has its own URL.
 */
export function CategoryNav( { categories, currentCategory }: CategoryNavProps ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();

	if ( ! categories.length ) {
		return null;
	}

	const isTopLevel = ( { parent }: SiteStarterCategory ) =>
		! parent || ! categories.some( ( { slug } ) => slug === parent );

	const selectedTop = getTopLevel( categories, currentCategory );
	const topLevel = categories.filter( isTopLevel );

	const recordClick = ( slug?: string ) => () =>
		recordSiteStartersEvent( 'calypso_site_starters_category_click', { category: slug } );

	return (
		<nav className="site-starters-category-nav" aria-label={ __( 'Starter categories' ) }>
			<ul>
				<CategoryChip
					href={ getStartersPath( false ) }
					label={ __( 'All' ) }
					isActive={ ! selectedTop }
					onClick={ recordClick() }
				/>
				{ topLevel.map( ( { slug, name } ) => (
					<CategoryChip
						key={ slug }
						href={ getCategoryPath( slug, false ) }
						label={ name }
						isActive={ slug === selectedTop?.slug }
						onClick={ recordClick( slug ) }
					/>
				) ) }
			</ul>
		</nav>
	);
}
