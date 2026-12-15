import { formatNumber } from '@automattic/number-formatters';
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

type CategoryLinkProps = {
	href: string;
	label: string;
	count?: number;
	isActive: boolean;
	onClick: () => void;
};

/**
 * Returns the category and its ancestors, from the top-level category down. A category whose
 * parent isn't in the list counts as top-level.
 */
function getLineage( categories: SiteStarterCategory[], slug?: string ) {
	const lineage: SiteStarterCategory[] = [];
	let current = categories.find( ( category ) => category.slug === slug );

	while ( current && ! lineage.includes( current ) ) {
		lineage.unshift( current );
		const parentSlug = current.parent;
		current = categories.find( ( category ) => category.slug === parentSlug );
	}

	return lineage;
}

function CategoryLink( { href, label, count, isActive, onClick }: CategoryLinkProps ) {
	return (
		<li>
			<LocalizedLink
				href={ href }
				className={ clsx( 'site-starters-category-nav__link', { 'is-active': isActive } ) }
				aria-current={ isActive ? 'page' : undefined }
				onClick={ onClick }
			>
				<span>{ label }</span>
				{ count !== undefined && (
					<span className="site-starters-category-nav__count">{ formatNumber( count ) }</span>
				) }
			</LocalizedLink>
		</li>
	);
}

/**
 * Top-level categories, then the subcategories of the selected one, or every subcategory when none
 * is selected. Every item is a link, so each view has its own URL.
 */
export function CategoryNav( { categories, currentCategory }: CategoryNavProps ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();

	if ( ! categories.length ) {
		return null;
	}

	const isTopLevel = ( { parent }: SiteStarterCategory ) =>
		! parent || ! categories.some( ( { slug } ) => slug === parent );

	const [ selectedTop, selectedChild ] = getLineage( categories, currentCategory );
	const topLevel = categories.filter( isTopLevel );
	const subcategories = selectedTop
		? categories.filter( ( { parent } ) => parent === selectedTop.slug )
		: categories.filter( ( category ) => ! isTopLevel( category ) );

	const recordClick = ( slug?: string ) => () =>
		recordSiteStartersEvent( 'calypso_site_starters_category_click', { category: slug } );

	return (
		<nav className="site-starters-category-nav" aria-label={ __( 'Starter categories' ) }>
			<div className="site-starters-category-nav__group">
				<h2 className="site-starters-category-nav__heading">{ __( 'Category' ) }</h2>
				<ul>
					<CategoryLink
						href={ getStartersPath( false ) }
						label={ __( 'All' ) }
						isActive={ ! selectedTop }
						onClick={ recordClick() }
					/>
					{ topLevel.map( ( { slug, name, count } ) => (
						<CategoryLink
							key={ slug }
							href={ getCategoryPath( slug, false ) }
							label={ name }
							count={ count }
							isActive={ slug === selectedTop?.slug }
							onClick={ recordClick( slug ) }
						/>
					) ) }
				</ul>
			</div>

			{ subcategories.length > 0 && (
				<div className="site-starters-category-nav__group">
					<h2 className="site-starters-category-nav__heading">{ __( 'Subcategory' ) }</h2>
					<ul>
						{ subcategories.map( ( { slug, name, count } ) => (
							<CategoryLink
								key={ slug }
								href={ getCategoryPath( slug, false ) }
								label={ name }
								count={ count }
								isActive={ slug === selectedChild?.slug }
								onClick={ recordClick( slug ) }
							/>
						) ) }
					</ul>
				</div>
			) }
		</nav>
	);
}
