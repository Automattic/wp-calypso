import { __ } from '@wordpress/i18n';
import { Icon, search } from '@wordpress/icons';
import { SearchField } from 'calypso/site-starters/components/search-field';
import { getStartersPath } from 'calypso/site-starters/paths';

import './style.scss';

/**
 * Starter search in the site header on a starter's page, in place of Get started. It opens the
 * gallery with the results. On a phone it is an icon that opens the gallery, whose own search
 * field sits at the top.
 */
export function HeaderSearch() {
	const startersPath = getStartersPath();

	return (
		<>
			<form
				className="site-starters-header-search"
				role="search"
				aria-label={ __( 'Starter projects' ) }
				action={ startersPath }
				method="get"
			>
				<SearchField name="q" defaultValue="" />
			</form>
			<a
				className="site-starters-header-search__icon"
				href={ startersPath }
				aria-label={ __( 'Search starter projects' ) }
			>
				<Icon icon={ search } size={ 24 } />
			</a>
		</>
	);
}

// The logged-out layout loads it on demand, so it stays out of every other page's bundle.
export default HeaderSearch;
