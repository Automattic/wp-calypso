import { siteStarterQuery } from '@automattic/api-queries';
import { useLocalizeUrl } from '@automattic/i18n-utils';
import { useQuery } from '@tanstack/react-query';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { LocalizedLink } from 'calypso/my-sites/patterns/components/localized-link';
import { SiteStartersPageViewTracker } from 'calypso/site-starters/components/page-view-tracker';
import { RelatedStarters } from 'calypso/site-starters/components/related-starters';
import { SeoHead } from 'calypso/site-starters/components/seo-head';
import { StarterActions } from 'calypso/site-starters/components/starter-actions';
import { StarterGallery } from 'calypso/site-starters/components/starter-gallery';
import { SiteStartersContext, useSiteStartersContext } from 'calypso/site-starters/context';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import { getCategoryPath, getStartersPath } from 'calypso/site-starters/paths';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import type { SiteStarter, SiteStarterTheme } from '@automattic/api-core';

import './style.scss';

function StarterCategories( { categories }: Pick< SiteStarter, 'categories' > ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();

	if ( ! categories.length ) {
		return null;
	}

	return (
		<ul className="site-starter-details__categories" aria-label={ __( 'Categories' ) }>
			{ categories.map( ( { slug, name } ) => (
				<li key={ slug }>
					<LocalizedLink
						className="site-starter-details__category"
						href={ getCategoryPath( slug, false ) }
						onClick={ () =>
							recordSiteStartersEvent( 'calypso_site_starters_category_click', { category: slug } )
						}
					>
						{ name }
					</LocalizedLink>
				</li>
			) ) }
		</ul>
	);
}

function StarterTheme( { theme }: { theme: SiteStarterTheme } ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const localizeUrl = useLocalizeUrl();
	const isLoggedIn = useSelector( isUserLoggedIn );

	return (
		<p className="site-starter-details__theme">
			{ createInterpolateElement(
				/* translators: <theme /> is the name of the WordPress.com theme the starter is built on, linked to the theme's page. */
				__( 'Based on the <theme /> theme' ),
				{
					theme: (
						<a
							href={ localizeUrl( theme.link, undefined, isLoggedIn, true ) }
							onClick={ () =>
								recordSiteStartersEvent( 'calypso_site_starters_theme_click', {
									theme: theme.slug,
								} )
							}
						>
							{ theme.name }
						</a>
					),
				}
			) }
		</p>
	);
}

function StarterDetailsContent( { starter }: { starter: SiteStarter } ) {
	const { slug, title, excerpt, content, images, categories, theme, preview_url, questions } =
		starter;
	const primaryCategory = categories[ 0 ];

	return (
		<div className="site-starter-details">
			<SeoHead title={ title } description={ excerpt } image={ images[ 0 ] } />
			<SiteStartersPageViewTracker path="/starters/:slug" title="Site Starters > Starter" />

			<div className="site-starter-details__page">
				<nav className="site-starter-details__breadcrumb" aria-label={ __( 'Breadcrumb' ) }>
					<LocalizedLink href={ getStartersPath( false ) }>{ __( 'Starters' ) }</LocalizedLink>
					{ primaryCategory && (
						<>
							<span aria-hidden="true">/</span>
							<LocalizedLink href={ getCategoryPath( primaryCategory.slug, false ) }>
								{ primaryCategory.name }
							</LocalizedLink>
						</>
					) }
				</nav>

				<div className="site-starter-details__main">
					<StarterGallery images={ images } title={ title } />

					<aside className="site-starter-details__sidebar">
						<h1 className="site-starter-details__title">{ title }</h1>
						{ excerpt && <p className="site-starter-details__excerpt">{ excerpt }</p> }
						{ theme && <StarterTheme theme={ theme } /> }
						<StarterActions
							slug={ slug }
							previewUrl={ preview_url }
							title={ title }
							questions={ questions }
						/>
						<StarterCategories categories={ categories } />
					</aside>
				</div>

				{ content && (
					<section
						className="site-starter-details__description"
						aria-labelledby="site-starter-details-description-heading"
					>
						<h2 id="site-starter-details-description-heading">{ __( 'About this starter' ) }</h2>
						<div
							className="site-starter-details__content"
							// Rendered by WordPress from the starters content site, whose editors can't post
							// unfiltered HTML, as the theme details page does with theme descriptions.
							// eslint-disable-next-line react/no-danger
							dangerouslySetInnerHTML={ { __html: content } }
						/>
					</section>
				) }
			</div>

			{ primaryCategory && (
				<RelatedStarters category={ primaryCategory } excludeSlug={ starter.slug } />
			) }
		</div>
	);
}

/**
 * The page for one starter. Its events carry the starter's first category, since the URL names none.
 */
export function SiteStarterDetails() {
	const context = useSiteStartersContext();
	const { data: starter } = useQuery( siteStarterQuery( context.locale, context.slug ?? '' ) );

	if ( ! starter ) {
		return null;
	}

	return (
		<SiteStartersContext.Provider value={ { ...context, category: starter.categories[ 0 ]?.slug } }>
			<StarterDetailsContent key={ starter.slug } starter={ starter } />
		</SiteStartersContext.Provider>
	);
}
