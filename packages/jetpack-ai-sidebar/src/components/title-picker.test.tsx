/* eslint-disable @typescript-eslint/no-explicit-any */

import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { vi } from 'vitest';
import { SUGGESTION_ACTION_COMPLETE_EVENT } from '../utils/suggestion-events';
import TitlePicker from './title-picker';

const mockEditPost = vi.fn();
let mockCurrentTitle: string | undefined;
let mockPostType = 'post';

vi.mock( '@wordpress/data', () => ( {
	useDispatch: ( store: string ) => {
		if ( store === 'core/editor' ) {
			return { editPost: mockEditPost };
		}
		return {};
	},
	useSelect: ( mapSelect: any ) =>
		mapSelect( ( store: string ) => {
			if ( store === 'core/editor' ) {
				return {
					getCurrentPostType: () => mockPostType,
					getEditedPostAttribute: ( attr: string ) =>
						attr === 'title' ? mockCurrentTitle : undefined,
				};
			}
			return {};
		} ),
} ) );

describe( 'TitlePicker', () => {
	beforeEach( () => {
		mockPostType = 'post';
		mockEditPost.mockClear();
		mockCurrentTitle = undefined;
	} );

	const titles = [
		{ title: 'A Great Post Title', explanation: 'a' },
		{ title: 'Another Strong Title', explanation: 'b' },
	];

	it.each( [ 'post', 'page' ] )( 'names the edited %s in its intro', ( postType ) => {
		mockPostType = postType;
		render( <TitlePicker titles={ titles } /> );
		expect( screen.getByText( `Choose a title for your ${ postType }:` ) ).toBeInTheDocument();
	} );

	it( 'renders every suggested title', () => {
		render( <TitlePicker titles={ titles } /> );
		expect( screen.getByText( titles[ 0 ].title ) ).toBeInTheDocument();
		expect( screen.getByText( titles[ 1 ].title ) ).toBeInTheDocument();
	} );

	it( 'writes the chosen title to the post title on click', () => {
		render( <TitlePicker titles={ titles } /> );
		fireEvent.click( screen.getByText( titles[ 0 ].title ) );
		expect( mockEditPost ).toHaveBeenCalledWith( { title: titles[ 0 ].title } );
	} );

	it( 'calls onComplete when an option is applied', () => {
		const onComplete = vi.fn();
		render( <TitlePicker titles={ titles } onComplete={ onComplete } /> );
		fireEvent.click( screen.getByText( titles[ 1 ].title ) );
		expect( onComplete ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'notifies the sidebar when a title is applied', () => {
		const handleComplete = vi.fn();
		window.addEventListener( SUGGESTION_ACTION_COMPLETE_EVENT, handleComplete );
		try {
			render( <TitlePicker titles={ titles } /> );

			fireEvent.click( screen.getByText( titles[ 0 ].title ) );

			expect( handleComplete ).toHaveBeenCalledTimes( 1 );
		} finally {
			window.removeEventListener( SUGGESTION_ACTION_COMPLETE_EVENT, handleComplete );
		}
	} );

	it( 'marks the option matching the current post title as applied on mount', () => {
		mockCurrentTitle = titles[ 1 ].title;
		render( <TitlePicker titles={ titles } /> );
		const applied = screen.getByText( titles[ 1 ].title ).closest( 'button' ) as HTMLButtonElement;
		expect( applied ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( screen.getByText( 'Title updated.' ) ).toBeInTheDocument();
	} );

	it.each( [
		[ 'omitted', undefined ],
		[ 'not an array', 'text' as any ],
		[ 'an array of invalid entries', [ null, {}, { title: 7 }, { title: '  ' } ] as any ],
	] )( 'renders nothing when the options are %s, instead of throwing', ( _label, titles ) => {
		// History strips the picker options to save tokens, and a malformed
		// payload can carry unusable entries. Mirrors usePickerVariations.
		const { container } = render( <TitlePicker titles={ titles } /> );
		expect( container ).toBeEmptyDOMElement();
	} );

	it( 'skips invalid entries and renders the valid options', () => {
		const mixed = [ null, {}, { title: 7 }, { title: 'Valid Title' } ] as any;
		render( <TitlePicker titles={ mixed } /> );
		expect( screen.getByText( 'Valid Title' ) ).toBeInTheDocument();
		expect( screen.getAllByRole( 'button' ) ).toHaveLength( 1 );
	} );
} );
