import { siteStarterQuery } from '@automattic/api-queries';
import { useLocale } from '@automattic/i18n-utils';
import { formatNumber } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { VisuallyHidden } from '@wordpress/components';
import { __, isRTL, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LocalizedLink } from 'calypso/my-sites/patterns/components/localized-link';
import { StarterThumbs } from 'calypso/site-starters/components/starter-thumbs';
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

type ImageState = 'decoded' | 'failed';
// Hovering a thumb picks it. Focus, keys and swipes step one at a time.
type ScreenshotPosition = { mode: 'hover' | 'focus' | 'manual'; index: number };

// How long the thumbs take to rise into place: the last one's delay and rise in the stylesheet,
// for a strip of up to six.
const THUMBS_SETTLE_MS = 40 + 5 * 30 + 260;

function useCardScreenshots( locale: string, slug: string ) {
	const [ position, setPosition ] = useState< ScreenshotPosition | null >( null );
	const [ imageStates, setImageStates ] = useState< Map< string, ImageState > >( () => new Map() );
	const [ thumbStates, setThumbStates ] = useState< Map< string, boolean > >( () => new Map() );
	const [ visible, setVisible ] = useState( 0 );
	// Set the moment the pointer arrives, so the screenshots load during the hover delay.
	const [ wanted, setWanted ] = useState( false );
	const [ waited, setWaited ] = useState( false );
	const hoverTimer = useRef< ReturnType< typeof setTimeout > | undefined >( undefined );
	const touch = useRef< { x: number; y: number } | null >( null );
	const swiped = useRef( false );
	const { data } = useQuery( {
		...siteStarterQuery( locale, slug ),
		enabled: wanted,
		retry: false,
	} );
	// Once wanted, the screenshots and thumbs stay mounted, so the strip can slide in and out.
	const images = wanted ? ( data?.images ?? [] ) : [];
	const count = images.length;
	const thumbsReady = images.every( ( screenshot ) => thumbStates.has( screenshot.url ) );
	const open = position !== null && count > 1 && ( thumbsReady || waited );
	const index = position && count ? ( ( position.index % count ) + count ) % count : 0;
	const state = index === 0 ? 'decoded' : imageStates.get( images[ index ].url );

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

	// Until the next screenshot is ready, the last good one stays in place.
	useLayoutEffect( () => {
		if ( ! position ) {
			setVisible( 0 );
		} else if ( state === 'decoded' ) {
			setVisible( index );
		}
	}, [ position, index, state ] );

	useEffect( () => () => clearTimeout( hoverTimer.current ), [] );

	// On a slow connection, open without the last thumbs rather than not at all.
	const hovered = position !== null;
	useEffect( () => {
		if ( ! hovered ) {
			setWaited( false );
			return;
		}
		const timer = setTimeout( () => setWaited( true ), 600 );
		return () => clearTimeout( timer );
	}, [ hovered ] );

	// Names wait until the thumbs have finished rising, or a tooltip rises with its thumb.
	const [ settled, setSettled ] = useState( false );
	useEffect( () => {
		if ( ! open ) {
			setSettled( false );
			return;
		}
		const timer = setTimeout( () => setSettled( true ), THUMBS_SETTLE_MS );
		return () => clearTimeout( timer );
	}, [ open ] );

	const markThumb = ( url: string, loaded: boolean ) => {
		setThumbStates( ( current ) => new Map( current ).set( url, loaded ) );
	};

	const reset = () => {
		clearTimeout( hoverTimer.current );
		setPosition( null );
	};

	const hoverThumb = ( thumb: number ) =>
		setPosition( ( current ) => ( current ? { mode: 'hover', index: thumb } : current ) );

	const step = ( delta: number ) => {
		clearTimeout( hoverTimer.current );
		setWanted( true );
		setPosition( ( current ) => ( {
			mode: 'manual',
			index: ( current ? current.index : index ) + ( isRTL() ? -delta : delta ),
		} ) );
	};

	return {
		images,
		index,
		visible,
		open,
		settled,
		wanted,
		announce: position?.mode === 'manual' && count > 1,
		markReady,
		markImage,
		markThumb,
		hoverThumb,
		imageStates,
		thumbStates,
		linkProps: {
			onPointerEnter: ( event: React.PointerEvent ) => {
				if ( event.pointerType !== 'mouse' ) {
					return;
				}
				setWanted( true );
				// Skip a quick pass over the card on the way somewhere else.
				hoverTimer.current = setTimeout(
					() => setPosition( ( current ) => current ?? { mode: 'hover', index: 0 } ),
					80
				);
			},
			onPointerLeave: ( event: React.PointerEvent ) => {
				if ( event.pointerType === 'mouse' ) {
					reset();
				}
			},
			onBlur: reset,
			onFocus: ( event: React.FocusEvent< HTMLAnchorElement > ) => {
				if ( event.currentTarget.matches( ':focus-visible' ) ) {
					setWanted( true );
					setPosition( ( current ) => current ?? { mode: 'focus', index: 0 } );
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
		open,
		settled,
		wanted,
		announce,
		markReady,
		markImage,
		markThumb,
		hoverThumb,
		imageStates,
		thumbStates,
		linkProps,
		imageProps,
	} = useCardScreenshots( locale, slug );
	const imageUrl = image ? getResizedImageUrl( image.url, CARD_IMAGE_WIDTHS[ 1 ] ) : null;

	return (
		<>
			<LocalizedLink
				{ ...linkProps }
				className="site-starters-card"
				// The starter's page opens on the screenshot showing here.
				href={
					getStarterPath( slug, false ) + ( open && index > 0 ? `?screenshot=${ index + 1 }` : '' )
				}
				onClick={ () =>
					recordSiteStartersEvent( 'calypso_site_starters_starter_click', {
						slug,
						source,
						position,
					} )
				}
			>
				<div
					className={ clsx( 'site-starters-card__image', { 'is-open': open } ) }
					{ ...imageProps }
				>
					{ image && imageUrl && (
						<img
							className="site-starters-card__cover"
							src={ imageUrl }
							srcSet={ getResizedImageSrcSet( image.url, CARD_IMAGE_WIDTHS ) }
							sizes={ CARD_IMAGE_SIZES }
							width={ image.width }
							height={ image.height }
							// The title next to it names the link.
							alt=""
							loading={ isAboveTheFold ? 'eager' : 'lazy' }
							decoding="async"
						/>
					) }
					{ images.map( ( screenshot, i ) => {
						// Every page starts loading on arrival, so scrubbing doesn't wait on them.
						if ( i === 0 || ! wanted ) {
							return null;
						}
						const src =
							getPhoneScreenshotUrl( screenshot ) ??
							getResizedImageUrl( screenshot.url, CARD_IMAGE_WIDTHS[ 1 ] );
						if ( ! src || imageStates.get( screenshot.url ) === 'failed' ) {
							return null;
						}
						return (
							<img
								key={ screenshot.url }
								className="site-starters-card__page"
								src={ src }
								hidden={ i !== visible }
								onLoad={ ( event ) => markReady( event.currentTarget, screenshot.url ) }
								onError={ () => markImage( screenshot.url, 'failed' ) }
								alt=""
								fetchPriority={ i === index ? 'high' : 'low' }
								decoding="async"
							/>
						);
					} ) }
					{ images.length > 1 && (
						<StarterThumbs
							className="site-starters-card__strip"
							images={ images }
							current={ index }
							onHover={ hoverThumb }
							tooltipDelay={ settled ? 0 : THUMBS_SETTLE_MS }
							onThumbLoad={ markThumb }
							isHidden={ ( url ) =>
								imageStates.get( url ) === 'failed' || thumbStates.get( url ) === false
							}
						/>
					) }
				</div>
				<div className="site-starters-card__meta">
					<h3 className="site-starters-card__title">{ title }</h3>
					{ excerpt && <p className="site-starters-card__excerpt">{ excerpt }</p> }
				</div>
			</LocalizedLink>
			{ /* Outside the link, so it isn't read as part of the link's name, and always there, so
			screen readers pick up its first announcement. */ }
			<VisuallyHidden aria-live="polite">
				{ announce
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
