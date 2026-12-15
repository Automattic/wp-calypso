import { __ } from '@wordpress/i18n';

export default function SitePreview( {
	url,
	scale = 1,
	width = 1200,
	height = 800,
	interactive = false,
	onLoad,
}: {
	url: string;
	scale?: number;
	width?: number;
	height?: number;
	/** Lets the person scroll the site inside the frame. */
	interactive?: boolean;
	onLoad?: () => void;
} ) {
	// The /sites endpoint may return non-secure URLs. Often these _can_ be
	// loaded securely, so it's worth trying to load over https. If it fails,
	// there would have been an error either way because the dasboard is loaded
	// over https.
	// To do: check why the endpoint returns non-secure URLs when it will
	// redirect to a secure URL.
	const secureUrl = url.replace( /^http:\/\//, 'https://' );
	const separator = secureUrl.includes( '?' ) ? '&' : '/?';
	return (
		<iframe
			// Enabling sandbox disables most features, such as autoplay,
			// alerts, popups, fullscreen, etc.
			sandbox="allow-scripts allow-same-origin"
			// Officially deprecated, but still widely supported. Hides
			// scrollbars in case they are set to always visible.
			scrolling={ interactive ? undefined : 'no' }
			loading="lazy"
			// @ts-expect-error For some reason there's no inert type.
			inert={ interactive ? undefined : 'true' }
			// Scrolls under the pointer, but stays out of the tab order: it is a picture of the site, not the site.
			tabIndex={ interactive ? -1 : undefined }
			title={ __( 'Site Preview' ) }
			onLoad={ onLoad }
			// Hide banners + `preview` hides cookie banners + `iframe` hides
			// admin bar for atomic sites + `hide_claim` hides the plan offer on
			// preview sites.
			src={ `${ secureUrl }${ separator }hide_banners=true&preview=true&iframe=true&hide_claim=true` }
			style={ {
				display: 'block',
				border: 'none',
				transform: `scale(${ scale })`,
				transformOrigin: 'top left',
			} }
			width={ width }
			height={ height }
		/>
	);
}
