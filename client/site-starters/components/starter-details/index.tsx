import { siteStarterQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { fullscreen, settings } from '@wordpress/icons';
import { useCallback, useState } from 'react';
import { flushSync } from 'react-dom';
import { LocalizedLink } from 'calypso/my-sites/patterns/components/localized-link';
import { SiteStartersPageViewTracker } from 'calypso/site-starters/components/page-view-tracker';
import { RelatedStarters } from 'calypso/site-starters/components/related-starters';
import { SeoHead } from 'calypso/site-starters/components/seo-head';
import { StarterActions } from 'calypso/site-starters/components/starter-actions';
import { StarterCustomize } from 'calypso/site-starters/components/starter-customize';
import { StarterCustomizeDrawer } from 'calypso/site-starters/components/starter-customize-drawer';
import { StarterFullPreview } from 'calypso/site-starters/components/starter-full-preview';
import { StarterGallery } from 'calypso/site-starters/components/starter-gallery';
import { StarterPreview } from 'calypso/site-starters/components/starter-preview';
import { StarterPreviewDock } from 'calypso/site-starters/components/starter-preview-dock';
import { StarterPrompt } from 'calypso/site-starters/components/starter-prompt';
import { SiteStartersContext, useSiteStartersContext } from 'calypso/site-starters/context';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import {
	getPreviewFrameUrl,
	useStarterCustomization,
} from 'calypso/site-starters/hooks/use-starter-customization';
import { getDraftDescription } from 'calypso/site-starters/lib/draft-description';
import { getCategoryPath, getStartersPath } from 'calypso/site-starters/paths';
import type { SiteStarter } from '@automattic/api-core';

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

function StarterDetailsContent( { starter }: { starter: SiteStarter } ) {
	const { slug, title, excerpt, content, images, categories, preview_url, user_prompt } = starter;
	const { locale } = useSiteStartersContext();
	const description = getDraftDescription( slug, locale, content );
	const primaryCategory = categories[ 0 ];
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const customization = useStarterCustomization();
	// The preview site doesn't read the visitor's choices yet, so it isn't reloaded with them: that
	// would only flash it and lose the scroll position.
	const previewSrc = preview_url ? getPreviewFrameUrl( preview_url ) : undefined;
	const [ isFullPreviewOpen, setIsFullPreviewOpen ] = useState( false );
	const [ isDrawerOpen, setIsDrawerOpen ] = useState( false );
	const changeFullPreview = useCallback( ( isOpen: boolean ) => {
		if (
			document.startViewTransition &&
			! window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches
		) {
			document.documentElement.classList.add( 'is-starter-preview-transition' );
			const transition = document.startViewTransition( () => {
				flushSync( () => setIsFullPreviewOpen( isOpen ) );
			} );
			void transition.finished
				.finally( () => {
					document.documentElement.classList.remove( 'is-starter-preview-transition' );
				} )
				.catch( () => {} );
		} else {
			setIsFullPreviewOpen( isOpen );
		}
	}, [] );
	const closeFullPreview = useCallback( () => changeFullPreview( false ), [ changeFullPreview ] );
	const closeDrawer = useCallback( () => setIsDrawerOpen( false ), [] );

	return (
		<div className="site-starter-details">
			<SeoHead title={ title } description={ excerpt } image={ images[ 0 ] } />
			<SiteStartersPageViewTracker path="/starters/:slug" title="Site Starters > Starter" />

			<div className="site-starter-details__page">
				<div className="site-starter-details__main">
					<div className="site-starter-details__stage-bar">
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
					</div>

					<div className="site-starter-details__stage">
						{ previewSrc ? (
							<StarterPreview src={ previewSrc } title={ title } />
						) : (
							<StarterGallery images={ images } title={ title } />
						) }
						{ previewSrc && (
							<StarterPreviewDock transitionActive={ ! isFullPreviewOpen }>
								<Button
									__next40pxDefaultSize
									className="site-starter-details__full-preview"
									variant="secondary"
									icon={ fullscreen }
									onClick={ () => {
										changeFullPreview( true );
										recordSiteStartersEvent( 'calypso_site_starters_full_preview_open' );
									} }
								>
									{ __( 'Full preview' ) }
								</Button>
							</StarterPreviewDock>
						) }
					</div>

					<aside className="site-starter-details__sidebar">
						<div className="site-starter-details__intro">
							<h1 className="site-starter-details__title">{ title }</h1>
							{ excerpt && <p className="site-starter-details__excerpt">{ excerpt }</p> }
						</div>
						<StarterCustomize
							className="site-starter-details__customize"
							customization={ customization }
						/>
						<div className="site-starter-details__actions">
							<Button
								__next40pxDefaultSize
								className="site-starter-details__customize-toggle"
								variant="secondary"
								icon={ settings }
								onClick={ () => {
									setIsDrawerOpen( true );
									recordSiteStartersEvent( 'calypso_site_starters_customize_open' );
								} }
							>
								{ __( 'Customize' ) }
							</Button>
							<StarterActions slug={ slug } customization={ customization.values } />
							<StarterPrompt className="site-starter-details__prompt" prompt={ user_prompt } />
						</div>
					</aside>
				</div>

				<div className="site-starter-details__lower">
					<div className="site-starter-details__about">
						{ description && (
							<section aria-labelledby="site-starter-details-description-heading">
								<h2 id="site-starter-details-description-heading">{ __( 'About this site' ) }</h2>
								<div
									className="site-starter-details__content"
									// Rendered by WordPress from the starters content site, whose editors can't post
									// unfiltered HTML, as the theme details page does with theme descriptions.
									// eslint-disable-next-line react/no-danger
									dangerouslySetInnerHTML={ { __html: description } }
								/>
							</section>
						) }
					</div>

					{ categories.length > 0 && (
						<div className="site-starter-details__facts">
							<h2>{ __( 'Category' ) }</h2>
							<StarterCategories categories={ categories } />
						</div>
					) }
				</div>
			</div>

			{ primaryCategory && (
				<RelatedStarters category={ primaryCategory } excludeSlug={ starter.slug } />
			) }

			{ isFullPreviewOpen && previewSrc && (
				<StarterFullPreview
					slug={ slug }
					title={ title }
					src={ previewSrc }
					prompt={ user_prompt }
					customization={ customization }
					onClose={ closeFullPreview }
				/>
			) }

			{ isDrawerOpen && (
				<StarterCustomizeDrawer
					slug={ slug }
					title={ title }
					previewSrc={ previewSrc }
					customization={ customization }
					onClose={ closeDrawer }
				/>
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
			{ /* A new starter starts fresh: nothing typed or picked carries over from the last one. */ }
			<StarterDetailsContent key={ starter.slug } starter={ starter } />
		</SiteStartersContext.Provider>
	);
}
