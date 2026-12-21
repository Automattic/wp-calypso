import { useViewportMatch } from '@wordpress/compose';
import { Icon, closeSmall, globe, pencil } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef, useState } from 'react';
import { DomainSearchField } from '../checkout-redesign/cart-cards/domain-search-row';
import { Flash } from '../checkout-redesign/flash';
import { useCheckoutRedesignIdeas } from '../checkout-redesign/ideas-context';
import type { FocusEvent, KeyboardEvent } from 'react';

const isInDialog = ( element: Element | null ) =>
	!! element?.closest( 'dialog, [role="dialog"], [role="alertdialog"]' );

/**
 * The preview's address as a field. Pressing it turns it into the domain search,
 * with suggestions for the site already listed (in a sheet on phones). Picking a
 * domain puts it in the old one's place and turns the field back, with an × to
 * remove it.
 */
export function PreviewDomainField( {
	address,
	domain,
	siteTitle,
	onRemove,
}: {
	address: string;
	domain?: string;
	siteTitle: string;
	/** Takes `domain` out of the cart. None when it can't be. */
	onRemove?: () => void;
} ) {
	const translate = useTranslate();
	const { hasDomainSearchSheet } = useCheckoutRedesignIdeas();
	const isSheet = useViewportMatch( 'large', '<' ) && hasDomainSearchSheet;
	const rootRef = useRef< HTMLDivElement >( null );
	const [ isSearching, setIsSearching ] = useState( false );
	const [ shownDomain, setShownDomain ] = useState( domain );
	const shouldRefocus = useRef( false );
	const isRemoving = useRef( false );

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

	// The × goes with the domain; the address takes its focus.
	useEffect( () => {
		if ( ! domain && isRemoving.current ) {
			rootRef.current?.querySelector( 'button' )?.focus();
		}
		isRemoving.current = false;
	}, [ domain ] );

	const label = String( domain ? translate( 'Change domain' ) : translate( 'Choose a domain' ) );
	const renderAddress = ( open: () => void ) => (
		<div className="claim-preview-domain__box">
			<button
				type="button"
				className="claim-preview-domain__address"
				aria-label={ `${ address }, ${ label }` }
				onClick={ open }
			>
				<Icon icon={ globe } size={ 20 } />
				<span className="claim-preview-domain__text">
					<Flash value={ address }>{ address }</Flash>
				</span>
				{ ! domain && <Icon icon={ pencil } size={ 20 } /> }
			</button>
			{ domain && onRemove && (
				<button
					type="button"
					className="claim-preview-domain__remove"
					aria-label={ String( translate( 'Remove %(name)s', { args: { name: domain } } ) ) }
					onClick={ () => {
						isRemoving.current = true;
						onRemove();
					} }
				>
					<Icon icon={ closeSmall } size={ 20 } />
				</button>
			) }
		</div>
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
				<div key={ domain }>{ search }</div>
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
