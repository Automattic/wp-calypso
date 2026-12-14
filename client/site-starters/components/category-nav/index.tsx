import { __, sprintf } from '@wordpress/i18n';
import { Icon, category as iconCategory } from '@wordpress/icons';
import { CategoryPillNavigation } from 'calypso/components/category-pill-navigation';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import { getCategoryPath, getStartersPath } from 'calypso/site-starters/paths';
import type { SiteStarterCategory } from '@automattic/api-core';

import './style.scss';

type CategoryNavProps = {
	categories: SiteStarterCategory[];
	currentCategory?: string;
};

// Can't be a term slug, so the "All starters" link never matches a category.
const ALL_ID = '';

function toNavItem( { slug, name }: SiteStarterCategory ) {
	return { id: slug, label: name, link: getCategoryPath( slug, false ) };
}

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

/**
 * Top-level categories, then the subcategories of the selected one. Every item is a link, so each
 * view has its own URL.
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
	const children = selectedTop
		? categories.filter( ( { parent } ) => parent === selectedTop.slug )
		: [];

	const onSelect = ( slug: string ) => {
		recordSiteStartersEvent( 'calypso_site_starters_category_click', {
			category: slug === ALL_ID ? undefined : slug,
		} );
	};

	return (
		<nav className="site-starters-category-nav" aria-label={ __( 'Starter categories' ) }>
			<CategoryPillNavigation
				selectedCategoryId={ selectedTop?.slug ?? ALL_ID }
				buttons={ [
					{
						icon: <Icon icon={ iconCategory } size={ 26 } />,
						id: ALL_ID,
						label: __( 'All starters' ),
						link: getStartersPath( false ),
						isActive: ! selectedTop,
					},
				] }
				categories={ topLevel.map( toNavItem ) }
				onSelect={ onSelect }
			/>

			{ selectedTop && children.length > 0 && (
				<div
					className="site-starters-category-nav__subcategories"
					role="group"
					aria-label={ sprintf(
						/* translators: %s is a category name, e.g. "Local business". */
						__( '%s subcategories' ),
						selectedTop.name
					) }
				>
					<CategoryPillNavigation
						selectedCategoryId={ ( selectedChild ?? selectedTop ).slug }
						categories={ [
							{
								...toNavItem( selectedTop ),
								label: sprintf(
									/* translators: %s is a category name, e.g. "Local business". */
									__( 'All in %s' ),
									selectedTop.name
								),
							},
							...children.map( toNavItem ),
						] }
						onSelect={ onSelect }
						disableMobileCollapse
					/>
				</div>
			) }
		</nav>
	);
}
