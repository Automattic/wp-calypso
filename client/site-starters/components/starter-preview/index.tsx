import { __, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import { useLayoutEffect, useRef, useState } from 'react';

import './style.scss';

// The width the preview site is drawn at before it is scaled to fit, like a laptop screen.
const DESKTOP_WIDTH = 1280;
// Below this, the preview shows the site's own phone layout at its real size.
const PHONE_BREAKPOINT = 600;
// How tall the site is drawn when it only scrolls on hover. The page behind can't see the site's
// real height (it's another domain), so this is enough for the top few sections of a starter.
const TALL_HEIGHT = 4000;
// How fast it glides down on hover, and back up when the pointer leaves, in screen pixels a second.
const HOVER_SCROLL_SPEED = 120;
const RETURN_SCROLL_SPEED = 500;

type StarterPreviewProps = {
	src: string;
	title: string;
	className?: string;
	/**
	 * Off, the site is a picture: the page scrolls over it, and hovering glides it down and back.
	 * On, it is the site, to scroll and click through.
	 */
	interactive?: boolean;
};

/**
 * The starter's preview site in a frame, scaled down so the whole width of the desktop layout fits.
 */
export function StarterPreview( {
	src,
	title,
	className,
	interactive = false,
}: StarterPreviewProps ) {
	const ref = useRef< HTMLDivElement >( null );
	const [ size, setSize ] = useState( { width: 0, height: 0 } );

	useLayoutEffect( () => {
		const element = ref.current;
		if ( ! element ) {
			return;
		}

		const observer = new ResizeObserver( ( [ entry ] ) =>
			setSize( { width: entry.contentRect.width, height: entry.contentRect.height } )
		);
		observer.observe( element );
		return () => observer.disconnect();
	}, [] );

	const { width, height } = size;
	const frameWidth = width && width < PHONE_BREAKPOINT ? width : DESKTOP_WIDTH;
	const scale = width ? width / frameWidth : 0;
	// How far it glides on hover, and how long that takes at a steady speed.
	const scrollDistance = interactive ? 0 : Math.max( 0, TALL_HEIGHT * scale - height );
	const scrollDuration = scrollDistance / HOVER_SCROLL_SPEED;
	const returnDuration = Math.max( 1, scrollDistance / RETURN_SCROLL_SPEED );

	return (
		<div
			ref={ ref }
			className={ clsx( 'site-starter-preview', className, {
				'is-interactive': interactive,
			} ) }
			style={
				{
					'--site-starter-preview-scale': scale,
					'--site-starter-preview-scroll': `${ -scrollDistance }px`,
					'--site-starter-preview-duration': `${ scrollDuration }s`,
					'--site-starter-preview-return-duration': `${ returnDuration }s`,
				} as React.CSSProperties
			}
		>
			{ scale > 0 && (
				<iframe
					className="site-starter-preview__frame"
					src={ src }
					title={ sprintf(
						/* translators: %s is the starter's name, e.g. "Design studio". */
						__( 'Preview of %s' ),
						title
					) }
					loading="lazy"
					// A picture of the site: out of the tab order, and the page scrolls over it.
					tabIndex={ interactive ? undefined : -1 }
					style={ {
						width: frameWidth,
						height: interactive ? `${ 100 / scale }%` : TALL_HEIGHT,
					} }
				/>
			) }
		</div>
	);
}
