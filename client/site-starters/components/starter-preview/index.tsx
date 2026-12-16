import { __, sprintf } from '@wordpress/i18n';
import clsx from 'clsx';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { PreviewDevice } from 'calypso/site-starters/components/starter-preview-dock';

import './style.scss';

// Keep forms in the embedded previews from sending entries to the demo site.
export const PREVIEW_SANDBOX =
	'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox';

// Match the desktop viewport used for the starter library's cover screenshots.
const DEVICE_WIDTHS = { desktop: 1600, tablet: 768, mobile: 390 };
// Below this, the preview shows the site's own phone layout at its real size.
const PHONE_BREAKPOINT = 600;

// Growing the iframe also grows viewport-height heroes. Move the page inside
// the preview instead, by at most one screen or the remaining page height.
const REVEAL_CSS = `
	@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
		body {
			translate: 0 clamp(-100vh, 100vh - 100%, 0px);
			transition: translate 6s cubic-bezier(0.15, 0.08, 0.82, 0.99) 500ms;
		}
	}
`;
const RETURN_CSS = `
	@media (prefers-reduced-motion: no-preference) {
		body { transition: translate 2s cubic-bezier(0.3, 0, 0.7, 1); }
	}
`;

type StarterPreviewProps = {
	src: string;
	title: string;
	className?: string;
	device?: PreviewDevice;
	isHovered?: boolean;
	/**
	 * Off, the site is a picture: the page scrolls over it.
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
	device,
	isHovered,
	interactive = false,
}: StarterPreviewProps ) {
	const ref = useRef< HTMLDivElement >( null );
	const frameRef = useRef< HTMLIFrameElement >( null );
	const previousDevice = useRef( device );
	const previewId = useId();
	const [ loaded, setLoaded ] = useState( false );
	const [ size, setSize ] = useState( { width: 0, height: 0 } );

	let frameSrc = src;
	if ( isHovered !== undefined ) {
		const url = new URL( src );
		url.searchParams.set( 'calypso_token', previewId );
		frameSrc = url.href;
	}

	useEffect( () => {
		if ( ! loaded || isHovered === undefined ) {
			return;
		}
		// Use the same channel as WebPreview. Switching devices cancels any return in progress.
		const css = isHovered ? REVEAL_CSS : RETURN_CSS;
		frameRef.current?.contentWindow?.postMessage(
			{
				channel: `preview-${ previewId }`,
				type: 'inline-css',
				inline_css: previousDevice.current === device ? css : '',
			},
			new URL( src ).origin
		);
		previousDevice.current = device;
	}, [ device, isHovered, loaded, previewId, src ] );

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
	// The customization drawer follows its own width. An explicit device keeps its
	// layout even when the preview is scaled down to a much smaller panel.
	const naturalWidth = width && width < PHONE_BREAKPOINT ? width : DEVICE_WIDTHS.desktop;
	const frameWidth = device ? DEVICE_WIDTHS[ device ] : naturalWidth;
	const scale = width ? width / frameWidth : 1;

	return (
		<div
			ref={ ref }
			className={ clsx( 'site-starter-preview', className, {
				'is-interactive': interactive,
				'is-phone': frameWidth < PHONE_BREAKPOINT,
			} ) }
			style={
				{
					'--site-starter-preview-scale': scale,
				} as React.CSSProperties
			}
		>
			{ /* Start loading with the page and resize the same frame once we know its bounds. */ }
			<iframe
				ref={ frameRef }
				className="site-starter-preview__frame"
				src={ frameSrc }
				sandbox={ PREVIEW_SANDBOX }
				onLoad={ () => setLoaded( true ) }
				title={ sprintf(
					/* translators: %s is the starter's name, e.g. "Design studio". */
					__( 'Preview of %s' ),
					title
				) }
				tabIndex={ interactive ? undefined : -1 }
				style={ {
					width: width ? frameWidth : '100%',
					height: height ? height / scale : '100%',
				} }
			/>
		</div>
	);
}
