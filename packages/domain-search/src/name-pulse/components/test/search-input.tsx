import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { type Mock, vi } from 'vitest';
import { TestDomainSearch } from '../../../test-helpers/renderer';
import { NamePulseSearchInput } from '../search-input';

const hasEnTranslation = vi.hoisted( () => vi.fn( () => true ) );

vi.mock( '@automattic/i18n-utils', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/i18n-utils' ) >() ),
	useHasEnTranslation: () => hasEnTranslation,
} ) );

const StatefulSearch = ( {
	onQueryChange,
	onQueryClear,
	showNamePulseTypedExamples = true,
}: {
	onQueryChange: Mock;
	onQueryClear: Mock;
	showNamePulseTypedExamples?: boolean;
} ) => {
	const [ query, setQuery ] = useState( '' );

	return (
		<TestDomainSearch
			query={ query }
			config={ { showNamePulseTypedExamples } }
			events={ {
				onQueryChange: ( value: string ) => {
					onQueryChange( value );
					setQuery( value.toLowerCase() );
				},
				onQueryClear,
			} }
		>
			<NamePulseSearchInput key={ query ? 'results' : 'initial' } />
		</TestDomainSearch>
	);
};

const renderInput = () => {
	const onQueryChange = vi.fn();
	const onQueryClear = vi.fn();
	const user = userEvent.setup();

	render( <StatefulSearch onQueryChange={ onQueryChange } onQueryClear={ onQueryClear } /> );

	return { onQueryChange, onQueryClear, user, input: screen.getByRole( 'searchbox' ) };
};

const queriesSet = ( onQueryChange: Mock ) =>
	onQueryChange.mock.calls.map( ( [ value ] ) => value );

describe( 'NamePulseSearchInput', () => {
	it( 'renders no submit button', () => {
		renderInput();

		expect( screen.queryByRole( 'button', { name: 'Search domains' } ) ).not.toBeInTheDocument();
	} );

	it( 'marks the search bar so the Name Pulse styles can place the icon on the right', () => {
		const { input } = renderInput();

		expect( input.closest( '.domain-search__search-bar' ) ).toHaveClass(
			'name-pulse-search-input'
		);
	} );

	it( 'focuses the input on mount', () => {
		const { input } = renderInput();

		expect( input ).toHaveFocus();
	} );

	it( 'sets the trimmed query on every keystroke and keeps typing across the remount', async () => {
		const { user, input, onQueryChange } = renderInput();

		await user.type( input, 'Ice ' );
		expect( queriesSet( onQueryChange ) ).toEqual( [ 'i', 'ic', 'ice', 'ice' ] );

		const remounted = screen.getByRole( 'searchbox' );
		expect( remounted ).not.toBe( input );
		expect( remounted ).toHaveFocus();
		expect( remounted ).toHaveValue( 'ice ' );

		await user.keyboard( 'cream' );
		expect( onQueryChange ).toHaveBeenLastCalledWith( 'ice cream' );
		expect( screen.getByRole( 'searchbox' ) ).toHaveValue( 'ice cream' );
	} );

	it( 'keeps characters the query drops in the box while typing', async () => {
		const { user, input, onQueryChange } = renderInput();

		await user.type( input, 'ice_cream!' );

		expect( onQueryChange ).toHaveBeenLastCalledWith( 'icecream' );
		expect( screen.getByRole( 'searchbox' ) ).toHaveValue( 'ice_cream!' );
	} );

	it( 'clearing fires onQueryClear and leaves the last query in place', async () => {
		const { user, input, onQueryChange, onQueryClear } = renderInput();

		await user.type( input, 'coffee' );
		expect( onQueryChange ).toHaveBeenLastCalledWith( 'coffee' );

		await user.clear( screen.getByRole( 'searchbox' ) );

		expect( onQueryClear ).toHaveBeenCalledTimes( 1 );
		expect( onQueryChange ).toHaveBeenLastCalledWith( 'coffee' );
		expect( screen.getByRole( 'searchbox' ) ).toHaveValue( '' );
	} );

	it( 'scrolls to the top of the page when the query is edited', async () => {
		const scrollTo = vi.spyOn( window, 'scrollTo' ).mockImplementation( () => {} );
		const { user, input } = renderInput();

		await user.type( input, 'x' );

		expect( scrollTo ).toHaveBeenCalledWith( { top: 0 } );
		scrollTo.mockRestore();
	} );

	it( 'types example searches hidden from assistive technology until the user types', async () => {
		vi.useFakeTimers();
		try {
			const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
			const { container } = render(
				<StatefulSearch onQueryChange={ vi.fn() } onQueryClear={ vi.fn() } />
			);
			const typedExample = () =>
				container.querySelector( '.name-pulse-search-input__typed-example' );

			act( () => vi.advanceTimersByTime( 400 ) );

			expect( typedExample() ).toHaveAttribute( 'aria-hidden', 'true' );
			expect( typedExample()?.textContent ).toBe( 'Search' );
			expect( screen.getByRole( 'searchbox', { name: 'Search for a domain' } ) ).toHaveAttribute(
				'placeholder',
				'Search a domain or describe your idea'
			);

			await user.type( screen.getByRole( 'searchbox' ), 'x' );
			act( () => vi.advanceTimersByTime( 5000 ) );

			expect( typedExample() ).not.toBeInTheDocument();
		} finally {
			vi.useRealTimers();
		}
	} );

	it( 'keeps the Search… placeholder and types no examples unless the page turns them on', () => {
		render(
			<StatefulSearch
				onQueryChange={ vi.fn() }
				onQueryClear={ vi.fn() }
				showNamePulseTypedExamples={ false }
			/>
		);

		expect( screen.getByRole( 'searchbox' ) ).toHaveAttribute( 'placeholder', 'Search…' );
		expect(
			document.querySelector( '.name-pulse-search-input__typed-example' )
		).not.toBeInTheDocument();
	} );

	it( 'keeps the Search… placeholder and types no examples until they are translated', () => {
		hasEnTranslation.mockReturnValue( false );
		try {
			const { input } = renderInput();

			expect( input ).toHaveAttribute( 'placeholder', 'Search…' );
			expect(
				document.querySelector( '.name-pulse-search-input__typed-example' )
			).not.toBeInTheDocument();
		} finally {
			hasEnTranslation.mockReturnValue( true );
		}
	} );
} );
