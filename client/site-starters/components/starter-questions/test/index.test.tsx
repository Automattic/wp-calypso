/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { vi } from 'vitest';
import { StarterQuestions } from '../index';
import type { StarterAnswers } from '../index';
import type { SiteStarterQuestion } from '@automattic/api-core';

const name: SiteStarterQuestion = {
	id: 'business_name',
	type: 'text',
	label: 'What’s your bakery called?',
	help: 'Shown on the homepage and in the site title.',
	placeholder: 'Sunrise Bakery',
	required: true,
};

const story: SiteStarterQuestion = {
	id: 'story',
	type: 'textarea',
	label: 'Tell us your story',
	help: '',
	placeholder: '',
	required: false,
};

function renderQuestions( questions: SiteStarterQuestion[], onChange = vi.fn() ) {
	function Controlled() {
		const [ answers, setAnswers ] = useState< StarterAnswers >( {} );

		return (
			<>
				<StarterQuestions
					questions={ questions }
					answers={ answers }
					onChange={ ( id, value ) => {
						onChange( id, value );
						setAnswers( ( current ) => ( { ...current, [ id ]: value } ) );
					} }
				/>
				<output data-testid="answers">{ JSON.stringify( answers ) }</output>
			</>
		);
	}

	return render( <Controlled /> );
}

function getAnswers() {
	return JSON.parse( screen.getByTestId( 'answers' ).textContent ?? '{}' );
}

describe( 'StarterQuestions', () => {
	it( 'renders nothing without questions', () => {
		renderQuestions( [] );

		expect( screen.queryByRole( 'group' ) ).not.toBeInTheDocument();
	} );

	it( 'renders a one-line input and a textarea in order', () => {
		renderQuestions( [ name, story ] );

		const fields = screen.getAllByRole( 'textbox' );
		expect( fields ).toHaveLength( 2 );
		expect( fields[ 0 ].tagName ).toBe( 'INPUT' );
		expect( fields[ 0 ] ).toHaveAccessibleName( 'What’s your bakery called?' );
		expect( fields[ 0 ] ).toHaveAccessibleDescription(
			'Shown on the homepage and in the site title.'
		);
		expect( fields[ 0 ] ).toHaveAttribute( 'placeholder', 'Sunrise Bakery' );
		expect( fields[ 1 ].tagName ).toBe( 'TEXTAREA' );
		expect( fields[ 1 ] ).toHaveAccessibleName( 'Tell us your story' );
		expect( fields[ 1 ] ).not.toHaveAttribute( 'placeholder' );
	} );

	it( 'links a textarea to its help text', () => {
		renderQuestions( [ { ...story, help: 'A few sentences are enough.' } ] );

		expect(
			screen.getByRole( 'textbox', { name: 'Tell us your story' } )
		).toHaveAccessibleDescription( 'A few sentences are enough.' );
	} );

	it( 'marks required questions', () => {
		renderQuestions( [ name, story ] );

		expect( screen.getByRole( 'textbox', { name: 'What’s your bakery called?' } ) ).toBeRequired();
		expect( screen.getByText( '(Required)' ) ).toBeVisible();
		expect( screen.getByRole( 'textbox', { name: 'Tell us your story' } ) ).not.toBeRequired();
		expect( screen.getAllByText( '(Required)' ) ).toHaveLength( 1 );
	} );

	it( 'skips questions of a type it doesn’t know', () => {
		const select = {
			...story,
			id: 'colour',
			type: 'select',
			label: 'Pick a colour',
		} as unknown as SiteStarterQuestion;

		renderQuestions( [ name, select ] );

		expect( screen.getAllByRole( 'textbox' ) ).toHaveLength( 1 );
		expect( screen.queryByText( 'Pick a colour' ) ).not.toBeInTheDocument();
	} );

	it( 'renders nothing when no question has a known type', () => {
		const select = { ...name, type: 'select' } as unknown as SiteStarterQuestion;

		renderQuestions( [ select ] );

		expect( screen.queryByRole( 'group' ) ).not.toBeInTheDocument();
	} );

	it( 'shows labels and help as plain text', () => {
		renderQuestions( [
			{ ...name, label: '<b>Name</b>', help: '<img src=x onerror=alert(1)>', required: false },
		] );

		expect( screen.getByRole( 'textbox', { name: '<b>Name</b>' } ) ).toBeVisible();
		expect( screen.getByText( '<img src=x onerror=alert(1)>' ) ).toBeVisible();
		expect( document.querySelector( 'b, img' ) ).toBeNull();
	} );

	it( 'keeps answers by question id', async () => {
		const onChange = vi.fn();
		renderQuestions( [ name, story ], onChange );

		await userEvent.type( screen.getByRole( 'textbox', { name: /bakery called/ } ), 'Crumbs' );
		await userEvent.type( screen.getByRole( 'textbox', { name: 'Tell us your story' } ), 'Hi' );

		expect( onChange ).toHaveBeenLastCalledWith( 'story', 'Hi' );
		expect( getAnswers() ).toEqual( { business_name: 'Crumbs', story: 'Hi' } );
	} );
} );
