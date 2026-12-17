import { isMagnificentLocale, addLocaleToPath } from '@automattic/i18n-utils';
import { mapValues } from '@automattic/js-utils';
import { addQueryArgs } from '@wordpress/url';
import titlecase from 'to-title-case';
import { THEME_TIERS } from 'calypso/components/theme-tier/constants';
import { gaRecordEvent } from 'calypso/lib/analytics/ga';
import { buildRelativeSearchUrl } from 'calypso/lib/build-url';
import {
	RETIRED_THEME_SLUGS_SET,
	STATIC_FILTERS,
	DEFAULT_STATIC_FILTER,
} from 'calypso/state/themes/constants';

export function trackClick( componentName, eventName, verb = 'click' ) {
	const stat = `${ componentName } ${ eventName } ${ verb }`;
	gaRecordEvent( 'Themes', titlecase( stat ) );
}

export function addTracking( options ) {
	return mapValues( options, appendActionTracking );
}

function appendActionTracking( option, name ) {
	const { action } = option;

	return Object.assign( {}, option, {
		action: ( t, context ) => {
			action && action( t );
			context && trackClick( context, name );
		},
	} );
}

export function getAnalyticsData( path, { filter, vertical, tier, site_id } ) {
	let analyticsPath = '/themes';
	let analyticsPageTitle = 'Themes';

	if ( vertical ) {
		analyticsPath += `/${ vertical }`;
	}

	if ( tier ) {
		analyticsPath += `/${ tier }`;
	}

	if ( filter ) {
		analyticsPath += `/filter/${ filter }`;
	}

	if ( site_id ) {
		analyticsPath += '/:site';
		analyticsPageTitle += ' > Single Site';
	}

	if ( tier ) {
		analyticsPageTitle += ` > Type > ${ titlecase( tier ) }`;
	}

	return { analyticsPath, analyticsPageTitle };
}

export function localizeThemesPath( path, locale, isLoggedOut = true ) {
	const shouldLocalizePath = isLoggedOut && isMagnificentLocale( locale );

	if ( ! shouldLocalizePath ) {
		return path;
	}

	if ( path.startsWith( '/theme' ) ) {
		return `/${ locale }${ path }`;
	}

	if ( path.startsWith( '/start/with-theme' ) ) {
		return addLocaleToPath( path, locale );
	}

	// Stepper keeps the query from step to step, through its account step, and logged-out Calypso
	// reads its language from `?locale=`.
	if ( path.startsWith( '/setup/try-theme' ) ) {
		return addQueryArgs( path, { locale } );
	}

	return path;
}

/**
 * Theme tiers the try-theme flow makes sites with: WordPress.com's own themes. Partner and community
 * themes are installed as marketplace products, and WooCommerce and Sensei ones need their plugins.
 */
const TRY_THEME_TIERS = [ 'free', 'personal', 'premium' ];

/**
 * Whether a new preview site can be made with the theme in the try-theme flow.
 * @param {string|undefined} stylesheet The theme's stylesheet, such as `pub/issue`.
 * @param {string|undefined} tierSlug   Its tier's slug, such as `free` or `premium`.
 * @returns {boolean} Whether it can.
 */
export function canTryTheme( stylesheet, tierSlug ) {
	return TRY_THEME_TIERS.includes( tierSlug ) && /^(pub|premium)\//.test( stylesheet ?? '' );
}

/**
 * Where a visitor starts a new site with a theme: the try-theme flow, which makes a preview site with
 * the theme and opens it in the dashboard, signing the visitor in or up first. Not for a retired theme,
 * nor one canTryTheme() refuses.
 * @param {Object|null|undefined} theme              The theme, as the themes API returns it.
 * @param {string|undefined}      styleVariationSlug The style variation to start with.
 * @returns {string|null} The flow's URL, or null for a theme it doesn't make sites with.
 */
export function getTryThemeUrl( theme, styleVariationSlug ) {
	if ( theme?.retired || ! canTryTheme( theme?.stylesheet, theme?.theme_tier?.slug ) ) {
		return null;
	}
	return addQueryArgs( '/setup/try-theme', {
		theme: theme.id,
		...( styleVariationSlug && { style_variation: styleVariationSlug } ),
	} );
}

export function addOptionsToGetUrl( options, { tabFilter, tierFilter, styleVariationSlug } ) {
	return mapValues( options, ( option ) =>
		Object.assign( {}, option, {
			...( option.getUrl && {
				getUrl: ( t ) => option.getUrl( t, { tabFilter, tierFilter, styleVariationSlug } ),
			} ),
		} )
	);
}

export function getSubjectsFromTermTable( filterToTermTable ) {
	return Object.keys( filterToTermTable )
		.filter( ( key ) => key.indexOf( 'subject:' ) !== -1 )
		.reduce( ( obj, key ) => {
			obj[ key ] = filterToTermTable[ key ];
			return obj;
		}, {} );
}

/**
 * Interlace WP.com themes with WP.org themes according to the logic below:
 * - WP.org themes are only included if there is a search term.
 * - If the search term has an exact match (either a WP.com or a WP.org theme), that theme is the first result.
 * - WP.com themes are prioritized over WP.org themes.
 * - Retired WP.org themes or duplicate WP.org themes (those that are also WP.com themes) are excluded.
 * - WP.org block themes are prioritized over WP.org classic themes.
 * @param wpComThemes List of WP.com themes.
 * @param wpOrgThemes List of WP.org themes.
 * @param searchTerm Search term.
 * @param isLastPage Whether the list of WP.com themes has reached the last page.
 */
export function interlaceThemes( wpComThemes, wpOrgThemes, searchTerm, isLastPage ) {
	const isMatchingTheme = ( theme ) => {
		if ( ! searchTerm || theme.retired ) {
			return false;
		}

		return (
			theme.name?.toLowerCase?.() === searchTerm?.toLowerCase() ||
			theme.id?.toLowerCase?.() === searchTerm?.toLowerCase()
		);
	};

	const includeWpOrgThemes = !! searchTerm;
	const wpComThemesSlugs = wpComThemes.map( ( theme ) => theme.id );
	const validWpOrgThemes = includeWpOrgThemes
		? wpOrgThemes.filter(
				( theme ) =>
					! wpComThemesSlugs.includes( theme?.id?.toLowerCase() ) && // Avoid duplicate themes. Some free themes are available in both wpcom and wporg.
					! RETIRED_THEME_SLUGS_SET.has( theme?.id?.toLowerCase() ) // Avoid retired themes.
			)
		: [];

	const interlacedThemes = [];

	// 1. Exact match.
	const matchingTheme =
		wpComThemes.find( isMatchingTheme ) || validWpOrgThemes.find( isMatchingTheme );
	if ( matchingTheme ) {
		interlacedThemes.push( matchingTheme );
	}

	// 2. WP.com themes.
	const restWpComThemes = matchingTheme
		? wpComThemes.filter( ( theme ) => theme.id !== matchingTheme.id )
		: wpComThemes;

	// The themes endpoint returns retired themes when search term exists.
	// See: https://github.com/Automattic/wp-calypso/pull/78231
	interlacedThemes.push(
		...( searchTerm ? restWpComThemes.filter( ( theme ) => ! theme.retired ) : restWpComThemes )
	);

	// 3. WP.org themes (only if the list of WP.com themes has reached the last page).
	if ( isLastPage ) {
		interlacedThemes.push(
			...validWpOrgThemes.filter( ( theme ) => theme.id !== matchingTheme?.id )
		);
	}

	return interlacedThemes;
}

export function getTierRouteParam() {
	return `:tier(${ Object.keys( THEME_TIERS ).join( '|' ) })?`;
}

export function isStaticFilter( currentFilter ) {
	return Object.values( STATIC_FILTERS ).includes( currentFilter );
}

/**
 * @param {Object} params
 * @param {string} [params.category] Theme category slug, omitted from URL if it matches the default static filter.
 * @param {string} [params.vertical] Vertical slug segment.
 * @param {string} [params.tier] Pricing tier slug (e.g. "free", "premium"). Omitted when "all".
 * @param {string} [params.filter] Additional filter segment appended as `/filter/{value}`.
 * @param {string} [params.siteSlug] Site slug appended at the end of the URL.
 * @param {string} [params.search] Search query string appended as a query parameter.
 * @param {string} [params.locale] Locale code used to localize the resulting path.
 * @param {boolean} [params.isLoggedIn] Whether the user is logged in, affects path localization.
 * @param {boolean} [params.isCollectionView] Whether to include the `/collection` segment.
 * @returns {string} The constructed theme showcase URL.
 */
export function constructThemeShowcaseUrl( {
	category,
	vertical,
	tier,
	filter,
	siteSlug,
	search,
	locale,
	isLoggedIn,
	isCollectionView,
} ) {
	const siteIdSection = siteSlug ? `/${ siteSlug }` : '';
	const categorySection = category && category !== DEFAULT_STATIC_FILTER ? `/${ category }` : '';
	const verticalSection = vertical ? `/${ vertical }` : '';
	const tierSection = tier && tier !== 'all' ? `/${ tier }` : '';

	let filterSection = filter ? `/filter/${ filter }` : '';
	filterSection = filterSection.replace( /\s/g, '+' );

	const collectionSection = isCollectionView ? `/collection` : '';

	let url = `/themes${ categorySection }${ verticalSection }${ tierSection }${ filterSection }${ collectionSection }${ siteIdSection }`;

	url = localizeThemesPath( url, locale, ! isLoggedIn );

	return buildRelativeSearchUrl( url, search );
}

export function shouldSelectSite( { isLoggedIn, siteCount, siteId } ) {
	return isLoggedIn && ! siteId && siteCount > 1;
}

export function shouldEnableThemesColorScheme( { isSiteRoute, isLoggedIn } ) {
	return ! isSiteRoute && isLoggedIn;
}
