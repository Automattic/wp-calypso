import { DomainAvailabilityStatus } from '@automattic/api-core';
import { useQuery } from '@tanstack/react-query';
import { useDebounce } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, closeSmall } from '@wordpress/icons';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { SuggestionErrorBoundary } from '../components/suggestion-error-boundary';
import { isFqdnQuery } from '../helpers';
import { useAddSuggestionToCart } from '../hooks/use-add-suggestion-to-cart';
import { DomainPriceRule } from '../hooks/use-suggestion';
import { useSuggestionPrice } from '../hooks/use-suggestion-price';
import { useSuggestionsList } from '../hooks/use-suggestions-list';
import { DomainSearchContext, useDomainSearch, useDomainSearchContextValue } from '../page/context';
import type { DomainSearchProps } from '../page/types';
import type { KeyboardEvent, RefObject } from 'react';

import './style.scss';

const DELAY_TIMEOUT = 300;
const MAX_SUGGESTIONS = 6;

// Answers that don't mean someone else has the name: it's free (at some
// price), or the check couldn't say.
const NOT_TAKEN: string[] = [
	DomainAvailabilityStatus.AVAILABLE,
	DomainAvailabilityStatus.AVAILABLE_PREMIUM,
	DomainAvailabilityStatus.AVAILABLE_RESERVED,
	DomainAvailabilityStatus.AVAILABILITY_CHECK_ERROR,
	DomainAvailabilityStatus.DOMAIN_AVAILABILITY_THROTTLED,
	DomainAvailabilityStatus.DOMAIN_SUGGESTIONS_THROTTLED,
	DomainAvailabilityStatus.EMPTY_QUERY,
	DomainAvailabilityStatus.EMPTY_RESULTS,
	DomainAvailabilityStatus.INVALID,
	DomainAvailabilityStatus.INVALID_LENGTH,
	DomainAvailabilityStatus.INVALID_QUERY,
	DomainAvailabilityStatus.INVALID_TLD,
	DomainAvailabilityStatus.MAINTENANCE,
];

export interface DomainSearchInlineProps extends DomainSearchProps {
	/** The field's accessible name, e.g. "Add another domain". */
	label: string;
	placeholder?: string;
}

/**
 * The domain search as one field: typing opens a list of the top suggestions
 * under it, and picking one adds it to the cart. A smaller form of the domain
 * search page for places that already show the cart, such as checkout. It
 * uses the same queries, ranking, prices and add-to-cart steps as the page.
 */
export const DomainSearchInline = ( { label, placeholder, ...props }: DomainSearchInlineProps ) => {
	const contextValue = useDomainSearchContextValue( props );

	return (
		<DomainSearchContext.Provider value={ contextValue }>
			<InlineSearch label={ label } placeholder={ placeholder } />
		</DomainSearchContext.Provider>
	);
};

function InlineSearch( { label, placeholder }: { label: string; placeholder?: string } ) {
	const { query, setQuery, events } = useDomainSearch();
	const [ localQuery, setLocalQuery ] = useState( query );
	const [ isOpen, setIsOpen ] = useState( false );
	const [ activeIndex, setActiveIndex ] = useState( -1 );
	const rootRef = useRef< HTMLDivElement >( null );
	const inputRef = useRef< HTMLInputElement >( null );
	const listId = useId();

	// Stable, as the page's input keeps it: a new function each render would
	// cancel the pending search.
	const propagateQuery = useCallback(
		( value: string ) => setQuery( value, 'input_changed' ),
		[ setQuery ]
	);
	const debouncedSetQuery = useDebounce( propagateQuery, DELAY_TIMEOUT );

	useEffect( () => {
		if ( ! isOpen ) {
			return;
		}
		const close = ( event: PointerEvent ) => {
			if ( ! rootRef.current?.contains( event.target as Node ) ) {
				setIsOpen( false );
			}
		};
		document.addEventListener( 'pointerdown', close );
		return () => document.removeEventListener( 'pointerdown', close );
	}, [ isOpen ] );

	const clear = () => {
		debouncedSetQuery.cancel();
		setLocalQuery( '' );
		setIsOpen( false );
		setActiveIndex( -1 );
		events.onQueryClear();
	};

	return (
		<div className="domain-search-inline" ref={ rootRef }>
			<div className="domain-search-inline__field">
				<svg
					width={ 16 }
					height={ 16 }
					viewBox="0 0 16 16"
					fill="none"
					aria-hidden
					className="domain-search-inline__search-icon"
				>
					<circle cx="7" cy="7" r="4.75" stroke="currentColor" strokeWidth="1.5" />
					<path
						d="M10.5 10.5L14 14"
						stroke="currentColor"
						strokeWidth="1.5"
						strokeLinecap="round"
					/>
				</svg>
				<input
					ref={ inputRef }
					type="text"
					role="combobox"
					aria-label={ label }
					aria-expanded={ isOpen && !! query }
					aria-controls={ listId }
					aria-autocomplete="list"
					aria-activedescendant={ activeIndex >= 0 ? `${ listId }-${ activeIndex }` : undefined }
					autoComplete="off"
					spellCheck={ false }
					placeholder={ placeholder }
					value={ localQuery }
					onFocus={ () => query && setIsOpen( true ) }
					onChange={ ( event ) => {
						const value = event.target.value;
						setLocalQuery( value );
						setActiveIndex( -1 );
						if ( value.trim() ) {
							setIsOpen( true );
							debouncedSetQuery( value.trim() );
						} else {
							clear();
						}
					} }
					onKeyDown={ ( event: KeyboardEvent< HTMLInputElement > ) => {
						if ( event.key === 'Escape' ) {
							setIsOpen( false );
						} else if ( event.key === 'ArrowDown' && ! isOpen && query ) {
							// The list closed with Escape opens again with the arrow, as a combobox's does.
							event.preventDefault();
							setIsOpen( true );
						} else if ( event.key === 'Enter' ) {
							debouncedSetQuery.flush();
						}
					} }
				/>
				{ localQuery && (
					<button
						type="button"
						className="domain-search-inline__clear"
						aria-label={ __( 'Clear search' ) }
						onClick={ () => {
							clear();
							inputRef.current?.focus();
						} }
					>
						<Icon icon={ closeSmall } size={ 20 } />
					</button>
				) }
			</div>
			{ isOpen && !! query && (
				<InlineResults
					listId={ listId }
					inputRef={ inputRef }
					activeIndex={ activeIndex }
					setActiveIndex={ setActiveIndex }
					onAdded={ () => {
						setIsOpen( false );
						setLocalQuery( '' );
						setActiveIndex( -1 );
					} }
				/>
			) }
		</div>
	);
}

function InlineResults( {
	listId,
	inputRef,
	activeIndex,
	setActiveIndex,
	onAdded,
}: {
	listId: string;
	inputRef: RefObject< HTMLInputElement | null >;
	activeIndex: number;
	setActiveIndex: ( index: number ) => void;
	onAdded: () => void;
} ) {
	const { query, queries } = useDomainSearch();
	const { isLoading, featuredSuggestions, regularSuggestions } = useSuggestionsList();
	// The name as typed, or with .com when no ending was typed: a field that
	// was typed into says when that exact name is taken.
	const typedName = isFqdnQuery( query ) ? query : getDotComName( query );
	const { data: typedAvailability } = useQuery( {
		...queries.domainAvailability( typedName ?? '' ),
		enabled: !! typedName,
	} );

	const suggestions = [
		...featuredSuggestions.map( ( { suggestion } ) => suggestion ),
		...regularSuggestions,
	].slice( 0, MAX_SUGGESTIONS );
	const exactMatch = featuredSuggestions.find( ( { reason } ) => reason === 'exact-match' );
	// The page leaves a taken domain out of the list; the field says why the
	// name that was typed isn't there.
	const isTypedNameTaken =
		!! typedName &&
		!! typedAvailability &&
		! NOT_TAKEN.includes( typedAvailability.status ) &&
		! suggestions.includes( typedName );

	// Arrow keys move through the list from the field, as a combobox's do.
	useEffect( () => {
		const input = inputRef.current;
		if ( ! input || isLoading || ! suggestions.length ) {
			return;
		}
		const onKeyDown = ( event: globalThis.KeyboardEvent ) => {
			if ( event.key === 'ArrowDown' || event.key === 'ArrowUp' ) {
				event.preventDefault();
				const step = event.key === 'ArrowDown' ? 1 : -1;
				setActiveIndex( ( activeIndex + step + suggestions.length ) % suggestions.length );
			} else if ( event.key === 'Enter' && activeIndex >= 0 ) {
				event.preventDefault();
				document.getElementById( `${ listId }-${ activeIndex }` )?.click();
			}
		};
		input.addEventListener( 'keydown', onKeyDown );
		return () => input.removeEventListener( 'keydown', onKeyDown );
	}, [ inputRef, isLoading, suggestions.length, activeIndex, setActiveIndex, listId ] );

	return (
		<ul
			id={ listId }
			className="domain-search-inline__results"
			role="listbox"
			aria-label={ __( 'Domain suggestions' ) }
			aria-busy={ isLoading }
		>
			{ isLoading &&
				Array.from( { length: MAX_SUGGESTIONS }, ( _, index ) => (
					<li key={ index } className="domain-search-inline__placeholder" aria-hidden />
				) ) }
			{ ! isLoading && isTypedNameTaken && typedName && (
				<li
					className="domain-search-inline__row is-unavailable"
					role="option"
					aria-selected={ false }
					aria-disabled
				>
					<DomainName domainName={ typedName } />
					<span className="domain-search-inline__unavailable">{ __( 'Not available' ) }</span>
				</li>
			) }
			{ ! isLoading &&
				suggestions.map( ( domainName, index ) => (
					<SuggestionErrorBoundary key={ domainName }>
						<InlineSuggestion
							id={ `${ listId }-${ index }` }
							domainName={ domainName }
							isExactMatch={ domainName === exactMatch?.suggestion }
							isActive={ index === activeIndex }
							onHover={ () => setActiveIndex( index ) }
							onAdded={ onAdded }
						/>
					</SuggestionErrorBoundary>
				) ) }
		</ul>
	);
}

function InlineSuggestion( {
	id,
	domainName,
	isExactMatch,
	isActive,
	onHover,
	onAdded,
}: {
	id: string;
	domainName: string;
	isExactMatch: boolean;
	isActive: boolean;
	onHover: () => void;
	onAdded: () => void;
} ) {
	const { cart } = useDomainSearch();
	const price = useSuggestionPrice( domainName );
	const { suggestion, addToCart, isPending, errorMessage, trademarkClaimsModal } =
		useAddSuggestionToCart( domainName );
	const isInCart = cart.hasItem( domainName );
	const wasPending = useRef( false );

	useEffect( () => {
		if ( wasPending.current && ! isPending && ! errorMessage && isInCart ) {
			onAdded();
		}
		wasPending.current = isPending;
	}, [ isPending, errorMessage, isInCart, onAdded ] );

	const isFree = suggestion.price_rule === DomainPriceRule.FREE_FOR_FIRST_YEAR;

	return (
		// The keyboard stays on the search field, which points at the active
		// option with aria-activedescendant, as a combobox does.
		// eslint-disable-next-line jsx-a11y/click-events-have-key-events
		<li
			id={ id }
			role="option"
			aria-selected={ isActive }
			aria-disabled={ isInCart || isPending }
			className="domain-search-inline__row"
			data-active={ isActive || undefined }
			onPointerEnter={ onHover }
			onPointerDown={ ( event ) => event.preventDefault() }
			onClick={ () => ! isInCart && ! isPending && addToCart() }
		>
			<span className="domain-search-inline__name">
				<span className="domain-search-inline__name-line">
					<DomainName domainName={ domainName } />
					{ price?.salePrice && ! isFree && (
						<span className="domain-search-inline__sale">{ __( 'Sale' ) }</span>
					) }
				</span>
				{ isExactMatch && (
					<span className="domain-search-inline__exact">{ __( 'Exact match' ) }</span>
				) }
				{ errorMessage && (
					<span className="domain-search-inline__error" role="alert">
						{ errorMessage }
					</span>
				) }
			</span>
			<span className="domain-search-inline__price">
				{ isPending && __( 'Adding…' ) }
				{ ! isPending && isInCart && __( 'In cart' ) }
				{ ! isPending && ! isInCart && price && <InlinePrice { ...price } /> }
			</span>
			{ trademarkClaimsModal }
		</li>
	);
}

/** The name in ink, the ending heavier, so endings are easy to compare down the list. */
function DomainName( { domainName }: { domainName: string } ) {
	const dot = domainName.indexOf( '.' );
	return (
		<span className="domain-search-inline__domain">
			{ domainName.slice( 0, dot ) }
			<strong>{ domainName.slice( dot ) }</strong>
		</span>
	);
}

function InlinePrice( {
	price,
	salePrice,
	renewPrice,
}: {
	price: string;
	salePrice?: string;
	renewPrice?: string;
} ) {
	const showsRenewal = renewPrice && ( salePrice || renewPrice !== price );
	return (
		<>
			<span className="domain-search-inline__amount">
				{ salePrice && <s>{ price }</s> }
				<span data-sale={ salePrice ? true : undefined }>{ salePrice ?? price }</span>
			</span>
			<span className="domain-search-inline__per">
				{ showsRenewal
					? sprintf(
							/* translators: %s is the yearly renewal price, e.g. "$20" */
							__( 'First year, then %s/year' ),
							renewPrice
						)
					: __( '/year' ) }
			</span>
		</>
	);
}

/** A single word that could be a name, with .com on the end; otherwise none. */
function getDotComName( query: string ) {
	return /^[a-z0-9][a-z0-9-]*$/i.test( query ) ? `${ query.toLowerCase() }.com` : null;
}
