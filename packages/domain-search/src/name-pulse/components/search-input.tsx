import { useHasEnTranslation } from '@automattic/i18n-utils';
import { __experimentalHStack as HStack } from '@wordpress/components';
import { useReducedMotion } from '@wordpress/compose';
import { useI18n } from '@wordpress/react-i18n';
import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTypedPlaceholder } from '../../hooks/use-typed-placeholder';
import { useDomainSearch } from '../../page/context';
import { DomainSearchControls } from '../../ui';
import { getWordCount, sanitizeDomainInput } from '../helpers';
import { useNamePulseUrlQuery } from '../hooks/use-name-pulse-url-query';
import { NamePulseFilter } from './filter';
import './search-input.scss';

export const NamePulseSearchInput = ( { showFilter = false }: { showFilter?: boolean } ) => {
	const { __ } = useI18n();
	const { query, setQuery, events, config } = useDomainSearch();
	const [ localQuery, setLocalQuery ] = useState( query );
	const inputRef = useRef< HTMLInputElement >( null );
	const hasLeftInput = useRef( false );
	const [ isEngaged, setIsEngaged ] = useState( false );
	const isReducedMotion = useReducedMotion();
	const hasTranslation = useHasEnTranslation();

	const examples = useMemo(
		() => [
			__( 'Search a domain or describe your idea' ),
			// translators: An example domain name, typed into the empty search field as a hint.
			__( 'icecream.shop' ),
			// translators: An example description of an idea, typed into the empty search field as a hint.
			__( 'A sweet, simple name for my ice cream shop in Lisbon' ),
		],
		[ __ ]
	);
	const hasExamples =
		config.showNamePulseTypedExamples &&
		hasTranslation( 'Search a domain or describe your idea' ) &&
		hasTranslation( 'icecream.shop' ) &&
		hasTranslation( 'A sweet, simple name for my ice cream shop in Lisbon' );
	const isAnimating = hasExamples && ! localQuery && ! isEngaged && ! isReducedMotion;
	const { placeholder: typedExample } = useTypedPlaceholder( examples, ! isAnimating );

	useNamePulseUrlQuery( query );

	// The page swaps InitialState for NamePulseResults on the first query, which
	// remounts this input; keep the caret where the user left it.
	useEffect( () => {
		const input = inputRef.current;
		input?.focus();
		input?.setSelectionRange( input.value.length, input.value.length );
	}, [] );

	// The query comes back normalised; keep what the user typed unless it changed.
	useEffect( () => {
		setLocalQuery( ( current ) =>
			sanitizeDomainInput( current ) === sanitizeDomainInput( query ) ? current : query
		);
	}, [ query ] );

	return (
		<HStack className="domain-search__search-bar name-pulse-search-input" spacing={ 4 }>
			<div
				className={ clsx( 'name-pulse-search-input__field', { 'is-animating': isAnimating } ) }
				// The input focuses itself on mount, which shouldn't stop the examples;
				// only a focus after the user left it, or a click, does.
				onFocus={ () => hasLeftInput.current && setIsEngaged( true ) }
				onPointerDown={ () => setIsEngaged( true ) }
				onBlur={ () => {
					// Switching tabs or windows blurs the input without the user leaving it.
					if ( document.hasFocus() ) {
						hasLeftInput.current = true;
						setIsEngaged( false );
					}
				} }
			>
				<DomainSearchControls.Input
					ref={ inputRef }
					value={ localQuery }
					label={ __( 'Search for a domain' ) }
					placeholder={ hasExamples ? examples[ 0 ] : undefined }
					onChange={ ( value ) => {
						const trimmedValue = value.trim();

						setLocalQuery( value );

						if ( trimmedValue ) {
							// Reloading results while scrolled down pushes the page further down.
							window.scrollTo( { top: 0 } );
							setQuery( trimmedValue, 'input_changed' );
						} else {
							if ( query ) {
								events.onNamePulseTracksEvent( 'query_clear', {
									previous_query_length: query.length,
									previous_word_count: getWordCount( query ),
								} );
							}
							events.onQueryClear();
						}
					} }
				/>
				{ isAnimating && (
					<span className="name-pulse-search-input__typed-example" aria-hidden="true">
						{ typedExample }
					</span>
				) }
			</div>
			{ showFilter && <NamePulseFilter /> }
		</HStack>
	);
};
