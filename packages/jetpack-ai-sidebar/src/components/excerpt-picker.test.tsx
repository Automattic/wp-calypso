/* eslint-disable @typescript-eslint/no-explicit-any */

import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { vi } from 'vitest';
import { SUGGESTION_ACTION_COMPLETE_EVENT } from '../utils/suggestion-events';
import ExcerptPicker from './excerpt-picker';

const mockEditPost = vi.fn();
const mockRevealSidebarField = vi.fn().mockResolvedValue( true );
let mockCurrentExcerpt: string | undefined;
let mockPostType = 'post';

vi.mock( '../utils/reveal-sidebar-field', () => ( {
	revealSidebarField: ( ...args: unknown[] ) => mockRevealSidebarField( ...args ),
} ) );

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
						attr === 'excerpt' ? mockCurrentExcerpt : undefined,
				};
			}
			return {};
		} ),
} ) );

describe( 'ExcerptPicker', () => {
	beforeEach( () => {
		mockPostType = 'post';
		mockEditPost.mockClear();
		mockRevealSidebarField.mockClear();
		mockCurrentExcerpt = undefined;
	} );

	const excerpts = [
		{
			excerpt: 'A hands-on beginner guide to planning and planting a first vegetable garden.',
			explanation: 'a',
		},
		{
			excerpt: 'Learn the essentials of starting a vegetable garden, from soil to harvest.',
			explanation: 'b',
		},
	];

	it.each( [ 'post', 'page' ] )( 'names the edited %s in its intro', ( postType ) => {
		mockPostType = postType;
		render( <ExcerptPicker excerpts={ excerpts } /> );
		expect(
			screen.getByText(
				`Choose an excerpt for your ${ postType } — ask for a different length or tone if you’d like:`
			)
		).toBeInTheDocument();
	} );

	it( 'renders every suggested excerpt', () => {
		render( <ExcerptPicker excerpts={ excerpts } /> );
		expect( screen.getByText( excerpts[ 0 ].excerpt ) ).toBeInTheDocument();
		expect( screen.getByText( excerpts[ 1 ].excerpt ) ).toBeInTheDocument();
	} );

	it( 'writes the chosen excerpt to the post on click', () => {
		render( <ExcerptPicker excerpts={ excerpts } /> );
		fireEvent.click( screen.getByText( excerpts[ 0 ].excerpt ) );
		expect( mockEditPost ).toHaveBeenCalledWith( { excerpt: excerpts[ 0 ].excerpt } );
	} );

	it( 'highlights the applied option and calls onComplete', () => {
		const onComplete = vi.fn();
		render( <ExcerptPicker excerpts={ excerpts } onComplete={ onComplete } /> );
		const button = screen
			.getByText( excerpts[ 1 ].excerpt )
			.closest( 'button' ) as HTMLButtonElement;
		fireEvent.click( button );
		expect( button ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( onComplete ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'notifies the sidebar when an excerpt is applied', () => {
		const handleComplete = vi.fn();
		window.addEventListener( SUGGESTION_ACTION_COMPLETE_EVENT, handleComplete );
		try {
			render( <ExcerptPicker excerpts={ excerpts } /> );

			fireEvent.click( screen.getByText( excerpts[ 0 ].excerpt ) );

			expect( handleComplete ).toHaveBeenCalledTimes( 1 );
		} finally {
			window.removeEventListener( SUGGESTION_ACTION_COMPLETE_EVENT, handleComplete );
		}
	} );

	it( 'reveals the excerpt in the document sidebar once applied', () => {
		render( <ExcerptPicker excerpts={ excerpts } /> );

		fireEvent.click( screen.getByText( excerpts[ 0 ].excerpt ) );

		expect( mockRevealSidebarField ).toHaveBeenCalledWith( 'excerpt' );
	} );

	it( 'marks the option matching the current post excerpt as applied on mount', () => {
		mockCurrentExcerpt = excerpts[ 0 ].excerpt;
		render( <ExcerptPicker excerpts={ excerpts } /> );
		const applied = screen
			.getByText( excerpts[ 0 ].excerpt )
			.closest( 'button' ) as HTMLButtonElement;
		expect( applied ).toHaveAttribute( 'aria-pressed', 'true' );
		expect( screen.getByText( 'Excerpt updated.' ) ).toBeInTheDocument();
	} );

	it.each( [
		[ 'omitted', undefined ],
		[ 'not an array', 'text' as any ],
		[ 'an array of invalid entries', [ null, {}, { excerpt: 7 }, { excerpt: '  ' } ] as any ],
	] )( 'renders nothing when the options are %s, instead of throwing', ( _label, excerpts ) => {
		// History strips the picker options to save tokens, and a malformed
		// payload can carry unusable entries. Mirrors usePickerVariations.
		const { container } = render( <ExcerptPicker excerpts={ excerpts } /> );
		expect( container ).toBeEmptyDOMElement();
	} );

	it( 'skips invalid entries and renders the valid options', () => {
		const mixed = [ null, {}, { excerpt: 7 }, { excerpt: 'A valid excerpt.' } ] as any;
		render( <ExcerptPicker excerpts={ mixed } /> );
		expect( screen.getByText( 'A valid excerpt.' ) ).toBeInTheDocument();
		expect( screen.getAllByRole( 'button' ) ).toHaveLength( 1 );
	} );
} );
