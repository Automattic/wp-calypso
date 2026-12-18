import { siteStarterQuery } from '@automattic/api-queries';
import { useLocale } from '@automattic/i18n-utils';
import { formatNumber } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { VisuallyHidden } from '@wordpress/components';
import { useReducedMotion } from '@wordpress/compose';
import { __, isRTL, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LocalizedLink } from 'calypso/my-sites/patterns/components/localized-link';
import { StarterDeck } from 'calypso/site-starters/components/starter-deck';
import {
	useRecordSiteStartersEvent,
	type StarterClickSource,
} from 'calypso/site-starters/hooks/use-record-site-starters-event';
import {
	getResizedImageSrcSet,
	getResizedImageUrl,
} from 'calypso/site-starters/lib/get-resized-image-url';
import { getPhoneScreenshotUrl } from 'calypso/site-starters/lib/phone-screenshot';
import { getStarterPath } from 'calypso/site-starters/paths';
import type { SiteStarterSummary } from '@automattic/api-core';

import './style.scss';

const CARD_IMAGE_WIDTHS = [ 400, 800, 1200 ];

// Matches the grid columns in the directory's style.scss.
const CARD_IMAGE_SIZES =
	'(min-width: 1480px) 380px, (min-width: 960px) 28vw, (min-width: 782px) 36vw, (min-width: 600px) 45vw, 100vw';

type StarterCardProps = {
	starter: SiteStarterSummary;
	/** The list the card is in, and its place there from 1, for the click event. */
	source: StarterClickSource;
	position: number;
	isAboveTheFold?: boolean;
};

const CARD_HOLD_MS = 600;
// The cover, three interior pages and a phone. Manual browsing can reach a longer gallery.
const MAX_DECK_SIZE = 5;

type ImageState = 'decoded' | 'failed';
type ScreenshotPosition = { mode: 'hover' | 'focus' | 'manual'; index: number };

function useCardScreenshots( locale: string, slug: string ) {
	const reduceMotion = useReducedMotion();
	const [ position, setPosition ] = useState< ScreenshotPosition | null >( null );
	const [ imageStates, setImageStates ] = useState< Map< string, ImageState > >( () => new Map() );
	const [ visible, setVisible ] = useState( 0 );
	const hoverTimer = useRef< ReturnType< typeof setTimeout > | undefined >( undefined );
	const touch = useRef< { x: number; y: number } | null >( null );
	const swiped = useRef( false );
	const { data } = useQuery( {
		...siteStarterQuery( locale, slug ),
		enabled: position !== null,
		retry: false,
	} );
	// Keep decoded pages mounted so the deck can close smoothly and reopen without flashing.
	const images = position !== null || imageStates.size > 0 ? ( data?.images ?? [] ) : [];
	const count = images.length;
	const browsing = position?.mode === 'manual';
	const index = position && count ? ( ( position.index % count ) + count ) % count : 0;
	const state = index === 0 ? 'decoded' : imageStates.get( images[ index ].url );
	const showDeck = !! position && ! browsing && visible > 0;
	const autoplay = position?.mode === 'hover' && ! reduceMotion;
	const canAdvance = autoplay && index + 1 < Math.min( count, MAX_DECK_SIZE );

	// Count from the moment the page is ready. A failed download never stalls the deck.
	useEffect( () => {
		if ( ! canAdvance || ! state ) {
			return;
		}
		const advance = () =>
			setPosition( ( current ) =>
				current?.mode === 'hover' && current.index === index
					? { mode: 'hover', index: index + 1 }
					: current
			);
		if ( state === 'failed' ) {
			advance();
			return;
		}
		const timer = setTimeout( advance, CARD_HOLD_MS );
		return () => clearTimeout( timer );
	}, [ canAdvance, state, index ] );

	const markImage = ( url: string, result: ImageState ) => {
		setImageStates( ( current ) => new Map( current ).set( url, result ) );
	};

	const markReady = async ( element: HTMLImageElement, url: string ) => {
		try {
			await element.decode?.();
			markImage( url, 'decoded' );
		} catch {
			markImage( url, 'failed' );
		}
	};

	useLayoutEffect( () => {
		if ( state === 'decoded' ) {
			setVisible( index );
		}
	}, [ index, state ] );

	useEffect( () => () => clearTimeout( hoverTimer.current ), [] );

	const reset = () => {
		clearTimeout( hoverTimer.current );
		setPosition( null );
	};

	const preview = ( mode: 'hover' | 'focus' ) =>
		setPosition( ( current ) => current ?? { mode, index: 1 } );

	const step = ( delta: number ) => {
		clearTimeout( hoverTimer.current );
		setPosition( ( current ) => ( {
			mode: 'manual',
			index: ( current?.mode === 'manual' ? current.index : 0 ) + ( isRTL() ? -delta : delta ),
		} ) );
	};

	return {
		images,
		index,
		visible,
		browsing,
		showDeck,
		markReady,
		markImage,
		imageStates,
		preloadDeck: autoplay && showDeck,
		linkProps: {
			onPointerEnter: ( event: React.PointerEvent ) => {
				if ( event.pointerType === 'mouse' ) {
					hoverTimer.current = setTimeout( () => preview( 'hover' ), 80 );
				}
			},
			onPointerLeave: ( event: React.PointerEvent ) => {
				if ( event.pointerType === 'mouse' ) {
					reset();
				}
			},
			onBlur: reset,
			onFocus: ( event: React.FocusEvent< HTMLAnchorElement > ) => {
				if ( event.currentTarget.matches( ':focus-visible' ) ) {
					preview( 'focus' );
				}
			},
			onKeyDown: ( event: React.KeyboardEvent ) => {
				if ( event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ) {
					return;
				}
				if ( event.key === 'ArrowRight' || event.key === 'ArrowLeft' ) {
					event.preventDefault();
					step( event.key === 'ArrowRight' ? 1 : -1 );
				}
			},
			onClickCapture: ( event: React.MouseEvent ) => {
				if ( swiped.current && event.detail ) {
					event.preventDefault();
					event.stopPropagation();
				}
				swiped.current = false;
			},
			onPointerDown: () => {
				swiped.current = false;
			},
		},
		imageProps: {
			onTouchStart: ( event: React.TouchEvent ) => {
				const first = event.touches[ 0 ];
				touch.current = event.touches.length === 1 ? { x: first.clientX, y: first.clientY } : null;
			},
			onTouchEnd: ( event: React.TouchEvent ) => {
				const start = touch.current;
				touch.current = null;
				if ( ! start ) {
					return;
				}
				const end = event.changedTouches[ 0 ];
				const dx = start.x - end.clientX;
				if ( Math.abs( dx ) > 32 && Math.abs( dx ) > Math.abs( start.y - end.clientY ) ) {
					swiped.current = true;
					step( dx > 0 ? 1 : -1 );
				}
			},
		},
	};
}

export function StarterCard( {
	starter,
	source,
	position,
	isAboveTheFold = false,
}: StarterCardProps ) {
	const recordSiteStartersEvent = useRecordSiteStartersEvent();
	const locale = useLocale();
	const { slug, title, excerpt, image } = starter;
	const {
		images,
		index,
		visible,
		browsing,
		showDeck,
		markReady,
		markImage,
		imageStates,
		preloadDeck,
		linkProps,
		imageProps,
	} = useCardScreenshots( locale, slug );
	const imageUrl = image ? getResizedImageUrl( image.url, CARD_IMAGE_WIDTHS[ 1 ] ) : null;
	// A failed image leaves no gap in the fan. The cover always occupies the first slot.
	const dealt =
		showDeck && imageUrl
			? images
					.slice( 1, visible + 1 )
					.filter( ( page ) => imageStates.get( page.url ) === 'decoded' )
			: [];

	return (
		<>
			<LocalizedLink
				{ ...linkProps }
				className="site-starters-card"
				href={ getStarterPath( slug, false ) }
				onClick={ () =>
					recordSiteStartersEvent( 'calypso_site_starters_starter_click', {
						slug,
						source,
						position,
					} )
				}
			>
				<StarterDeck
					className={ clsx( 'site-starters-card__image', { 'is-browsing': browsing } ) }
					size={ dealt.length + 1 }
					cover={
						image && imageUrl
							? {
									src: imageUrl,
									srcSet: getResizedImageSrcSet( image.url, CARD_IMAGE_WIDTHS ),
									sizes: CARD_IMAGE_SIZES,
									width: image.width,
									height: image.height,
									// The title next to it names the link.
									alt: '',
									loading: isAboveTheFold ? 'eager' : 'lazy',
									decoding: 'async',
								}
							: undefined
					}
					{ ...imageProps }
				>
					{ images.map( ( screenshot, i ) => {
						// Load the remaining shots together once the initial pair is showing.
						const preload = preloadDeck && i > index && i < MAX_DECK_SIZE;
						if (
							i === 0 ||
							( ! browsing &&
								! preload &&
								i !== index &&
								imageStates.get( screenshot.url ) !== 'decoded' )
						) {
							return null;
						}
						const phoneUrl = getPhoneScreenshotUrl( screenshot );
						const src = phoneUrl ?? getResizedImageUrl( screenshot.url, CARD_IMAGE_WIDTHS[ 1 ] );
						if ( ! src ) {
							return null;
						}

						const slot = dealt.indexOf( screenshot );
						const slotNumber = slot >= 0 ? slot + 2 : undefined;
						const screenshotProps = {
							src,
							hidden: browsing && i !== visible,
							onLoad: ( event: React.SyntheticEvent< HTMLImageElement > ) =>
								markReady( event.currentTarget, screenshot.url ),
							onError: () => markImage( screenshot.url, 'failed' ),
						};
						if ( phoneUrl && ! browsing ) {
							return (
								<div
									key={ screenshot.url }
									className="site-starter-deck__phone"
									data-slot={ slotNumber }
								>
									<img { ...screenshotProps } alt="" decoding="async" />
								</div>
							);
						}

						return (
							<img
								key={ screenshot.url }
								{ ...screenshotProps }
								alt=""
								className="site-starter-deck__page"
								data-slot={ slotNumber }
								fetchPriority={ i === index ? 'high' : 'auto' }
								decoding="async"
							/>
						);
					} ) }
					{ browsing && images.length > 1 && (
						<span className="site-starters-card__dots" aria-hidden="true">
							{ images.map( ( item, i ) => (
								<span key={ item.id } className={ i === visible ? 'is-current' : undefined } />
							) ) }
						</span>
					) }
				</StarterDeck>
				<div className="site-starters-card__meta">
					<h3 className="site-starters-card__title">{ title }</h3>
					{ excerpt && <p className="site-starters-card__excerpt">{ excerpt }</p> }
				</div>
			</LocalizedLink>
			{ /* Outside the link, so it isn't read as part of the link's name, and always there, so
			screen readers pick up its first announcement. */ }
			<VisuallyHidden aria-live="polite">
				{ browsing && images.length > 1
					? sprintf(
							/* translators: 1: screenshot number, 2: screenshot count, 3: description. */
							__( 'Screenshot %1$s of %2$s. %3$s' ),
							formatNumber( visible + 1 ),
							formatNumber( images.length ),
							images[ visible ]?.alt ?? ''
						)
					: '' }
			</VisuallyHidden>
		</>
	);
}
