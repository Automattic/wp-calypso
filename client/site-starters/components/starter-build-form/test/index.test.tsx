/**
 * @vitest-environment jsdom
 */
import { isAutomatticianQuery, siteStarterQuery, siteStartersQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { StarterBuildForm } from '../index';

vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );

const summary = ( slug: string, title: string ) => ( {
	id: slug.length,
	slug,
	title,
	excerpt: '',
	image: null,
	categories: [],
	modified: '',
} );

function renderForm( teams: { slug: string }[] ) {
	const queryClient = new QueryClient( {
		defaultOptions: { queries: { retry: false, staleTime: Infinity } },
	} );
	const set = ( queryKey: readonly unknown[], data: unknown ) =>
		queryClient.setQueryData( queryKey, data );
	set( isAutomatticianQuery().queryKey, { teams } );
	set( siteStartersQuery( 'en' ).queryKey, {
		starters: [ summary( 'plumber', 'Plumber' ), summary( 'dentist', 'Dentist' ) ],
		categories: [],
		total: 2,
		locale: 'en',
	} );
	set( siteStarterQuery( 'en', 'plumber' ).queryKey, { slug: 'plumber', questions: [] } );
	set( siteStarterQuery( 'en', 'dentist' ).queryKey, {
		slug: 'dentist',
		questions: [
			{ id: 'hours', label: 'When are you open?', required: false },
			{ id: 'city', label: 'City', required: true },
		],
	} );

	return renderWithProvider( <StarterBuildForm />, { queryClient } );
}

describe( 'StarterBuildForm', () => {
	it( 'is hidden from everyone but Automatticians', () => {
		renderForm( [] );

		expect( screen.getByRole( 'heading', { name: 'Starter not found' } ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Build this site' } ) ).not.toBeInTheDocument();
	} );

	it( 'posts the starter with its questions, added questions and a prompt', async () => {
		const user = userEvent.setup();
		const { container } = renderForm( [ { slug: 'a8c' } ] );

		await user.selectOptions( screen.getByRole( 'combobox', { name: 'Starter' } ), 'dentist' );
		await user.type( screen.getByRole( 'textbox', { name: 'Site name' } ), 'Bright' );
		await user.type( screen.getByRole( 'textbox', { name: 'City' } ), 'Portland' );
		await user.type(
			screen.getByRole( 'textbox', { name: 'Site description' } ),
			'Family dentistry'
		);
		await user.type( screen.getByRole( 'textbox', { name: 'When are you open?' } ), 'Weekdays' );
		await user.click( screen.getByRole( 'button', { name: 'Add a question' } ) );
		await user.type( screen.getByRole( 'textbox', { name: 'Question' } ), 'Parking?' );
		await user.type( screen.getByRole( 'textbox', { name: 'Answer' } ), 'Out front' );
		await user.type( screen.getByRole( 'textbox', { name: 'Prompt (optional)' } ), 'Calm' );

		const form = container.querySelector( 'form' ) as HTMLFormElement;
		expect( form.method ).toBe( 'post' );
		expect( new URL( form.action ).pathname ).toBe( '/setup/ai-site-builder-spec/site-spec' );
		expect( Object.fromEntries( new FormData( form ) ) ).toEqual( {
			starter: 'dentist',
			'answers[0][title]': 'Site name',
			'answers[0][answer]': 'Bright',
			'answers[1][title]': 'Site description',
			'answers[1][answer]': 'Family dentistry',
			'answers[2][title]': 'When are you open?',
			'answers[2][answer]': 'Weekdays',
			'answers[3][title]': 'City',
			'answers[3][answer]': 'Portland',
			'answers[4][title]': 'Parking?',
			'answers[4][answer]': 'Out front',
			prompt: 'Calm',
		} );
	} );

	it( 'can be sent with no answers, even with an added question', async () => {
		const user = userEvent.setup();
		const { container } = renderForm( [ { slug: 'a8c' } ] );

		await user.selectOptions( screen.getByRole( 'combobox', { name: 'Starter' } ), 'dentist' );
		await user.click( screen.getByRole( 'button', { name: 'Add a question' } ) );

		expect( ( container.querySelector( 'form' ) as HTMLFormElement ).checkValidity() ).toBe( true );
	} );
} );
