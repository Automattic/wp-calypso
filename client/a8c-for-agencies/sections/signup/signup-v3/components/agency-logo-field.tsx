/**
 * The agency's logo, shown inside the agency name field. It starts as an
 * empty upload slot. Once they type their business URL, we look up the site's
 * icon through Google's favicon service at 128px. If we find one it pops into
 * the name field with a short tooltip. If not, a small "add" slot pops in
 * instead. Clicking either opens a file picker to upload a different logo, and
 * a little x removes it.
 */
import { Icon } from '@wordpress/components';
import { closeSmall, upload as uploadIcon } from '@wordpress/icons';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef, useState } from 'react';

type Props = {
	url: string;
	// The logo we found or they uploaded, kept with their answers.
	logo: string;
	onLogo: ( src: string ) => void;
};

type Status = 'idle' | 'looking' | 'found' | 'missing' | 'uploaded' | 'removed';

const MIN_SIZE = 48; // Smaller than this is a generic or tiny favicon, not a logo.
const TIP_MS = 4000; // How long the tooltip shows on its own after a lookup.

function domainOf( url: string ) {
	const trimmed = url.trim().toLowerCase();
	if ( ! trimmed ) {
		return '';
	}
	try {
		const host = new URL( /^https?:\/\//.test( trimmed ) ? trimmed : `https://${ trimmed }` )
			.hostname;
		return /\.[a-z]{2,}$/.test( host ) ? host.replace( /^www\./, '' ) : '';
	} catch {
		return '';
	}
}

export default function AgencyLogoField( { url, logo, onLogo }: Props ) {
	const translate = useTranslate();
	const fileRef = useRef< HTMLInputElement >( null );
	const domain = domainOf( url );
	// Only look up a URL they type here, not one they arrived with.
	const startDomain = useRef( domain );
	// An uploaded logo is an object URL, and editing the URL never replaces it.
	const [ status, setStatus ] = useState< Status >( () => {
		if ( ! logo ) {
			return 'idle';
		}
		return logo.startsWith( 'blob:' ) ? 'uploaded' : 'found';
	} );
	const [ tip, setTip ] = useState( false );

	useEffect( () => {
		if ( domain === startDomain.current || status === 'uploaded' || status === 'removed' ) {
			return;
		}
		startDomain.current = '';
		if ( ! domain ) {
			setStatus( 'idle' );
			onLogo( '' );
			return;
		}
		let cancelled = false;
		const timer = window.setTimeout( () => {
			setStatus( 'looking' );
			const src = `https://www.google.com/s2/favicons?domain=${ encodeURIComponent(
				domain
			) }&sz=128`;
			const image = new Image();
			const settle = ( found: boolean ) => {
				if ( cancelled ) {
					return;
				}
				setStatus( found ? 'found' : 'missing' );
				onLogo( found ? src : '' );
				setTip( true );
			};
			image.onload = () => settle( image.naturalWidth >= MIN_SIZE );
			image.onerror = () => settle( false );
			image.src = src;
		}, 600 );
		return () => {
			cancelled = true;
			window.clearTimeout( timer );
		};
	}, [ domain ] ); // eslint-disable-line react-hooks/exhaustive-deps

	useEffect( () => {
		if ( ! tip ) {
			return;
		}
		const timer = window.setTimeout( () => setTip( false ), TIP_MS );
		return () => window.clearTimeout( timer );
	}, [ tip ] );

	let label: string;
	if ( status === 'found' ) {
		label = translate( 'We found your logo. Click to change it.' );
	} else if ( status === 'missing' ) {
		label = translate( 'No logo found on your site. Click to add one.' );
	} else if ( status === 'idle' || status === 'looking' ) {
		label = translate( 'Add your logo, or we’ll look for it on your site.' );
	} else if ( status === 'removed' ) {
		label = translate( 'Click to add your logo.' );
	} else {
		label = translate( 'Click to change your logo.' );
	}

	return (
		<span className={ clsx( 'a4a-signup-v3-logo-badge', { 'is-tip-open': tip } ) }>
			<button
				type="button"
				className={ clsx( 'a4a-signup-v3-logo-button', {
					'is-empty': ! logo,
					'is-looking': status === 'looking',
				} ) }
				aria-label={ label }
				onClick={ () => fileRef.current?.click() }
			>
				{ logo ? <img src={ logo } alt="" /> : <Icon icon={ uploadIcon } size={ 16 } /> }
			</button>
			{ logo && (
				<button
					type="button"
					className="a4a-signup-v3-logo-remove"
					aria-label={ translate( 'Remove logo' ) }
					onClick={ () => {
						setTip( false );
						setStatus( 'removed' );
						onLogo( '' );
					} }
				>
					<Icon icon={ closeSmall } size={ 14 } />
				</button>
			) }
			<span className="a4a-signup-v3-tip a4a-signup-v3-logo-tip" role="status">
				{ label }
			</span>
			<input
				ref={ fileRef }
				type="file"
				accept="image/*"
				hidden
				onChange={ ( event ) => {
					const file = event.target.files?.[ 0 ];
					if ( file ) {
						setStatus( 'uploaded' );
						onLogo( URL.createObjectURL( file ) );
					}
				} }
			/>
		</span>
	);
}
