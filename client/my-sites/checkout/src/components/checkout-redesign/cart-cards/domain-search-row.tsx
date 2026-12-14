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
import { getDomainYears, withRegistrationYears, withSignupMarker } from '../signup-defaults';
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
	planMonths,
}: {
	/** None in a siteless cart: the search then adds to the logged-out (or no-site) cart. */
	siteId?: number;
	isFirst?: boolean;
	/** The plan gives a domain its first year free, and the line under "Add a domain" says so. */
	hasFreeFirstYear?: boolean;
	/** The plan's term in the cart, which an added domain starts at (`hasLongerTermDefaults`). */
	planMonths?: number | string | null;
} ) {
	const translate = useTranslate();
	const label = String( isFirst ? translate( 'Add a domain' ) : translate( 'Add another domain' ) );
	const placeholder = String(
		isFirst ? translate( 'Search domains' ) : translate( 'Search for another domain' )
	);
	const { hasDomainSearchSheet, hasLongerTermDefaults, isSignup } = useCheckoutRedesignIdeas();
	const domainYears = getDomainYears( planMonths );
	const isPhone = useViewportMatch( 'large', '<' );
	const { query, setQuery, clearQuery } = useQueryHandler( { persistQuery: false } );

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
			beforeAddDomainToCart: ( product: MinimalRequestCartProduct ) => {
				const domain = hasLongerTermDefaults
					? withRegistrationYears( product, domainYears )
					: product;
				return isSignup ? withSignupMarker( domain ) : domain;
			},
		} ),
		[ setQuery, clearQuery, hasLongerTermDefaults, domainYears, isSignup ]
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
			analyticsSection="checkout"
		/>
	);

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
			{ hasDomainSearchSheet && isPhone ? (
				<DomainSearchSheet
					label={ label }
					placeholder={ placeholder }
					hasQuery={ !! query }
					onClose={ clearQuery }
				>
					{ field }
				</DomainSearchSheet>
			) : (
				field
			) }
		</div>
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
	children,
}: {
	label: string;
	placeholder: string;
	hasQuery: boolean;
	onClose: () => void;
	children: ReactNode;
} ) {
	const translate = useTranslate();
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const dialogRef = useRef< HTMLDialogElement >( null );
	const [ isOpen, setIsOpen ] = useState( false );
	const productCount = responseCart.products.length;
	const openedWith = useRef( productCount );

	useEffect( () => {
		const dialog = dialogRef.current;
		if ( ! dialog ) {
			return;
		}
		if ( isOpen && ! dialog.open ) {
			openedWith.current = productCount;
			dialog.showModal();
			dialog
				.querySelector< HTMLInputElement >( 'input[type="text"]' )
				?.focus( { preventScroll: true } );
		} else if ( ! isOpen && dialog.open ) {
			dialog.close();
		}
	}, [ isOpen, productCount ] );

	// A domain was added: the sheet has done its job.
	useEffect( () => {
		if ( isOpen && productCount > openedWith.current ) {
			setIsOpen( false );
		}
	}, [ isOpen, productCount ] );

	const close = () => {
		setIsOpen( false );
		onClose();
	};

	return (
		<>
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
