import { siteStarterQuery } from '@automattic/api-queries';
import { useLocalizeUrl } from '@automattic/i18n-utils';
import { useQuery } from '@tanstack/react-query';
import { Button, __experimentalHeading as Heading } from '@wordpress/components';
import { useMediaQuery } from '@wordpress/compose';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { arrowLeft, fullscreen, Icon, wordpress } from '@wordpress/icons';
import { useCallback, useState } from 'react';
import { flushSync } from 'react-dom';
import { LocalizedLink } from 'calypso/my-sites/patterns/components/localized-link';
import { SiteStartersPageViewTracker } from 'calypso/site-starters/components/page-view-tracker';
import { RelatedStarters } from 'calypso/site-starters/components/related-starters';
import { SeoHead } from 'calypso/site-starters/components/seo-head';
import { StarterActions } from 'calypso/site-starters/components/starter-actions';
import { StarterCustomize } from 'calypso/site-starters/components/starter-customize';
import { StarterCustomizeDrawer } from 'calypso/site-starters/components/starter-customize-drawer';
import { StarterGallery } from 'calypso/site-starters/components/starter-gallery';
import { StarterPreview } from 'calypso/site-starters/components/starter-preview';
import {
	PreviewDeviceToggle,
	StarterPreviewDock,
	type PreviewDevice,
} from 'calypso/site-starters/components/starter-preview-dock';
import { StarterPrompt } from 'calypso/site-starters/components/starter-prompt';
import { SiteStartersContext, useSiteStartersContext } from 'calypso/site-starters/context';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import {
	getPreviewFrameUrl,
	useStarterCustomization,
} from 'calypso/site-starters/hooks/use-starter-customization';
import { getDemoHighlights } from 'calypso/site-starters/lib/demo-highlights';
import { getDraftDescription } from 'calypso/site-starters/lib/draft-description';
import { getCategoryPath, getStartersPath } from 'calypso/site-starters/paths';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import type { SiteStarter, SiteStarterTheme } from '@automattic/api-core';

import './style.scss';

const loadPreview = () =>
	import(
		/* webpackChunkName: "async-load-calypso-site-starters-components-starter-preview-modal" */
		'calypso/site-starters/components/starter-preview-modal'
	);
type PreviewModule = Awaited< ReturnType< typeof loadPreview > >;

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

function StarterHighlights( { slug }: { slug: string } ) {
	const { locale } = useSiteStartersContext();
	const highlights = getDemoHighlights( slug, locale );
	if ( ! highlights.length ) {
		return null;
	}

	return (
		<section
			className="site-starter-details__highlights"
			aria-labelledby="site-starter-highlights-heading"
		>
			<Heading level={ 2 } size={ 16 } id="site-starter-highlights-heading">
				{ __( 'Highlights' ) }
			</Heading>
			<ul>
				{ highlights.map( ( { icon, label } ) => (
					<li key={ label }>
						<Icon icon={ icon } size={ 20 } aria-hidden="true" />
						{ label }
					</li>
				) ) }
			</ul>
		</section>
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
	const { slug, title, excerpt, content, images, categories, theme, preview_url, user_prompt } =
		starter;
	const { locale } = useSiteStartersContext();
	const description = getDraftDescription( slug, locale, content );
	const primaryCategory = categories[ 0 ];
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const customization = useStarterCustomization( starter.questions );
	const prompt =
		user_prompt &&
		[
			sprintf(
				/* translators: 1: starter name, 2: public starter link. */
				__( 'Help me make the “%1$s” WordPress.com starter my own. %2$s' ),
				title,
				starter.link
			),
			__(
				'Start with one short question about a specific part of this design I might want to keep or change. Ask one question at a time.'
			),
			user_prompt,
		].join( '\n\n' );
	const isMobile = useMediaQuery( '(max-width: 782px)' );
	// The preview site doesn't read the visitor's choices yet, so it isn't reloaded with them: that
	// would only flash it and lose the scroll position.
	const previewSrc = preview_url ? getPreviewFrameUrl( preview_url ) : undefined;
	const isPhone = useMediaQuery( '(max-width: 600px)' );
	const [ selectedDevice, setSelectedDevice ] = useState< PreviewDevice >();
	const device = selectedDevice ?? ( isPhone ? 'mobile' : 'desktop' );
	const [ previewModule, setPreviewModule ] = useState< PreviewModule | null >( null );
	const isFullPreviewOpen = !! previewModule;
	const [ isPreviewHovered, setIsPreviewHovered ] = useState( false );
	const [ isCustomizing, setIsCustomizing ] = useState( false );
	const showFields = ! isMobile && ( isCustomizing || ! prompt );
	const changeFullPreview = useCallback( ( next: PreviewModule | null ) => {
		if (
			document.startViewTransition &&
			! window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches
		) {
			document.documentElement.classList.add( 'is-starter-preview-transition' );
			const transition = document.startViewTransition( () => {
				flushSync( () => setPreviewModule( next ) );
			} );
			void transition.finished
				.finally( () => {
					document.documentElement.classList.remove( 'is-starter-preview-transition' );
				} )
				.catch( () => {} );
		} else {
			setPreviewModule( next );
		}
	}, [] );
	const closeFullPreview = useCallback( () => changeFullPreview( null ), [ changeFullPreview ] );
	const closeDrawer = useCallback( () => setIsCustomizing( false ), [] );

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
							<>
								<div className="site-starter-details__viewport" data-device={ device }>
									<StarterPreview
										src={ previewSrc }
										title={ title }
										device={ device }
										isHovered={ isPreviewHovered && ! isFullPreviewOpen }
									/>
								</div>
								<StarterPreviewDock
									className="site-starter-details__dock"
									transitionActive={ ! isFullPreviewOpen }
								>
									<PreviewDeviceToggle device={ device } onChange={ setSelectedDevice } />
									<Button
										__next40pxDefaultSize
										size="compact"
										className="site-starter-details__full-preview"
										aria-haspopup="dialog"
										onPointerEnter={ ( event: React.PointerEvent ) =>
											setIsPreviewHovered( event.pointerType === 'mouse' )
										}
										onPointerLeave={ () => setIsPreviewHovered( false ) }
										onClick={ async () => {
											recordSiteStartersEvent( 'calypso_site_starters_preview_click' );
											// Load the dialog before capturing the toolbar's view transition.
											changeFullPreview( await loadPreview() );
										} }
									>
										<Icon icon={ fullscreen } size={ 18 } />
										{ __( 'Full preview' ) }
									</Button>
								</StarterPreviewDock>
							</>
						) : (
							<StarterGallery images={ images } title={ title } />
						) }
					</div>

					<aside className="site-starter-details__sidebar">
						<div className="site-starter-details__intro">
							<h1 className="site-starter-details__title">{ title }</h1>
							{ excerpt && <p className="site-starter-details__excerpt">{ excerpt }</p> }
							{ theme && <StarterTheme theme={ theme } /> }
						</div>
						<div className="site-starter-details__actions">
							{ ! showFields && prompt && (
								<div className="site-starter-details__options">
									<h2>{ __( 'Make it yours' ) }</h2>
									<p>
										{ __(
											'Open this starter in your AI app and tell it what you’d like to change.'
										) }
									</p>
									<StarterPrompt prompt={ prompt } />
								</div>
							) }
							{ ( prompt || isMobile ) && (
								<Button
									__next40pxDefaultSize
									className="site-starter-details__customize-toggle"
									variant={ showFields ? 'tertiary' : 'primary' }
									aria-haspopup={ isMobile ? 'dialog' : undefined }
									onClick={ () => {
										if ( ! showFields ) {
											recordSiteStartersEvent( 'calypso_site_starters_customize_open' );
										}
										setIsCustomizing( ! showFields );
									} }
								>
									<Icon icon={ showFields ? arrowLeft : wordpress } size={ 22 } />
									{ showFields ? __( 'Back to options' ) : __( 'Build on WordPress.com' ) }
								</Button>
							) }
							{ showFields && (
								<>
									<StarterCustomize customization={ customization } />
									<StarterActions slug={ slug } customization={ customization.values } />
								</>
							) }
							<StarterHighlights slug={ slug } />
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

			{ previewModule && previewSrc && (
				<previewModule.StarterPreviewModal
					previewUrl={ preview_url }
					slug={ slug }
					title={ title }
					src={ previewSrc }
					prompt={ prompt }
					device={ device }
					onDeviceChange={ setSelectedDevice }
					customization={ customization.values }
					onClose={ closeFullPreview }
				/>
			) }

			{ isMobile && isCustomizing && ! isFullPreviewOpen && (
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
