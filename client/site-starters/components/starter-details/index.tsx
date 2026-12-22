import { siteStarterQuery } from '@automattic/api-queries';
import { useLocalizeUrl } from '@automattic/i18n-utils';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { useMediaQuery } from '@wordpress/compose';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { fullscreen, Icon } from '@wordpress/icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { LocalizedLink } from 'calypso/my-sites/patterns/components/localized-link';
import { SiteStartersPageViewTracker } from 'calypso/site-starters/components/page-view-tracker';
import { RelatedStarters } from 'calypso/site-starters/components/related-starters';
import { SeoHead } from 'calypso/site-starters/components/seo-head';
import { StarterActions } from 'calypso/site-starters/components/starter-actions';
import { StarterBuildModal } from 'calypso/site-starters/components/starter-build-modal';
import { StarterCustomize } from 'calypso/site-starters/components/starter-customize';
import { StarterGallery } from 'calypso/site-starters/components/starter-gallery';
import { StarterPreview } from 'calypso/site-starters/components/starter-preview';
import {
	PreviewDeviceToggle,
	StarterPreviewDock,
	type PreviewDevice,
} from 'calypso/site-starters/components/starter-preview-dock';
import { StarterPrompt } from 'calypso/site-starters/components/starter-prompt';
import { getSupportedQuestions } from 'calypso/site-starters/components/starter-questions';
import { getThumbUrl, StarterThumbs } from 'calypso/site-starters/components/starter-thumbs';
import { SiteStartersContext, useSiteStartersContext } from 'calypso/site-starters/context';
import { useRecordSiteStartersEvent } from 'calypso/site-starters/hooks/use-record-site-starters-event';
import { getReplaySiteId, useStarterBuild } from 'calypso/site-starters/hooks/use-starter-build';
import { useStarterCustomization } from 'calypso/site-starters/hooks/use-starter-customization';
import { getResizedImageUrl } from 'calypso/site-starters/lib/get-resized-image-url';
import { getPhoneScreenshotUrl } from 'calypso/site-starters/lib/phone-screenshot';
import { preloadImage, preloadWhenIdle } from 'calypso/site-starters/lib/preload-images';
import { getPreviewFrameUrl } from 'calypso/site-starters/lib/preview-frame-url';
import { getCategoryPath, getStartersPath } from 'calypso/site-starters/paths';
import { useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import type { SiteStarter, SiteStarterTheme } from '@automattic/api-core';

import './style.scss';

// Starters here are WooCommerce stores, whose carts only work outside the preview frame.
const STORE_CATEGORY = 'store';

const loadPreview = () =>
	import(
		/* webpackChunkName: "async-load-calypso-site-starters-components-starter-preview-modal" */
		'calypso/site-starters/components/starter-preview-modal'
	);
type PreviewModule = Awaited< ReturnType< typeof loadPreview > >;

// The full preview gets its own history entry, so the browser's Back button closes it instead of
// leaving the starter.
const FULL_PREVIEW_HISTORY_KEY = 'siteStarterFullPreview';

const getFullPreviewEntry = ( state: unknown ) =>
	( state as Record< string, unknown > | null )?.[ FULL_PREVIEW_HISTORY_KEY ];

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

// The screenshot as shown over the preview: phone shots at full size for their crop.
const getStageUrl = ( image: SiteStarter[ 'images' ][ number ] ) =>
	getPhoneScreenshotUrl( image ) ?? getResizedImageUrl( image.url, 1600 );

function StarterDetailsContent( { starter }: { starter: SiteStarter } ) {
	const { slug, title, excerpt, content, images, categories, theme, preview_url } = starter;
	const primaryCategory = categories[ 0 ];
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const customization = useStarterCustomization( getSupportedQuestions( starter.questions ) );
	// The AI prompt carries the name and description the visitor typed, if any.
	const promptSource = {
		slug,
		name: customization.answers.site_name,
		description: customization.answers.site_description,
	};
	const answers = customization.questions.map( ( { id } ) => customization.answers[ id ] ?? '' );
	// The preview site doesn't read the visitor's choices yet, so it isn't reloaded with them: that
	// would only flash it and lose the scroll position.
	const previewSrc = preview_url ? getPreviewFrameUrl( preview_url ) : undefined;
	const isPhone = useMediaQuery( '(max-width: 600px)' );
	const [ selectedDevice, setSelectedDevice ] = useState< PreviewDevice >();
	const device = selectedDevice ?? ( isPhone ? 'mobile' : 'desktop' );
	// The first thumb is the live preview; the rest swap in a screenshot. A card opens the page on
	// the screenshot it was showing.
	const { screenshot: openingScreenshot } = useSiteStartersContext();
	const [ shot, setShot ] = useState( () =>
		openingScreenshot && openingScreenshot <= images.length ? openingScreenshot - 1 : 0
	);
	const pickShot = ( next: number ) => {
		setShot( next );
		const url = new URL( window.location.href );
		if ( next > 0 ) {
			url.searchParams.set( 'screenshot', String( next + 1 ) );
		} else {
			url.searchParams.delete( 'screenshot' );
		}
		window.history.replaceState( window.history.state, '', url );
	};
	const shown = shot > 0 ? images[ shot ] : undefined;
	const shownSrc = shown && getStageUrl( shown );
	// Once the page has loaded, fetch the other screenshots while the browser is idle, so a
	// click on a thumb shows its screenshot straight away.
	useEffect( () => {
		if ( ! previewSrc ) {
			return;
		}
		return preloadWhenIdle( images.slice( 1 ).map( getStageUrl ) );
	}, [ images, previewSrc ] );
	const [ previewModule, setPreviewModule ] = useState< PreviewModule | null >( null );
	const isFullPreviewOpen = !! previewModule;
	const [ isPreviewHovered, setIsPreviewHovered ] = useState( false );
	const [ isCustomizing, setIsCustomizing ] = useState( false );
	const isLoggedIn = useSelector( isUserLoggedIn );
	const [ isBuilding, setIsBuilding ] = useState( false );
	const build = useStarterBuild( {
		slug,
		questions: customization.questions,
		answers: customization.answers,
		isStarted: isBuilding,
	} );
	// The build is started here for someone signed in. Signed out, the form goes to the setup flow,
	// which signs them in first.
	const startBuild =
		customization.formId && ( isLoggedIn || getReplaySiteId() )
			? () => setIsBuilding( true )
			: undefined;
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
	// Each opening gets its own entry, told apart from ones an earlier opening left in the history.
	const fullPreviewEntry = useRef< { id: string; href: string } | null >( null );
	const openFullPreview = useCallback(
		( next: PreviewModule ) => {
			const id = `${ Date.now() }-${ Math.random() }`;
			fullPreviewEntry.current = { id, href: window.location.href };
			window.history.pushState( { ...window.history.state, [ FULL_PREVIEW_HISTORY_KEY ]: id }, '' );
			changeFullPreview( next );
		},
		[ changeFullPreview ]
	);
	const closeFullPreview = useCallback( () => {
		changeFullPreview( null );
		if (
			fullPreviewEntry.current &&
			getFullPreviewEntry( window.history.state ) === fullPreviewEntry.current.id
		) {
			// Leave the preview's history entry without letting the router render the page again.
			window.addEventListener( 'popstate', ( event ) => event.stopImmediatePropagation(), {
				capture: true,
				once: true,
			} );
			window.history.back();
		}
	}, [ changeFullPreview ] );
	useEffect( () => {
		if ( ! isFullPreviewOpen ) {
			return;
		}
		// Capturing runs before the router's own listener, which would render the page again.
		const onPopState = ( event: PopStateEvent ) => {
			const entry = fullPreviewEntry.current;
			if (
				! entry ||
				getFullPreviewEntry( event.state ) === entry.id ||
				window.location.href !== entry.href
			) {
				return;
			}
			event.stopImmediatePropagation();
			changeFullPreview( null );
		};
		window.addEventListener( 'popstate', onPopState, { capture: true } );
		return () => window.removeEventListener( 'popstate', onPopState, { capture: true } );
	}, [ isFullPreviewOpen, changeFullPreview ] );
	const fieldsRef = useRef< HTMLDivElement >( null );
	// Start with this design in full preview closes it: carry focus on to the first field.
	useEffect( () => {
		if ( isCustomizing && ! isFullPreviewOpen ) {
			fieldsRef.current?.querySelector< HTMLElement >( 'input, textarea' )?.focus();
		}
	}, [ isCustomizing, isFullPreviewOpen ] );
	const openCustomization = () => {
		if ( isFullPreviewOpen ) {
			closeFullPreview();
		}
		recordSiteStartersEvent( 'calypso_site_starters_customize_open' );
		setIsCustomizing( true );
	};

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
								{ /* Bounds the Full preview button's click area to the preview, not the thumbs. */ }
								<div className="site-starter-details__frame">
									<div className="site-starter-details__viewport" data-device={ device }>
										<StarterPreview
											src={ previewSrc }
											title={ title }
											device={ device }
											isHovered={ isPreviewHovered && ! isFullPreviewOpen && ! shown }
										/>
										{ /* Over the live preview, which stays loaded underneath. */ }
										{ shown && shownSrc && (
											<img
												key={ shown.url }
												className="site-starter-details__screenshot"
												src={ shownSrc }
												// The thumb is already loaded: it stands in until the full image arrives.
												style={ { backgroundImage: `url(${ getThumbUrl( shown ) })` } }
												fetchPriority="high"
												alt={ shown.alt ?? '' }
											/>
										) }
									</div>
									<StarterPreviewDock
										className="site-starter-details__dock"
										transitionActive={ ! isFullPreviewOpen }
									>
										<PreviewDeviceToggle
											device={ device }
											onChange={ ( next: PreviewDevice ) => {
												// Switching device is about the live site, so go back to it.
												pickShot( 0 );
												setSelectedDevice( next );
											} }
										/>
										<Button
											__next40pxDefaultSize
											size="compact"
											className="site-starter-details__full-preview"
											aria-haspopup="dialog"
											onPointerEnter={ ( event: React.PointerEvent ) =>
												setIsPreviewHovered( event.pointerType === 'mouse' )
											}
											onPointerLeave={ () => setIsPreviewHovered( false ) }
											onClick={ () => {
												recordSiteStartersEvent( 'calypso_site_starters_preview_click' );
												// Load the dialog before capturing the toolbar's view transition. If its
												// chunk is gone, say after a deploy, the site opens in a new tab instead.
												loadPreview().then( openFullPreview, () =>
													window.open( preview_url, '_blank', 'noopener,noreferrer' )
												);
											} }
										>
											<Icon icon={ fullscreen } size={ 18 } />
											{ __( 'Full preview' ) }
										</Button>
									</StarterPreviewDock>
								</div>
								{ images.length > 1 && (
									<StarterThumbs
										className="site-starter-details__thumbs"
										label={ __( 'Screenshots' ) }
										images={ images }
										current={ shot }
										onPick={ pickShot }
										// Pointing at a thumb is a strong hint: start its screenshot now.
										onHover={ ( i ) => i > 0 && preloadImage( getStageUrl( images[ i ] ) ) }
									/>
								) }
							</>
						) : (
							<StarterGallery
								images={ images }
								title={ title }
								initialIndex={ shot }
								onSelect={ pickShot }
							/>
						) }
					</div>

					<aside className="site-starter-details__sidebar">
						<div className="site-starter-details__intro">
							<h1 className="site-starter-details__title">{ title }</h1>
							{ excerpt && <p className="site-starter-details__excerpt">{ excerpt }</p> }
							{ theme && <StarterTheme theme={ theme } /> }
						</div>
						<div className="site-starter-details__actions">
							<div className="site-starter-details__fields" ref={ fieldsRef }>
								<StarterCustomize
									slug={ slug }
									customization={ customization }
									// Once Start with this design in full preview has brought the visitor here, the
									// start counts as begun there, however they submit.
									source={ isCustomizing ? 'full_preview' : 'sidebar' }
								/>
							</div>
							<div className="site-starter-details__options">
								<StarterPrompt className="site-starter-details__ai" { ...promptSource } />
							</div>
							<StarterActions
								className="site-starter-details__customize-toggle"
								variant="secondary"
								slug={ slug }
								source={ isCustomizing ? 'full_preview' : 'sidebar' }
								answers={ answers }
								formId={ customization.formId }
								onStart={ startBuild }
							/>
						</div>
					</aside>
				</div>

				<div className="site-starter-details__lower">
					<div className="site-starter-details__about">
						{ content && (
							<section aria-labelledby="site-starter-details-description-heading">
								<h2 id="site-starter-details-description-heading">{ __( 'About this site' ) }</h2>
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
					slug={ slug }
					title={ title }
					src={ previewSrc }
					promptSource={ promptSource }
					answers={ answers }
					device={ device }
					onDeviceChange={ setSelectedDevice }
					onClose={ closeFullPreview }
					onCustomize={ customization.formId ? openCustomization : undefined }
					storeUrl={
						categories.some( ( category ) => category.slug === STORE_CATEGORY )
							? preview_url
							: undefined
					}
				/>
			) }

			{ isBuilding && (
				<StarterBuildModal title={ title } siteId={ build.siteId } startError={ build.error } />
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
