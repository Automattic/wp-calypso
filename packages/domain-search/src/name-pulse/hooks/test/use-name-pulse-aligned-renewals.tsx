import { render, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { useNamePulseAlignedRenewals } from '../use-name-pulse-aligned-renewals';

const Grid = ( { renewals }: { renewals: string[] } ) => (
	<div ref={ useNamePulseAlignedRenewals() } data-testid="grid">
		{ renewals.map( ( renewal, index ) => (
			<span key={ index }>
				<span>$1</span>
				<span className="name-pulse-row__renewal">{ renewal }</span>
			</span>
		) ) }
	</div>
);

describe( 'useNamePulseAlignedRenewals', () => {
	beforeEach( () => {
		// jsdom has no layout: a renewal reads as wrapped when its text says so.
		vi.spyOn( HTMLElement.prototype, 'offsetTop', 'get' ).mockImplementation( function (
			this: HTMLElement
		) {
			return this.textContent === 'wrapped' ? 26 : 0;
		} );
		vi.spyOn( HTMLElement.prototype, 'offsetHeight', 'get' ).mockReturnValue( 26 );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'stacks every renewal only while one of them wraps', async () => {
		const { getByTestId, rerender } = render( <Grid renewals={ [ 'fits', 'fits' ] } /> );
		const grid = getByTestId( 'grid' );
		expect( grid ).not.toHaveAttribute( 'data-stack-renewals' );

		rerender( <Grid renewals={ [ 'fits', 'wrapped' ] } /> );
		await waitFor( () => expect( grid ).toHaveAttribute( 'data-stack-renewals' ) );

		rerender( <Grid renewals={ [ 'fits', 'fits' ] } /> );
		await waitFor( () => expect( grid ).not.toHaveAttribute( 'data-stack-renewals' ) );
	} );
} );
