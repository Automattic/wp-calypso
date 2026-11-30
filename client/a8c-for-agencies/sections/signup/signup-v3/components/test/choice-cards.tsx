/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { vi } from 'vitest';
import ChoiceCards from '../choice-cards';
import type { ChoiceOption } from '../../lib/options';

const OPTIONS: ChoiceOption[] = [
	{ value: 'leads', label: 'More leads', description: 'Get listed.' },
	{ value: 'income', label: 'Passive income' },
	{ value: 'hosting', label: 'Better hosting' },
	{ value: 'other', label: 'Other', isOther: true },
];

function Ranked( { onChange }: { onChange?: ( value: string[] ) => void } ) {
	const [ value, setValue ] = useState< string[] >( [] );
	const [ otherText, setOtherText ] = useState( '' );
	return (
		<ChoiceCards
			label="Goals"
			options={ OPTIONS }
			value={ value }
			onChange={ ( next ) => {
				setValue( next );
				onChange?.( next );
			} }
			otherText={ otherText }
			onOtherTextChange={ setOtherText }
			ranked
		/>
	);
}

const rowLabels = () =>
	screen
		.getAllByRole( 'button' )
		.map( ( button ) => button.querySelector( '.a4a-choice-card-label' )?.textContent );

describe( 'ChoiceCards', () => {
	it( 'ranks picks in the order they were made, without moving the rows', async () => {
		const user = userEvent.setup();
		const onChange = vi.fn();
		render( <Ranked onChange={ onChange } /> );

		await user.click( screen.getByRole( 'button', { name: /Better hosting/ } ) );
		await user.click( screen.getByRole( 'button', { name: /More leads/ } ) );

		expect( onChange ).toHaveBeenLastCalledWith( [ 'hosting', 'leads' ] );
		expect( screen.getByRole( 'button', { name: /Better hosting/ } ) ).toHaveTextContent(
			'Priority 1'
		);
		expect( screen.getByRole( 'button', { name: /More leads/ } ) ).toHaveTextContent(
			'Priority 2'
		);
		expect( rowLabels() ).toEqual( [ 'More leads', 'Passive income', 'Better hosting', 'Other' ] );
	} );

	it( 'moves the later picks up when one is unpicked', async () => {
		const user = userEvent.setup();
		render( <Ranked /> );

		await user.click( screen.getByRole( 'button', { name: /More leads/ } ) );
		await user.click( screen.getByRole( 'button', { name: /Passive income/ } ) );
		await user.click( screen.getByRole( 'button', { name: /More leads/ } ) );

		expect( screen.getByRole( 'button', { name: /More leads/ } ) ).toHaveAttribute(
			'aria-pressed',
			'false'
		);
		expect( screen.getByRole( 'button', { name: /Passive income/ } ) ).toHaveTextContent(
			'Priority 1'
		);
	} );

	it( 'shows each option’s description', () => {
		render( <Ranked /> );
		expect( screen.getByText( 'Get listed.' ) ).toBeVisible();
	} );

	it( 'opens a text field when Other is picked', async () => {
		const user = userEvent.setup();
		render( <Ranked /> );

		expect( screen.queryByRole( 'textbox' ) ).not.toBeInTheDocument();
		await user.click( screen.getByRole( 'button', { name: /Other/ } ) );

		expect( screen.getByRole( 'textbox', { name: 'Tell us more' } ) ).toHaveFocus();
	} );
} );
