import { useViewportMatch } from '@wordpress/compose';
import { Icon, globe, pencil } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef, useState } from 'react';
import { DomainSearchField } from '../checkout-redesign/cart-cards/domain-search-row';
import { Flash } from '../checkout-redesign/flash';
import { useCheckoutRedesignIdeas } from '../checkout-redesign/ideas-context';
import type { FocusEvent, KeyboardEvent } from 'react';

const isInDialog = ( element: Element | null ) =>
	!! element?.closest( 'dialog, [role="dialog"], [role="alertdialog"]' );

/**
 * The preview's address, as a browser's address bar. Pressing it turns it into
 * the domain search, with suggestions for the site already listed (in a sheet on
 * phones). Picking a domain puts it in the old one's place and turns the bar back.
 */
export function PreviewDomainField( {
	address,
	domain,
	siteTitle,
	offer,
}: {
	address: string;
	domain?: string;
	siteTitle: string;
	/** A short reason to pick a domain, beside the action. */
	offer?: string;
} ) {
	const translate = useTranslate();
	const { hasDomainSearchSheet } = useCheckoutRedesignIdeas();
	const isSheet = useViewportMatch( 'large', '<' ) && hasDomainSearchSheet;
	const rootRef = useRef< HTMLDivElement >( null );
	const [ isSearching, setIsSearching ] = useState( false );
	const [ shownDomain, setShownDomain ] = useState( domain );
	const shouldRefocus = useRef( false );

	// A pick reached the cart: back to the address.
	if ( shownDomain !== domain ) {
		setShownDomain( domain );
		setIsSearching( false );
	}

	const isInlineSearch = isSearching && ! isSheet;
	useEffect( () => {
		const root = rootRef.current;
		if ( ! isInlineSearch || ! root ) {
			return;
		}
		const input = root.querySelector( 'input' );
		input?.focus();
		input?.select();
		shouldRefocus.current = true;
		const onPointerDown = ( event: PointerEvent ) => {
			const target = event.target as Element;
			// The trademark notice is a dialog outside the field.
			if ( ! root.contains( target ) && ! isInDialog( target ) ) {
				shouldRefocus.current = false;
				setIsSearching( false );
			}
		};
		document.addEventListener( 'pointerdown', onPointerDown );
		return () => {
			document.removeEventListener( 'pointerdown', onPointerDown );
			if ( shouldRefocus.current ) {
				// After the address is back in the field's place.
				requestAnimationFrame( () => root.querySelector( 'button' )?.focus() );
			}
		};
	}, [ isInlineSearch ] );

	const label = String( domain ? translate( 'Change domain' ) : translate( 'Choose a domain' ) );
	const renderAddress = ( open: () => void ) => (
		<button
			type="button"
			className="claim-preview-domain__address"
			aria-label={ [ address, label, offer ].filter( Boolean ).join( ', ' ) }
			onClick={ open }
		>
			<Icon icon={ globe } size={ 20 } />
			<span className="claim-preview-domain__text">
				<Flash value={ address }>{ address }</Flash>
			</span>
			{ /* Words where they fit, a pencil where they'd squeeze the address. */ }
			{ offer && <span className="claim-preview-domain__offer">{ offer }</span> }
			<span className="claim-preview-domain__action">{ label }</span>
			<Icon className="claim-preview-domain__pencil" icon={ pencil } size={ 20 } />
		</button>
	);

	const search = (
		<DomainSearchField
			label={ label }
			placeholder={ String( translate( 'Search domains' ) ) }
			initialQuery={ getFirstQuery( domain, siteTitle ) }
			domainToReplace={ domain }
			renderSheetTrigger={ renderAddress }
		/>
	);

	return (
		// Escape and tabbing away leave the search, from any control in it.
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions
		<div
			className="claim-preview-domain"
			ref={ rootRef }
			onKeyDown={ ( event: KeyboardEvent ) => {
				if ( isInlineSearch && event.key === 'Escape' && ! isInDialog( event.target as Element ) ) {
					setIsSearching( false );
				}
			} }
			onBlur={ ( event: FocusEvent ) => {
				const next = event.relatedTarget as Element | null;
				if (
					isInlineSearch &&
					next &&
					! rootRef.current?.contains( next ) &&
					! isInDialog( next )
				) {
					shouldRefocus.current = false;
					setIsSearching( false );
				}
			} }
		>
			{ isSheet || isInlineSearch ? (
				// A new domain starts the search over from its own name.
				<div key={ domain } className={ isSheet ? undefined : 'claim-preview-domain__search' }>
					{ search }
				</div>
			) : (
				renderAddress( () => setIsSearching( true ) )
			) }
		</div>
	);
}

/** The chosen domain's name, to compare its endings, or the site's title in plain letters. */
function getFirstQuery( domain: string | undefined, siteTitle: string ) {
	return (
		domain?.split( '.' )[ 0 ] ?? siteTitle.normalize( 'NFD' ).replace( /[\u0300-\u036f]/g, '' )
	);
}
