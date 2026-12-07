/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Provider } from 'react-redux';
import { init as initStore } from '../../../panel/state';
import actions from '../../../panel/state/actions';
import { AppProvider } from '../../context';
import NoteList from '../index';

const noop = () => {};
const client = { hasMoreNotes: () => false, loadMore: noop, setFilter: noop };

const makeNote = ( id: number, label: string ) => ( {
	id,
	type: 'comment',
	read: 0,
	noticon: '',
	timestamp: `2026-06-0${ id % 10 }T00:00:00+00:00`,
	title: `${ label } title`,
	subject: [ { text: label, ranges: [], media: [] } ],
	body: [],
} );

const OpenableNoteList = () => {
	const [ selectedNoteId, setSelectedNoteId ] = useState< string >();
	return (
		<>
			<NoteList
				filterName="all"
				selectedNoteId={ selectedNoteId }
				setSelectedNoteId={ setSelectedNoteId }
			/>
			<output aria-label="Open note">{ selectedNoteId ?? 'none' }</output>
		</>
	);
};

const renderNoteList = () => {
	const store = initStore();
	// Newest first: 803, 802, 801.
	store.dispatch(
		actions.notes.addNotes( [
			makeNote( 801, 'First comment' ),
			makeNote( 802, 'Second comment' ),
			makeNote( 803, 'Third comment' ),
		] )
	);
	store.dispatch( actions.ui.loadedNotes() );

	return render(
		<Provider store={ store }>
			<AppProvider client={ client as never } locale="en">
				<OpenableNoteList />
			</AppProvider>
		</Provider>
	);
};

const openNote = () => screen.getByRole( 'status', { name: 'Open note' } );
const noteRow = ( name: string ) => screen.getByRole( 'button', { name } );

describe( 'NoteList arrow keys', () => {
	beforeAll( () => {
		Element.prototype.scrollIntoView = noop;
	} );

	it( 'moves focus without opening the notes it passes', async () => {
		const user = userEvent.setup();
		renderNoteList();

		await user.click( noteRow( 'Third comment' ) );
		expect( openNote() ).toHaveTextContent( '803' );

		await user.keyboard( '{ArrowDown}' );
		expect( noteRow( 'Second comment' ) ).toHaveFocus();

		await user.keyboard( '{ArrowDown}' );
		expect( noteRow( 'First comment' ) ).toHaveFocus();

		await user.keyboard( '{ArrowUp}' );
		expect( noteRow( 'Second comment' ) ).toHaveFocus();
		expect( openNote() ).toHaveTextContent( '803' );
	} );

	it( 'opens the focused note on Enter', async () => {
		const user = userEvent.setup();
		renderNoteList();

		await user.click( noteRow( 'Third comment' ) );
		await user.keyboard( '{ArrowDown}{Enter}' );

		expect( openNote() ).toHaveTextContent( '802' );
	} );
} );
