import { useShoppingCart } from '@automattic/shopping-cart';
import { useViewportMatch } from '@wordpress/compose';
import { Icon, closeSmall } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useMemo, useRef, useState } from 'react';
import { WPCOMDomainSearchInline } from 'calypso/components/domains/wpcom-domain-search';
import { useQueryHandler } from 'calypso/components/domains/wpcom-domain-search/use-query-handler';
import { getSuggestionsVendor } from 'calypso/lib/domains/suggestions';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import { useCheckoutRedesignIdeas } from '../ideas-context';
import { getSignupDomain } from '../signup-defaults';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';
import type { ReactNode } from 'react';

const FLOW_NAME = 'checkout';

const noop = () => undefined;

/**
 * "Search for another domain" at the foot of the domains card: the domain
 * search page's search, as one field. Picking a suggestion adds it to this
 * cart with the search page's own steps, and it joins the card as a row. On
 * phones, the field opens the search in a sheet instead.
 *
 * With no domain in the cart yet (`isFirst`), it's the card's only row, as
 * The design's: "Add a domain", what's on offer, then "Search domains". In
 * single-page signup the section's heading says the first of these.
 */
export function DomainSearchRow( {
	siteId,
	isFirst = false,
	hasFreeFirstYear = false,
}: {
	/** None in a siteless cart: the search then adds to the logged-out (or no-site) cart. */
	siteId?: number;
	isFirst?: boolean;
	/** The plan gives a domain its first year free, and the line under "Add a domain" says so. */
	hasFreeFirstYear?: boolean;
} ) {
	const translate = useTranslate();
	const label = String( isFirst ? translate( 'Add a domain' ) : translate( 'Add another domain' ) );
	const placeholder = String(
		isFirst ? translate( 'Search domains' ) : translate( 'Search for another domain' )
	);
	const { isSignup } = useCheckoutRedesignIdeas();

	return (
		<div className="checkout-redesign-cart-cards__domain-search">
			{ isFirst && (
				<div className="checkout-redesign-cart-cards__item-text">
					{ ! isSignup && (
						<div className="checkout-redesign-cart-cards__item-title">
							<span className="checkout-redesign-cart-cards__item-name">{ label }</span>
						</div>
					) }
					<div className="checkout-redesign-cart-cards__item-line">
						{ hasFreeFirstYear
							? translate( 'Search .com, .blog and 350+ other endings. First year is free.' )
							: translate( 'Search .com, .blog and 350+ other endings' ) }
					</div>
				</div>
			) }
			<DomainSearchField siteId={ siteId } label={ label } placeholder={ placeholder } />
		</div>
	);
}

/**
 * The search itself: one field with its suggestions under it, or on phones a
 * button that opens it in a sheet.
 */
export function DomainSearchField( {
	siteId,
	label,
	placeholder,
	initialQuery,
	domainToReplace,
	renderSheetTrigger,
}: {
	siteId?: number;
	label: string;
	placeholder: string;
	/** Searched for as soon as the field has focus. */
	initialQuery?: string;
	/** A domain in the cart that the one picked takes the place of. */
	domainToReplace?: string;
	/** In place of the field-shaped button that opens the sheet. */
	renderSheetTrigger?: ( open: () => void ) => ReactNode;
} ) {
	const { hasDomainSearchSheet, isSignup, isDomainSignup } = useCheckoutRedesignIdeas();
	const isPhone = useViewportMatch( 'large', '<' );
	const { query, setQuery, clearQuery } = useQueryHandler( {
		initialQuery,
		persistQuery: false,
	} );

	const config = useMemo(
		() => ( {
			vendor: getSuggestionsVendor( { isSignup: false, isDomainOnly: false, flowName: FLOW_NAME } ),
			skippable: false,
			includeOwnedDomainInSuggestions: false,
			allowsUsingOwnDomain: false,
		} ),
		[]
	);

	const events = useMemo(
		() => ( {
			onQueryChange: setQuery,
			onQueryClear: clearQuery,
			// The domain is already in checkout's cart; there's nowhere to go next.
			onContinue: noop,
			beforeAddDomainToCart: ( product: MinimalRequestCartProduct ) =>
				// Without a plan, or for a site the buyer has, there's no site to set up, so the
				// domain is added as it is.
				isSignup && ! isDomainSignup && ! siteId ? getSignupDomain( product ) : product,
		} ),
		[ setQuery, clearQuery, isSignup, isDomainSignup, siteId ]
	);

	const field = (
		<WPCOMDomainSearchInline
			label={ label }
			placeholder={ placeholder }
			currentSiteId={ siteId }
			flowName={ FLOW_NAME }
			config={ config }
			query={ query }
			events={ events }
			flowAllowsMultipleDomainsInCart
			domainToReplace={ domainToReplace }
			analyticsSection="checkout"
		/>
	);

	if ( ! hasDomainSearchSheet || ! isPhone ) {
		return field;
	}
	return (
		<DomainSearchSheet
			label={ label }
			placeholder={ placeholder }
			hasQuery={ !! query }
			onClose={ clearQuery }
			renderTrigger={ renderSheetTrigger }
		>
			{ field }
		</DomainSearchSheet>
	);
}

/**
 * Phones: a field-shaped button that opens the search in a sheet from the
 * bottom of the screen. The sheet closes once a domain is added, or with its
 * ×, its backdrop or Escape.
 */
function DomainSearchSheet( {
	label,
	placeholder,
	hasQuery,
	onClose,
	renderTrigger,
	children,
}: {
	label: string;
	placeholder: string;
	hasQuery: boolean;
	onClose: () => void;
	renderTrigger?: ( open: () => void ) => ReactNode;
	children: ReactNode;
} ) {
	const translate = useTranslate();
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const dialogRef = useRef< HTMLDialogElement >( null );
	const [ isOpen, setIsOpen ] = useState( false );
	// By name, not count: one domain can take another's place.
	const domains = responseCart.products.map( ( product ) => product.meta ).join();
	const openedWith = useRef( domains );

	useEffect( () => {
		const dialog = dialogRef.current;
		if ( ! dialog ) {
			return;
		}
		if ( isOpen && ! dialog.open ) {
			openedWith.current = domains;
			dialog.showModal();
			dialog
				.querySelector< HTMLInputElement >( 'input[type="text"]' )
				?.focus( { preventScroll: true } );
		} else if ( ! isOpen && dialog.open ) {
			dialog.close();
		}
	}, [ isOpen, domains ] );

	// A domain was added: the sheet has done its job.
	useEffect( () => {
		const before = openedWith.current.split( ',' );
		if ( isOpen && domains.split( ',' ).some( ( name ) => name && ! before.includes( name ) ) ) {
			setIsOpen( false );
		}
	}, [ isOpen, domains ] );

	const close = () => {
		setIsOpen( false );
		onClose();
	};

	return (
		<>
			{ renderTrigger?.( () => setIsOpen( true ) ) ?? (
				<button
					type="button"
					className="checkout-redesign-domain-sheet__open"
					onClick={ () => setIsOpen( true ) }
				>
					<svg width={ 16 } height={ 16 } viewBox="0 0 16 16" fill="none" aria-hidden>
						<circle cx="7" cy="7" r="4.75" stroke="currentColor" strokeWidth="1.5" />
						<path
							d="M10.5 10.5L14 14"
							stroke="currentColor"
							strokeWidth="1.5"
							strokeLinecap="round"
						/>
					</svg>
					<span className="checkout-redesign-domain-sheet__placeholder">{ placeholder }</span>
				</button>
			) }
			{ /* The backdrop is the dialog's own ::backdrop; a press outside the sheet closes it. */ }
			{ /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions */ }
			<dialog
				ref={ dialogRef }
				className="checkout-redesign-domain-sheet"
				aria-label={ label }
				onCancel={ ( event ) => {
					event.preventDefault();
					close();
				} }
				onClick={ ( event ) => event.target === dialogRef.current && close() }
			>
				<div className="checkout-redesign-domain-sheet__panel">
					<span className="checkout-redesign-domain-sheet__handle" aria-hidden />
					<div className="checkout-redesign-domain-sheet__header">
						<h2>{ label }</h2>
						<button type="button" aria-label={ String( translate( 'Close' ) ) } onClick={ close }>
							<Icon icon={ closeSmall } size={ 24 } />
						</button>
					</div>
					<div className="checkout-redesign-domain-sheet__body">
						{ isOpen && children }
						{ ! hasQuery && (
							<p>
								{ translate( 'Make it yours with a .com, .blog, or one of 350+ domain options.' ) }
							</p>
						) }
					</div>
				</div>
			</dialog>
		</>
	);
}
